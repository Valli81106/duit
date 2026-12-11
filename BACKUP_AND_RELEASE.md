# Local backup, restore, and APK updates

## Use it

Open Profile → Backup & restore (also available from Logs and Kalendar). Create a password with at least 10 characters, enter it twice, and create the backup. Keep this password somewhere safe: Duit cannot recover it.

On Android, choose **Save to phone folder**, then create/select a folder such as Documents/Duit Backups outside the app's private storage. The saved file is read back and its size and SHA-256 compared with the generated archive. Alternatively, share the encrypted file to Google Drive or another installed app. Sharing uses the phone's existing document/share providers; Duit requires no Google or email login. A share sheet returning does not prove the receiving app saved the file, so finish that app's save flow and verify the file exists.

On web, Download backup starts a browser download. The browser preview cannot verify the final destination. Native uses Expo FileSystem, DocumentPicker, and Sharing, not browser APIs. Those modules are included in compatible Expo Go SDK 58 and in a newly built standalone APK. An older installed APK does not acquire this feature merely because Expo Go updated.

To restore, choose a .duitbackup file, enter its password, press Check backup, review its contents, then confirm replacement. Restore replaces the current app data; it does not merge two datasets. Passwords, format/version, authenticated frame order, file sizes, paths, checksums, and referenced photos are validated before records are replaced. Current data is first saved as an encrypted device recovery archive using the password entered for the restore. Use **Open copy from before last restore** to select that recovery archive. Older safety copies remain in private app documents; the newest is exposed in the UI. These safety copies disappear with uninstalling and do not replace an external backup.

Keep another copy on a computer or Drive. A phone-only backup does not protect against losing or damaging that phone. Backups run when requested; there is no automatic schedule or Drive sync.

## Contents and consistency

A backup contains app-owned AsyncStorage records (tasks/subtasks, habit definitions/history, reusable tags, events from onboarding, goals/theme, profile/onboarding answers, legacy logs, and settings), all journal SQLite records/revisions, and actual bytes of every referenced current, historical, and legacy photo. Token/session/credential keys and backup-control records are excluded. The manifest stores the active local data scope so an account-scoped local archive can be opened without signing in. Restoring into a different currently authenticated account is rejected to prevent mixing records.

The app flushes draft journals before capture and serializes journal writes. Cloud synchronization shares a maintenance lock with backup and restore. The progress modal blocks editing and Back while an operation runs. Already missing photo files cause complete export to fail visibly rather than silently produce an incomplete backup. Legacy originals remain untouched. Restoring uses fresh UUID filenames and verifies the written bytes, so existing photo files are never overwritten. Existing cloud paths are removed from restored metadata; restored current journals/events receive new pending revisions.

SQLite and AsyncStorage cannot share a transaction. The implementation first persists a restore job, applies preferences, then replaces all SQLite documents and clears the job in one transaction. If interrupted, startup replays the pending job before opening any screens. If the operation fails while the app is open, a recovery modal blocks use until retry succeeds. Photo staging finishes before the restore job is created. An interruption before that point leaves the existing records unchanged (extra copied files may remain). Temporary checked files and generated exports are cleaned up on normal exit; Android may also clear app cache.

Native archives stream in 256 KiB chunks; the entire photo archive is not loaded into memory. Record JSON is currently materialized in memory (up to 64 MiB), an individual photo is limited to 100 MiB on import, and a manifest allows at most 25,000 entries. A full backup requires free space for its archive, staged import, restored media, and the recovery archive. Capacity errors stop the operation visibly. The web preview uses in-memory Blobs for temporary files and IndexedDB for recovery archives; it is not the preferred environment for very large backups. No automatic pruning of journal history, safety archives, or orphaned photos is implemented.

## Version 1 archive format

The .duitbackup format is an encrypted binary container, not a ZIP. All integer fields are unsigned big-endian. The 32-byte header consists of the eight ASCII bytes DUITBK01, a random 16-byte salt, and a random 8-byte nonce prefix. PBKDF2-HMAC-SHA256 with 600,000 iterations derives a 32-byte key from the UTF-8 password and salt. A frame consists of a four-byte ciphertext length followed by AES-256-GCM ciphertext with a 16-byte authentication tag. Each frame's nonce is the header nonce prefix plus a four-byte sequential frame counter starting at zero; its additional authenticated data is the full header plus that counter.

The first plaintext frame starts with byte 1 followed by UTF-8 JSON manifest (format duit-backup, version 1, createdAt, primaryScope, ordered files with names/lengths/SHA-256). Following frames start with byte 2, a four-byte file index, and a chunk of that file. Files are contiguous and in manifest order: state.json first, then photos/<stable filename>. The final frame is the single byte 3. Missing, reordered, tampered, truncated, trailing, oversized, duplicate, and unsafe-path content is rejected. The manifest and all file bytes are encrypted. Future releases must retain this version 1 reader or provide a tested migration.

## Keeping Android updates compatible

The app identifier remains com.valli.duit. Do not change it for routine updates. Do not rename/delete the SQLite database or media directory, reset AsyncStorage, or introduce migrations that clear existing records. Keep the original Android signing keystore and its passwords backed up securely outside Git; do not create a replacement key for each release. Development/debug APKs may have different certificates from release APKs.

The personal EAS build profile extends production, requests an installable APK, and inherits automatic version-code increments with remote app version management. Build it with `npx eas-cli build --platform android --profile personal`. Ensure the existing project signing credential is reused. There is no automatic app-update downloader: install each new APK over the existing app, selecting Update. Do not uninstall to work around a signature mismatch. Local Android Studio/Gradle builds need an explicitly increased versionCode and the same release signing key; EAS's remote increment does not automatically update a separate local build.

To compare the public identity of the APK you originally installed with a new APK, install Android SDK Build-Tools and run from this repository in PowerShell:

```powershell
./scripts/check-apk-compat.ps1 -InstalledApk 'C:/path/old.apk' -NewApk 'C:/path/new.apk'
```

The script uses official apksigner and aapt2 tools to verify signatures, compare application IDs and signing-certificate SHA-256 fingerprints, and require a higher versionCode. It does not read or print private signing keys. If the old APK is unavailable, a connected device with USB debugging and adb can export its installed base APK for comparison (`adb shell pm path com.valli.duit`, then `adb pull` using the returned base.apk path). Preserve any split APKs if a full reinstall is needed; the base APK is sufficient for the identity comparison.

No APK files, Android SDK tools, or connected adb device were available in this workspace during implementation. The installed APK's actual signing identity is therefore **not verified** yet. Matching identity is necessary but not sufficient: test an in-place update with existing journals, photos, tasks, habits and events before trusting a release. Test restore separately on an emulator or spare installation before uninstalling the real app. Expo Go data and standalone APK data are separate; export from one and import into the other to transfer them.

## Validation

Run npm run typecheck, npm run test:backup, npm run test:journal, npm run test:daily, and npm run test:storage. Backup tests exercise the real archive/restore logic with actual SQLite and simulated file/storage adapters: multi-chunk photo bytes, current/historical/legacy media, Unicode, independent Node AES-GCM verification, wrong passwords, corrupted/truncated archives, unsafe paths, credential exclusion, full replacement, pre-restore recovery copies, interrupted preferences, transactional SQLite failure/replay, account isolation, and external-copy verification. Native phone folder permissions, installed Drive share targets, and a signed-APK update/restore must still be checked on an Android device. A JavaScript bundle export is not an installed APK test.
