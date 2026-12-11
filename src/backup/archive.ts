import { gcm } from "@noble/ciphers/aes.js";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, concatBytes, utf8ToBytes } from "@noble/hashes/utils.js";
import { ArchiveFile, FileDescription, Manifest, Reader } from "./types";
import * as io from "./io";

const MAGIC = utf8ToBytes("DUITBK01"),
  CHUNK = 256 * 1024,
  MAX_METADATA = 16 * 1024 * 1024;
const number = (value: number) => {
  const bytes = new Uint8Array(4);
  new DataView(bytes.buffer).setUint32(0, value);
  return bytes;
};
const integer = (bytes: Uint8Array) =>
  new DataView(bytes.buffer, bytes.byteOffset, 4).getUint32(0);
const derive = (password: string, salt: Uint8Array) =>
  pbkdf2Async(sha256, utf8ToBytes(password), salt, {
    c: 600000,
    dkLen: 32,
    asyncTick: 10,
  });
async function exact(reader: Reader, length: number): Promise<Uint8Array> {
  const result = new Uint8Array(length);
  let offset = 0;
  while (offset < length) {
    const bytes = await reader.read(length - offset);
    if (!bytes.length) throw Error("Backup is incomplete or truncated.");
    result.set(bytes, offset);
    offset += bytes.length;
  }
  return result;
}
export function validateManifest(value: unknown): Manifest {
  const m = value as Manifest;
  if (
    !m ||
    m.format !== "duit-backup" ||
    m.version !== 1 ||
    typeof m.createdAt !== "string" ||
    !Number.isFinite(Date.parse(m.createdAt)) ||
    typeof m.primaryScope !== "string" ||
    !/^[a-zA-Z0-9-]{1,100}$/.test(m.primaryScope) ||
    !Array.isArray(m.files) ||
    m.files.length < 1 ||
    m.files.length > 25000
  )
    throw Error("This backup format is unsupported.");
  const seen = new Set<string>();
  m.files.forEach((file, index) => {
    if (
      !file ||
      typeof file.name !== "string" ||
      !(index === 0
        ? file.name === "state.json"
        : /^photos\/[a-zA-Z0-9][a-zA-Z0-9.-]{0,180}$/.test(file.name)) ||
      file.name.includes("..") ||
      seen.has(file.name) ||
      !Number.isSafeInteger(file.size) ||
      file.size < 1 ||
      file.size > (index === 0 ? 64 * 1024 * 1024 : 100 * 1024 * 1024) ||
      !/^([a-f0-9]{64})$/.test(file.sha256)
    )
      throw Error("Backup has an invalid or unsafe file entry.");
    seen.add(file.name);
  });
  return m;
}
export async function describe(
  name: string,
  file: ArchiveFile,
): Promise<FileDescription> {
  const reader = await io.openReader(file),
    hash = sha256.create();
  let size = 0;
  try {
    for (;;) {
      const bytes = await reader.read(CHUNK);
      if (!bytes.length) break;
      size += bytes.length;
      hash.update(bytes);
    }
  } finally {
    reader.close();
  }
  return { name, size, sha256: bytesToHex(hash.digest()) };
}
/** AES-256-GCM authenticates every ordered frame, including the final marker.
 * Independent 128-bit salt, 64-bit nonce prefix + 32-bit frame counter; fixed PBKDF2 parameters.
 * Photos and output are streamed so an entire backup is never loaded into native RAM.
 */
export async function writeArchive(
  target: ArchiveFile,
  manifest: Manifest,
  sources: ArchiveFile[],
  password: string,
  random: (size: number) => Uint8Array,
  progress: (message: string) => void,
): Promise<void> {
  validateManifest(manifest);
  const header = concatBytes(MAGIC, random(16), random(8)),
    key = await derive(password, header.slice(8, 24));
  const writer = await io.openWriter(target);
  let counter = 0;
  const push = async (payload: Uint8Array) => {
    if (counter >= 0xffffffff) throw Error("Backup is too large.");
    const sequence = number(counter++),
      cipher = gcm(
        key,
        concatBytes(header.slice(24), sequence),
        concatBytes(header, sequence),
      );
    const encrypted = cipher.encrypt(payload);
    await writer.write(number(encrypted.length));
    await writer.write(encrypted);
  };
  try {
    await writer.write(header);
    const metadata = utf8ToBytes(JSON.stringify(manifest));
    if (metadata.length > MAX_METADATA)
      throw Error("Backup contains too many files.");
    await push(concatBytes(new Uint8Array([1]), metadata));
    for (let index = 0; index < sources.length; index++) {
      progress(`Packing file ${index + 1} of ${sources.length}`);
      const reader = await io.openReader(sources[index]),
        hash = sha256.create();
      let size = 0;
      try {
        for (;;) {
          const bytes = await reader.read(CHUNK);
          if (!bytes.length) break;
          hash.update(bytes);
          size += bytes.length;
          await push(concatBytes(new Uint8Array([2]), number(index), bytes));
        }
      } finally {
        reader.close();
      }
      if (
        size !== manifest.files[index].size ||
        bytesToHex(hash.digest()) !== manifest.files[index].sha256
      )
        throw Error("Data changed while backing up. Please retry.");
    }
    await push(new Uint8Array([3]));
  } finally {
    key.fill(0);
    await writer.close();
  }
}
export async function readArchive(
  source: ArchiveFile,
  password: string,
  progress: (message: string) => void,
): Promise<{ manifest: Manifest; files: Map<string, ArchiveFile> }> {
  const reader = await io.openReader(source),
    files = new Map<string, ArchiveFile>();
  let key: Uint8Array | undefined;
  let active: Awaited<ReturnType<typeof io.openWriter>> | null = null;
  try {
    const header = await exact(reader, 32);
    if (!MAGIC.every((byte, i) => header[i] === byte))
      throw Error("Choose a Duit .duitbackup file.");
    progress("Unlocking backup…");
    key = await derive(password, header.slice(8, 24));
    let counter = 0;
    const frame = async () => {
      const length = integer(await exact(reader, 4));
      if (
        length < 17 ||
        length > (counter === 0 ? MAX_METADATA + 17 : CHUNK + 21)
      )
        throw Error("Invalid backup frame.");
      const sequence = number(counter++),
        encrypted = await exact(reader, length);
      try {
        return gcm(
          key!,
          concatBytes(header.slice(24), sequence),
          concatBytes(header, sequence),
        ).decrypt(encrypted);
      } catch {
        throw Error("Password is incorrect or the backup is damaged.");
      }
    };
    const first = await frame();
    if (first[0] !== 1) throw Error("Missing backup manifest.");
    const manifest = validateManifest(
      JSON.parse(new TextDecoder().decode(first.slice(1))),
    );
    let fileIndex = 0,
      size = 0,
      hash = sha256.create();
    const finish = async () => {
      const info = manifest.files[fileIndex];
      if (size !== info.size || bytesToHex(hash.digest()) !== info.sha256)
        throw Error("Backup checksum does not match. Nothing was restored.");
      await active!.close();
      active = null;
      fileIndex++;
      size = 0;
      hash = sha256.create();
    };
    for (;;) {
      const data = await frame();
      if (data[0] === 3) {
        if (
          data.length !== 1 ||
          active ||
          fileIndex !== manifest.files.length ||
          (await reader.read(1)).length
        )
          throw Error("Backup is incomplete or contains unexpected data.");
        break;
      }
      if (
        data[0] !== 2 ||
        data.length < 6 ||
        integer(data.slice(1, 5)) !== fileIndex ||
        fileIndex >= manifest.files.length
      )
        throw Error("Backup file order is invalid.");
      if (!active) {
        const staged = await io.makeFile("restore-part");
        files.set(manifest.files[fileIndex].name, staged);
        active = await io.openWriter(staged);
        progress(`Checking file ${fileIndex + 1} of ${manifest.files.length}`);
      }
      const chunk = data.slice(5);
      size += chunk.length;
      if (size > manifest.files[fileIndex].size)
        throw Error("Backup file exceeds its declared size.");
      hash.update(chunk);
      await active.write(chunk);
      if (size === manifest.files[fileIndex].size) await finish();
    }
    return { manifest, files };
  } catch (error) {
    if (active) await active.close().catch(() => {});
    for (const file of files.values())
      await io.removeFile(file).catch(() => {});
    throw error;
  } finally {
    key?.fill(0);
    reader.close();
  }
}
