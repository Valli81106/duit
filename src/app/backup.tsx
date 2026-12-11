import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import ArrowLeft from "lucide-react-native/icons/arrow-left";
import { GradientBackground } from "../components/GradientBackground";
import { useCloud } from "../cloud/CloudProvider";
import { useDataReset } from "../backup/ResetContext";
import {
  createBackup,
  discardPrepared,
  inspectBackup,
  restoreBackup,
  saveBackupToPhone,
} from "../backup/service";
import * as io from "../backup/io";
import { ArchiveFile, PreparedBackup } from "../backup/types";
import { JOURNAL_BLUE } from "../journal/dates";
import { restoreJob } from "../journal/driver";
import { finishPendingRestore } from "../backup/recovery";
import { clearJournalDrafts } from "../journal/useJournal";

export default function BackupScreen() {
  const cloud = useCloud(),
    reset = useDataReset();
  const [mode, setMode] = useState<"backup" | "restore">("backup"),
    [password, setPassword] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false),
    [recoveryRequired, setRecoveryRequired] = useState(false),
    [progress, setProgress] = useState(""),
    [notice, setNotice] = useState("");
  const [created, setCreated] = useState<ArchiveFile | null>(null),
    [picked, setPicked] = useState<ArchiveFile | null>(null),
    [prepared, setPrepared] = useState<PreparedBackup | null>(null),
    [confirmRestore, setConfirmRestore] = useState(false);
  const [lastSaved, setLastSaved] = useState<string | null>(null),
    [safety, setSafety] = useState<ArchiveFile | null>(null);
  const preparedRef = useRef(prepared),
    createdRef = useRef(created),
    busyRef = useRef(false);
  preparedRef.current = prepared;
  createdRef.current = created;
  useEffect(() => {
    void AsyncStorage.getItem("duit_backup_last_saved").then(setLastSaved);
    void AsyncStorage.getItem("duit_backup_safety")
      .then((raw) => {
        if (raw) setSafety(JSON.parse(raw));
      })
      .catch(() => {});
    return () => {
      if (preparedRef.current) void discardPrepared(preparedRef.current);
      if (createdRef.current) void io.removeFile(createdRef.current);
    };
  }, []);
  const work = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setNotice("");
    setProgress("Preparing…");
    try {
      await action();
    } catch (error) {
      setNotice(
        error instanceof Error
          ? error.message
          : "Could not finish. Your existing records have been kept; please retry.",
      );
      try {
        if (await restoreJob()) setRecoveryRequired(true);
      } catch {
        setRecoveryRequired(true);
      }
    } finally {
      setBusy(false);
      busyRef.current = false;
      setProgress("");
    }
  };
  const choose = async (recovery = false) => {
    try {
      const file =
        recovery && safety
          ? await io.fileInfo(safety.uri, safety.name)
          : await io.pickBackup();
      if (!file) return;
      if (prepared) await discardPrepared(prepared);
      setPrepared(null);
      setPicked(file);
      setPassword("");
      setConfirmation("");
      setConfirmRestore(false);
      setNotice("");
      setMode("restore");
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Could not open that backup.",
      );
    }
  };
  const create = () =>
    work(async () => {
      if (password.length < 10 || password !== confirmation)
        throw Error(
          "Use at least 10 characters and enter the same password twice.",
        );
      const file = await createBackup(cloud.scope, password, setProgress);
      if (created) await io.removeFile(created);
      setCreated(file);
      setPassword("");
      setConfirmation("");
      setNotice(
        "Backup created. Save it to a phone folder or share it to Drive. Remember your password: it cannot be recovered.",
      );
    });
  const inspect = () =>
    work(async () => {
      if (!picked || !password)
        throw Error("Choose a backup and enter its password.");
      const result = await inspectBackup(picked, password, setProgress);
      if (prepared) await discardPrepared(prepared);
      setPrepared(result);
      setConfirmRestore(false);
      setNotice(
        "All files and photo checksums verified. Review the contents before restoring.",
      );
    });
  const restore = () =>
    work(async () => {
      if (!prepared) return;
      await restoreBackup(
        prepared,
        cloud.scope,
        cloud.email,
        password,
        setProgress,
      );
      await discardPrepared(prepared);
      setPrepared(null);
      setPassword("");
      setConfirmRestore(false);
      reset();
      router.replace("/(tabs)/home");
    });
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            onPress={() => router.back()}
            style={styles.back}
          >
            <ArrowLeft size={24} />
          </Pressable>
          <Text style={styles.title}>Your data, kept safe</Text>
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Text style={styles.intro}>
            Everything in one password-protected file. No Duit login needed.
          </Text>
          <View style={styles.tabs}>
            {(["backup", "restore"] as const).map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityState={{ selected: mode === value }}
                onPress={() => {
                  setMode(value);
                  setConfirmRestore(false);
                  setNotice("");
                  setPassword("");
                  setConfirmation("");
                }}
                style={[styles.tab, mode === value && styles.active]}
              >
                <Text style={styles.tabText}>
                  {value === "backup" ? "Back up" : "Restore"}
                </Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.card}>
            {mode === "backup" ? (
              <>
                <Text style={styles.heading}>Back up everything</Text>
                <Text style={styles.copy}>
                  Journals, actual photo files, tasks and subtasks, habits and
                  history, events, tags, goals, theme, profile answers, and
                  saved settings.
                </Text>
                <TextInput
                  accessibilityLabel="New backup password"
                  placeholder="Backup password · at least 10 characters"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={password}
                  onChangeText={setPassword}
                  style={styles.input}
                />
                <TextInput
                  accessibilityLabel="Confirm backup password"
                  placeholder="Enter password again"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={confirmation}
                  onChangeText={setConfirmation}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={!cloud.ready || busy}
                  onPress={() => void create()}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Create complete backup</Text>
                </Pressable>
                {created && (
                  <View style={styles.saved}>
                    <Text style={styles.copy}>
                      {created.name} · {(created.size / 1024 / 1024).toFixed(1)}{" "}
                      MB
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() =>
                        void work(async () => {
                          setProgress("Saving and verifying the backup…");
                          const saved = await saveBackupToPhone(created);
                          const timestamp = new Date().toISOString();
                          setLastSaved(timestamp);
                          setNotice(
                            Platform.OS === "web"
                              ? "Backup download started. Check your browser's Downloads folder."
                              : `Backup saved and verified in your chosen folder. Keep the password safe.\n${saved.uri}`,
                          );
                        })
                      }
                      style={styles.button}
                    >
                      <Text style={styles.buttonText}>
                        {Platform.OS === "web"
                          ? "Download backup"
                          : "Save to phone folder"}
                      </Text>
                    </Pressable>
                    {Platform.OS !== "web" && (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          void work(async () => {
                            await io.shareBackup(created);
                            setNotice(
                              "Share sheet opened. Finish saving the file in Drive or Files. Duit cannot confirm whether the receiving app saved it.",
                            );
                          })
                        }
                        style={styles.secondary}
                      >
                        <Text style={styles.secondaryText}>
                          Share to Drive or another app
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
                {!!lastSaved && (
                  <Text style={styles.small}>
                    {Platform.OS === "web"
                      ? "Last download requested"
                      : "Last verified folder backup"}
                    : {new Date(lastSaved).toLocaleString()}
                  </Text>
                )}
              </>
            ) : (
              <>
                <Text style={styles.heading}>Restore a backup</Text>
                <Text style={styles.copy}>
                  Choose your .duitbackup file from phone storage or an
                  available document provider. Restore replaces current app
                  records. It does not merge two backups.
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void choose()}
                  style={styles.secondary}
                >
                  <Text style={styles.secondaryText}>Choose backup file</Text>
                </Pressable>
                {picked && <Text style={styles.small}>{picked.name}</Text>}
                <TextInput
                  accessibilityLabel="Restore backup password"
                  placeholder="Password used for this backup"
                  secureTextEntry
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    setConfirmRestore(false);
                    if (prepared) {
                      void discardPrepared(prepared);
                      setPrepared(null);
                    }
                  }}
                  style={styles.input}
                />
                <Pressable
                  accessibilityRole="button"
                  disabled={!picked || !password || busy}
                  onPress={() => void inspect()}
                  style={styles.button}
                >
                  <Text style={styles.buttonText}>Check backup</Text>
                </Pressable>
                {prepared && (
                  <View style={styles.saved}>
                    <Text style={styles.heading}>Ready to restore</Text>
                    <Text style={styles.copy}>
                      Created{" "}
                      {new Date(prepared.manifest.createdAt).toLocaleString()}
                      {"\n"}
                      {
                        prepared.snapshot.records.filter(
                          (row) =>
                            row.kind === "journal" &&
                            row.scope === prepared.manifest.primaryScope,
                        ).length
                      }{" "}
                      journals ·{" "}
                      {
                        prepared.snapshot.records.filter(
                          (row) =>
                            row.kind === "event" &&
                            row.scope === prepared.manifest.primaryScope,
                        ).length
                      }{" "}
                      events · {prepared.manifest.files.length - 1} photo files
                      {"\n"}
                      {Object.keys(prepared.snapshot.storage).length} saved data
                      items, plus revision history.
                    </Text>
                    <Text style={styles.copy}>
                      A recovery copy of your current data will be kept on this
                      device first, protected with the password entered above.
                      Keep Duit open until restoring finishes.
                    </Text>
                    {confirmRestore ? (
                      <>
                        <Text style={styles.warning}>
                          Replace the current data with this backup?
                        </Text>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => void restore()}
                          style={styles.button}
                        >
                          <Text style={styles.buttonText}>
                            Yes, replace and restore
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setConfirmRestore(false)}
                          style={styles.secondary}
                        >
                          <Text style={styles.secondaryText}>Cancel</Text>
                        </Pressable>
                      </>
                    ) : (
                      <Pressable
                        accessibilityRole="button"
                        disabled={!cloud.ready}
                        onPress={() => setConfirmRestore(true)}
                        style={styles.button}
                      >
                        <Text style={styles.buttonText}>
                          Restore this backup
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
                {safety && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => void choose(true)}
                    style={styles.secondary}
                  >
                    <Text style={styles.secondaryText}>
                      Open copy from before last restore
                    </Text>
                  </Pressable>
                )}
              </>
            )}
          </View>
          {!!notice && (
            <Text accessibilityRole="alert" style={styles.notice}>
              {notice}
            </Text>
          )}
          <Text style={styles.footer}>
            Save outside Duit's private storage. A phone-folder backup survives
            uninstalling Duit, but losing the phone can lose both copies. Keep
            another copy on your computer or Drive. Backups include private
            journal contents; keep the file and password safe.
          </Text>
        </ScrollView>
        <Modal
          visible={busy || recoveryRequired}
          transparent
          animationType="fade"
          onRequestClose={() => {}}
        >
          <View style={styles.busy}>
            <View style={styles.progress}>
              {busy && <ActivityIndicator color={JOURNAL_BLUE} />}
              <Text accessibilityLiveRegion="polite" style={styles.copy}>
                {progress}
              </Text>
              <Text style={styles.small}>
                Keep Duit open until this finishes.
              </Text>
              {recoveryRequired && !busy && (
                <>
                  <Text style={styles.copy}>
                    Restore was interrupted. Finish recovery before using your
                    data.
                  </Text>
                  <Text style={styles.small}>{notice}</Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() =>
                      void work(async () => {
                        await finishPendingRestore();
                        clearJournalDrafts();
                        reset();
                        router.replace("/(tabs)/home");
                      })
                    }
                    style={styles.button}
                  >
                    <Text style={styles.buttonText}>
                      Finish restore recovery
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          </View>
        </Modal>
      </SafeAreaView>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  back: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontFamily: "DMSans_700Bold", fontSize: 24, color: "white" },
  content: { padding: 20, paddingBottom: 60, gap: 18 },
  intro: {
    fontFamily: "DMSans_500Medium",
    fontSize: 17,
    color: "white",
    lineHeight: 24,
  },
  tabs: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 28,
    backgroundColor: "#FFFFFF60",
  },
  tab: {
    flex: 1,
    minHeight: 44,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  active: { backgroundColor: "white" },
  tabText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: JOURNAL_BLUE },
  card: {
    padding: 20,
    borderRadius: 24,
    backgroundColor: "#FFFFFFE8",
    gap: 14,
  },
  heading: { fontFamily: "DMSans_700Bold", fontSize: 20, color: JOURNAL_BLUE },
  copy: {
    fontFamily: "DMSans_400Regular",
    fontSize: 15,
    lineHeight: 23,
    color: "#25334B",
  },
  input: {
    borderWidth: 1,
    borderColor: "#B4CAE5",
    backgroundColor: "white",
    borderRadius: 14,
    padding: 14,
    fontSize: 15,
    color: "black",
    minHeight: 50,
  },
  button: {
    backgroundColor: JOURNAL_BLUE,
    borderRadius: 26,
    padding: 14,
    minHeight: 48,
    alignItems: "center",
  },
  buttonText: {
    fontFamily: "DMSans_700Bold",
    fontSize: 15,
    color: "white",
    textAlign: "center",
  },
  secondary: {
    padding: 12,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#8FA7E4",
    borderRadius: 24,
  },
  secondaryText: {
    fontFamily: "DMSans_500Medium",
    fontSize: 15,
    color: JOURNAL_BLUE,
    textAlign: "center",
  },
  saved: {
    gap: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: "#D5DFEF",
  },
  small: {
    fontFamily: "DMSans_400Regular",
    fontSize: 12,
    lineHeight: 18,
    color: "#59667C",
  },
  warning: { fontFamily: "DMSans_700Bold", color: "#9A234D", fontSize: 16 },
  notice: {
    backgroundColor: "#FFF3FB",
    padding: 16,
    borderRadius: 16,
    color: "#30314A",
    fontFamily: "DMSans_500Medium",
    fontSize: 15,
    lineHeight: 23,
  },
  footer: {
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    lineHeight: 20,
    color: "#25334B",
  },
  busy: {
    flex: 1,
    backgroundColor: "#0008",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  progress: {
    backgroundColor: "white",
    borderRadius: 24,
    padding: 28,
    gap: 18,
    width: "100%",
    maxWidth: 380,
  },
});
