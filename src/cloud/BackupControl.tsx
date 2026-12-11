import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Cloud from "lucide-react-native/icons/cloud";
import X from "lucide-react-native/icons/x";
import { useCloud } from "./CloudProvider";
import { supabase, expectAuthEmail } from "./client";
import { parseSignInLink } from "./authLink";
import { JOURNAL_BLUE } from "../journal/dates";
export function BackupControl() {
  const cloud = useCloud();
  const [open, setOpen] = useState(false),
    [email, setEmail] = useState(""),
    [code, setCode] = useState(""),
    [sent, setSent] = useState(false),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState("");
  const send = async () => {
    if (!supabase || !email.trim() || busy) return;
    setBusy(true);
    setNotice("");
    try {
      expectAuthEmail(email);
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
      });
      if (error) throw error;
      setSent(true);
      setNotice(
        "Email sent. Long-press the Sign in link in your email, copy it, and paste it below.",
      );
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not send code. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      expectAuthEmail(email);
      const parameters = /^\d+$/.test(code.trim())
        ? { email: email.trim(), token: code.trim(), type: "email" as const }
        : parseSignInLink(code, process.env.EXPO_PUBLIC_SUPABASE_URL!);
      const { error } = await supabase.auth.verifyOtp(parameters);
      if (error) throw error;
      setNotice("Signed in. Restoring and backing up your data…");
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Sign-in failed. Please retry.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Journal backup settings"
        onPress={() => setOpen(true)}
        style={styles.status}
      >
        <Cloud size={14} color={JOURNAL_BLUE} />
        <Text style={styles.statusText}>
          {cloud.syncing
            ? "Backing up…"
            : cloud.error
              ? "Backup needs attention"
              : cloud.email
                ? cloud.lastBackup
                  ? "Cloud backup connected"
                  : "Backup pending"
                : "Saved on device · Set up backup"}
        </Text>
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.overlay}>
          <View accessibilityViewIsModal style={styles.card}>
            <View style={styles.header}>
              <Text style={styles.title}>Keep your memories</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close backup settings"
                onPress={() => setOpen(false)}
                style={styles.close}
              >
                <X color="black" size={22} />
              </Pressable>
            </View>
            <Text style={styles.copy}>
              Your writing and photos save on this device first. Sign in to
              restore them on a new installation.
            </Text>
            {!cloud.configured ? (
              <Text style={styles.copy}>
                Cloud setup is not connected yet. Your data currently exists
                only on this device. Supabase project configuration is required
                before reinstall recovery is available.
              </Text>
            ) : cloud.email ? (
              <>
                <Text style={styles.copy}>{cloud.email}</Text>
                <Text style={styles.copy}>
                  {cloud.lastBackup
                    ? `Last complete backup: ${new Date(cloud.lastBackup).toLocaleString()}`
                    : "First backup is pending."}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void cloud.sync()}
                  disabled={cloud.syncing}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>
                    {cloud.syncing ? "Backing up…" : "Back up now"}
                  </Text>
                </Pressable>
              </>
            ) : (
              <>
                <TextInput
                  accessibilityLabel="Backup email address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  value={email}
                  onChangeText={setEmail}
                  placeholder="Your email"
                  style={styles.input}
                />
                {sent && (
                  <TextInput
                    accessibilityLabel="Email sign-in link or code"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={code}
                    onChangeText={setCode}
                    placeholder="Paste email sign-in link or code"
                    style={styles.input}
                  />
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={sent ? verify : send}
                  disabled={busy}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>
                    {busy
                      ? "Please wait…"
                      : sent
                        ? "Sign in"
                        : "Email me a sign-in link"}
                  </Text>
                </Pressable>
                {sent && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={send}
                    disabled={busy}
                    style={styles.close}
                  >
                    <Text>Resend email</Text>
                  </Pressable>
                )}
              </>
            )}
            {!!notice && (
              <Text accessibilityRole="alert" style={styles.copy}>
                {notice}
              </Text>
            )}
            {!!cloud.error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {cloud.error}
              </Text>
            )}
            <Text style={styles.note}>
              Only a completed cloud backup protects against uninstalling or
              losing this phone. Independent photo and database backups still
              need to be configured.
            </Text>
          </View>
        </View>
      </Modal>
    </>
  );
}
const styles = StyleSheet.create({
  status: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    minHeight: 36,
    marginTop: 4,
  },
  statusText: {
    fontFamily: "DMSans_400Regular",
    fontSize: 11,
    color: JOURNAL_BLUE,
  },
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "#0005" },
  card: {
    backgroundColor: "#FFF7FD",
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 24,
    paddingBottom: 40,
    gap: 14,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: "DMSans_500Medium", fontSize: 24 },
  close: { padding: 10, minHeight: 44 },
  copy: { fontFamily: "DMSans_400Regular", fontSize: 15, lineHeight: 22 },
  note: {
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
    lineHeight: 18,
    color: "#625766",
  },
  error: { color: "#A81546", fontSize: 14 },
  input: {
    backgroundColor: "white",
    borderRadius: 20,
    padding: 14,
    fontFamily: "DMSans_400Regular",
    fontSize: 17,
  },
  button: {
    backgroundColor: JOURNAL_BLUE,
    padding: 14,
    borderRadius: 25,
    alignItems: "center",
  },
  buttonText: { color: "white", fontFamily: "DMSans_500Medium", fontSize: 17 },
});
