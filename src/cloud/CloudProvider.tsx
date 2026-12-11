import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  AppState,
  Pressable,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Session } from "@supabase/supabase-js";
import { supabase, expectedAuthEmail } from "./client";
import { bindAccount, synchronize } from "./sync";
import { migrateLegacy, subscribeJournal } from "../journal/repository";
import { DEVICE_SCOPE } from "../journal/types";
import { finishPendingRestore } from "../backup/recovery";
import { withStorageLock } from "../storage/maintenance";
type CloudState = {
  scope: string;
  ready: boolean;
  email: string | null;
  configured: boolean;
  syncing: boolean;
  error: string;
  lastBackup: string | null;
  sync: () => Promise<void>;
  retry: () => void;
};
const Context = createContext<CloudState | null>(null);
const message = (error: unknown) =>
  error instanceof Error
    ? error.message
    : typeof error === "object" && error && "message" in error
      ? String(error.message)
      : "Backup could not finish. Your local data is safe; please retry.";
export function CloudProvider({ children }: { children: React.ReactNode }) {
  const [scope, setScope] = useState(DEVICE_SCOPE),
    [ready, setReady] = useState(false),
    [email, setEmail] = useState<string | null>(null),
    [syncing, setSyncing] = useState(false),
    [error, setError] = useState(""),
    [lastBackup, setLastBackup] = useState<string | null>(null),
    [attempt, setAttempt] = useState(0);
  const currentScope = useRef(DEVICE_SCOPE),
    authenticated = useRef(false),
    working = useRef(false),
    again = useRef(false),
    restored = useRef<string | null>(null);
  const sync = useCallback(async () => {
    const owner = currentScope.current;
    if (!supabase || owner === DEVICE_SCOPE || !authenticated.current) return;
    if (working.current) {
      again.current = true;
      return;
    }
    working.current = true;
    setSyncing(true);
    try {
      await withStorageLock(() =>
        synchronize(owner, restored.current !== owner),
      );
      restored.current = owner;
      setLastBackup(new Date().toISOString());
      setError("");
    } catch (error) {
      setError(message(error));
    } finally {
      working.current = false;
      setSyncing(false);
      if (again.current) {
        again.current = false;
        setTimeout(() => void sync(), 800);
      }
    }
  }, []);
  useEffect(() => {
    let active = true;
    const accept = async (session: Session | null) => {
      if (!active) return;
      try {
        if (session) {
          const expected = expectedAuthEmail();
          if (expected && session.user.email?.toLowerCase() !== expected)
            throw Error(
              "That sign-in link belongs to a different email address.",
            );
          await bindAccount(session.user.id);
          if (!active) return;
          currentScope.current = session.user.id;
          authenticated.current = true;
          setScope(session.user.id);
          setEmail(session.user.email ?? null);
        } else {
          // Keep offline edits in the same account after a session expires.
          authenticated.current = false;
          const bound = await AsyncStorage.getItem("duit_cloud_account");
          if (!active) return;
          currentScope.current = bound || DEVICE_SCOPE;
          setScope(currentScope.current);
          setEmail(null);
        }
        setReady(true);
        setError("");
        if (session) void sync();
      } catch (error) {
        if (active) {
          setError(message(error));
          setReady(false);
        }
      }
    };
    const initialize = async () => {
      try {
        await finishPendingRestore();
        await migrateLegacy();
        if (supabase) {
          const { data, error } = await supabase.auth.getSession();
          if (error) {
            await accept(null);
            if (active) setError(message(error));
            return;
          }
          await accept(data.session);
        } else await accept(null);
      } catch (error) {
        if (active) setError(message(error));
      }
    };
    void initialize();
    const subscription = supabase?.auth.onAuthStateChange((_, session) => {
      setTimeout(() => {
        void finishPendingRestore()
          .then(() => migrateLegacy())
          .then(() => accept(session))
          .catch((error) => {
            if (active) setError(message(error));
          });
      }, 0);
    }).data.subscription;
    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [attempt, sync]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsubscribe = subscribeJournal(() => {
      clearTimeout(timer);
      timer = setTimeout(() => void sync(), 900);
    });
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        supabase?.auth.startAutoRefresh();
        void sync();
      } else supabase?.auth.stopAutoRefresh();
    });
    const interval = setInterval(() => {
      if (AppState.currentState === "active") void sync();
    }, 30000);
    return () => {
      unsubscribe();
      listener.remove();
      clearTimeout(timer);
      clearInterval(interval);
    };
  }, [sync]);
  return (
    <Context.Provider
      value={{
        scope,
        ready,
        email,
        configured: !!supabase,
        syncing,
        error,
        lastBackup,
        sync,
        retry: () => setAttempt((value) => value + 1),
      }}
    >
      {ready ? (
        children
      ) : (
        <View
          style={{
            flex: 1,
            backgroundColor: "#EAF4FF",
            alignItems: "center",
            justifyContent: "center",
            padding: 28,
            gap: 16,
          }}
        >
          {error ? (
            <>
              <Text
                accessibilityRole="alert"
                style={{ fontSize: 16, textAlign: "center" }}
              >
                {error}
              </Text>
              <Text style={{ textAlign: "center" }}>
                Duit will finish preparing or recovering your data before
                opening.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={() => setAttempt((value) => value + 1)}
                style={{ padding: 16 }}
              >
                <Text style={{ color: "#000DFF", fontSize: 17 }}>
                  Retry opening Duit
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <ActivityIndicator color="#000DFF" />
              <Text>Preparing your data…</Text>
            </>
          )}
        </View>
      )}
    </Context.Provider>
  );
}
export function useCloud() {
  const value = useContext(Context);
  if (!value) throw Error("CloudProvider missing");
  return value;
}
