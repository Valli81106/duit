import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import { Platform } from "react-native";
import { sessionStorage } from "./sessionStorage";
const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
let expectedEmail: string | null = null;
export const expectAuthEmail = (email: string) => {
  expectedEmail = email.trim().toLowerCase();
};
export const expectedAuthEmail = () => expectedEmail;
export const supabase =
  url && key && !(Platform.OS === "web" && typeof window === "undefined")
    ? createClient(url, key, {
        auth: {
          storage: sessionStorage,
          autoRefreshToken: true,
          persistSession: true,
          detectSessionInUrl: false,
        },
        global: {
          fetch: async (input, init) => {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 30000);
            try {
              return await fetch(input, {
                ...init,
                signal: init?.signal ?? controller.signal,
              });
            } finally {
              clearTimeout(timer);
            }
          },
        },
      })
    : null;
