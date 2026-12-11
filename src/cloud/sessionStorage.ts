import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import { randomUUID } from "../utils/id";
function chunks(value: string): string[] {
  const result: string[] = [];
  let part = "";
  for (const character of value) {
    if (part.length + character.length > 450) {
      result.push(part);
      part = "";
    }
    part += character;
  }
  if (part) result.push(part);
  return result;
}
export const sessionStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === "web") return AsyncStorage.getItem(key);
    const raw = await SecureStore.getItemAsync(`${key}.current`);
    if (!raw) return null;
    const { generation, count } = JSON.parse(raw);
    if (
      typeof generation !== "string" ||
      !/^[a-zA-Z0-9-]+$/.test(generation) ||
      !Number.isInteger(count) ||
      count < 1 ||
      count > 500
    )
      return null;
    const values = await Promise.all(
      Array.from({ length: count }, (_, i) =>
        SecureStore.getItemAsync(`${key}.${generation}.${i}`),
      ),
    );
    return values.some((value) => value === null) ? null : values.join("");
  },
  async setItem(key: string, value: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.setItem(key, value);
    const old = await SecureStore.getItemAsync(`${key}.current`);
    const generation = randomUUID(),
      parts = chunks(value);
    for (let i = 0; i < parts.length; i++)
      await SecureStore.setItemAsync(`${key}.${generation}.${i}`, parts[i]);
    // Switch the pointer only after every encrypted chunk has been written.
    await SecureStore.setItemAsync(
      `${key}.current`,
      JSON.stringify({ generation, count: parts.length }),
    );
    if (old) {
      const previous = JSON.parse(old);
      for (let i = 0; i < previous.count; i++)
        await SecureStore.deleteItemAsync(`${key}.${previous.generation}.${i}`);
    }
  },
  async removeItem(key: string): Promise<void> {
    if (Platform.OS === "web") return AsyncStorage.removeItem(key);
    const raw = await SecureStore.getItemAsync(`${key}.current`);
    await SecureStore.deleteItemAsync(`${key}.current`);
    if (raw) {
      const previous = JSON.parse(raw);
      for (let i = 0; i < previous.count; i++)
        await SecureStore.deleteItemAsync(`${key}.${previous.generation}.${i}`);
    }
  },
};
