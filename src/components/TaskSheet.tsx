import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Plus from "lucide-react-native/icons/plus";
import X from "lucide-react-native/icons/x";
import Tag from "lucide-react-native/icons/tag";
import Circle from "lucide-react-native/icons/circle";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Task } from "../types";
import { makeId } from "../storage/tasks";
import { palette } from "./GradientBackground";
import { ColorTags, getColorTags } from "../storage/tags";
import { Habit } from "../storage/setup";
import { normalizeDay } from "../journal/dates";
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const COLORS = [
  "#FF8A22",
  "#FD85DF",
  "#0892FF",
  "#8CDCA9",
  "#B69AFF",
  "#D7D7D7",
];
export function TaskSheet({
  task,
  day,
  onClose,
  onSave,
  onDelete,
  onSaveHabit,
}: {
  task: Task | null;
  day: string;
  onClose: () => void;
  onSave: (task: Task) => Promise<void>;
  onDelete: () => Promise<void>;
  onSaveHabit: (habit: Habit) => Promise<void>;
}) {
  const [mode, setMode] = useState<"Task" | "Habit">("Task");
  const [habitName, setHabitName] = useState("");
  const [habitDays, setHabitDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [draft, setDraft] = useState<Task>(() =>
    task
      ? JSON.parse(JSON.stringify(task))
      : {
          id: makeId(),
          label: "",
          done: false,
          dateKey: day,
          subTasks: [],
          color: COLORS[0],
          tag: "",
        },
  );
  const [tagging, setTagging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [colorTags, setColorTags] = useState<ColorTags>({});
  const [tagsReady, setTagsReady] = useState(false);
  useEffect(() => {
    let active = true;
    getColorTags()
      .then((tags) => {
        if (!active) return;
        setColorTags(tags);
        if (!task)
          setDraft((current) => ({
            ...current,
            tag: tags[current.color!] ?? "",
          }));
        setTagsReady(true);
      })
      .catch(() => {
        if (active)
          setError(
            "Could not load your saved tags. Close and reopen this sheet to retry.",
          );
      });
    return () => {
      active = false;
    };
  }, [task]);
  const insets = useSafeAreaInsets();
  const save = async () => {
    if (busy) return;
    if (mode === "Habit") {
      if (!habitName.trim() || !habitDays.length) return;
      setBusy(true);
      setError("");
      try {
        await onSaveHabit({
          id: draft.id,
          name: habitName.trim(),
          days: [...habitDays].sort(),
          createdOn: normalizeDay(day),
        });
        onClose();
      } catch {
        setError("Could not save your habit. Please retry.");
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!draft.label.trim() || !tagsReady) return;
    setBusy(true);
    setError("");
    try {
      await onSave({
        ...draft,
        label: draft.label.trim(),
        tag: draft.tag?.trim(),
        subTasks: draft.subTasks
          .filter((sub) => sub.label.trim())
          .map((sub) => ({ ...sub, label: sub.label.trim() })),
      });
      onClose();
    } catch {
      setError("Could not save. Please retry.");
    } finally {
      setBusy(false);
    }
  };
  const removeMain = async () => {
    if (busy) return;
    if (!task) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      await onDelete();
      onClose();
    } catch {
      setError("Could not delete. Please retry.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      visible
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!busy) onClose();
      }}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <Pressable
          accessibilityLabel="Close task sheet"
          onPress={onClose}
          style={styles.backdrop}
          disabled={busy}
        />
        <View
          accessibilityViewIsModal
          style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 20) }]}
        >
          <View style={styles.handle} />
          {!task && (
            <View accessibilityRole="tablist" style={styles.segments}>
              {(["Task", "Habit"] as const).map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: mode === item }}
                  disabled={busy}
                  onPress={() => {
                    setMode(item);
                    setError("");
                  }}
                  style={[
                    styles.segment,
                    mode === item && styles.segmentActive,
                  ]}
                >
                  <Text style={styles.segmentText}>{item}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close task sheet"
            disabled={busy}
            onPress={onClose}
            style={styles.close}
          >
            <X color="white" size={20} />
          </Pressable>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            style={{ maxHeight: 420 }}
          >
            {mode === "Habit" ? (
              <View style={styles.habitForm}>
                <Text style={styles.habitLabel}>
                  Make a little room for a new habit
                </Text>
                <TextInput
                  accessibilityLabel="Habit name"
                  placeholder="Habit name"
                  placeholderTextColor="#9BA0A6"
                  value={habitName}
                  onChangeText={setHabitName}
                  maxLength={250}
                  editable={!busy}
                  style={[styles.input, { flex: 0 }]}
                />
                <Text style={styles.habitLabel}>Repeat on</Text>
                <View style={styles.days}>
                  {DAYS.map((label, index) => (
                    <Pressable
                      key={label}
                      accessibilityRole="checkbox"
                      accessibilityLabel={`${["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][index]} for new habit`}
                      accessibilityState={{
                        checked: habitDays.includes(index),
                      }}
                      disabled={busy}
                      onPress={() =>
                        setHabitDays((current) =>
                          current.includes(index)
                            ? current.filter((day) => day !== index)
                            : [...current, index],
                        )
                      }
                      style={[
                        styles.day,
                        habitDays.includes(index) && styles.segmentActive,
                      ]}
                    >
                      <Text style={styles.segmentText}>{label}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.tagHint}>
                  {habitDays.length
                    ? "Your habit will appear on Home on these days."
                    : "Choose at least one day."}
                </Text>
              </View>
            ) : (
              <>
                <View style={styles.row}>
                  <Circle color={draft.color} size={23} />
                  <TextInput
                    accessibilityLabel="Task name"
                    placeholder="What needs doing?"
                    placeholderTextColor="#9BA0A6"
                    autoFocus
                    value={draft.label}
                    maxLength={250}
                    onChangeText={(label) => {
                      if (!label && draft.label) {
                        void removeMain();
                      } else setDraft((current) => ({ ...current, label }));
                    }}
                    style={[styles.input, styles.mainInput]}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Add subtask"
                    disabled={busy}
                    onPress={() =>
                      setDraft((current) => ({
                        ...current,
                        subTasks: [
                          ...current.subTasks,
                          {
                            id: makeId(),
                            label: "",
                            done: false,
                            subTasks: [],
                          },
                        ],
                      }))
                    }
                    style={styles.icon}
                  >
                    <Plus size={19} color={palette.pink} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Task tag and color"
                    onPress={() => setTagging(!tagging)}
                    style={[styles.color, { backgroundColor: draft.color }]}
                  />
                </View>
                {draft.subTasks.map((sub, index) => (
                  <View key={sub.id} style={styles.subRow}>
                    <Circle color="white" size={12} />
                    <TextInput
                      accessibilityLabel={`Subtask ${index + 1}`}
                      placeholder="Subtask"
                      placeholderTextColor="#9BA0A6"
                      value={sub.label}
                      maxLength={250}
                      onKeyPress={({ nativeEvent }) => {
                        if (nativeEvent.key === "Backspace" && !sub.label)
                          setDraft((current) => ({
                            ...current,
                            subTasks: current.subTasks.filter(
                              (item) => item.id !== sub.id,
                            ),
                          }));
                      }}
                      onChangeText={(label) =>
                        setDraft((current) => ({
                          ...current,
                          subTasks:
                            !label && sub.label
                              ? current.subTasks.filter(
                                  (item) => item.id !== sub.id,
                                )
                              : current.subTasks.map((item) =>
                                  item.id === sub.id
                                    ? { ...item, label }
                                    : item,
                                ),
                        }))
                      }
                      style={[styles.input, styles.subInput]}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Remove subtask ${index + 1}`}
                      onLongPress={() =>
                        setDraft((current) => ({
                          ...current,
                          subTasks: current.subTasks.filter(
                            (item) => item.id !== sub.id,
                          ),
                        }))
                      }
                      onPress={() =>
                        setDraft((current) => ({
                          ...current,
                          subTasks: current.subTasks.filter(
                            (item) => item.id !== sub.id,
                          ),
                        }))
                      }
                      style={styles.icon}
                    >
                      <X color="#AAA" size={15} />
                    </Pressable>
                  </View>
                ))}
                {tagging && (
                  <View style={styles.tagPanel}>
                    <View style={styles.row}>
                      <Tag size={17} color={palette.pink} />
                      <TextInput
                        accessibilityLabel="Task tag"
                        editable={tagsReady && !busy}
                        value={draft.tag}
                        onChangeText={(tag) =>
                          setDraft((current) => ({ ...current, tag }))
                        }
                        maxLength={24}
                        placeholder="work, personal…"
                        placeholderTextColor="#9BA0A6"
                        style={styles.input}
                      />
                    </View>
                    <View style={styles.row}>
                      {COLORS.map((color) => (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`Choose ${colorTags[color] ?? color}`}
                          disabled={!tagsReady || busy}
                          accessibilityState={{
                            selected: draft.color === color,
                          }}
                          key={color}
                          onPress={() =>
                            setDraft((current) => ({
                              ...current,
                              color,
                              tag: colorTags[color] ?? "",
                            }))
                          }
                          style={[
                            styles.color,
                            {
                              backgroundColor: color,
                              borderWidth: color === draft.color ? 2 : 0,
                              borderColor: "white",
                            },
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={styles.tagHint}>
                      {draft.tag?.trim()
                        ? `${draft.tag.trim()} · remembered for this color when saved`
                        : "Name this color once, then select it for future tasks."}
                    </Text>
                  </View>
                )}
              </>
            )}
            {!!error && (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            )}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              mode === "Habit" ? "Add habit" : task ? "Save task" : "Add task"
            }
            disabled={
              busy ||
              (mode === "Habit"
                ? !habitName.trim() || !habitDays.length
                : !tagsReady || !draft.label.trim())
            }
            onPress={save}
            style={[
              styles.add,
              {
                opacity:
                  busy ||
                  (mode === "Habit"
                    ? !habitName.trim() || !habitDays.length
                    : !tagsReady || !draft.label.trim())
                    ? 0.45
                    : 1,
              },
            ]}
          >
            <Text style={styles.addText}>
              {busy ? "Saving…" : task ? "Save" : "Add"}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  segments: {
    flexDirection: "row",
    alignSelf: "center",
    backgroundColor: "#555B62",
    borderRadius: 24,
    padding: 3,
    marginBottom: 26,
  },
  segment: {
    paddingHorizontal: 22,
    minHeight: 36,
    borderRadius: 22,
    justifyContent: "center",
  },
  segmentActive: { backgroundColor: "#FF00A8" },
  segmentText: { color: "white", fontFamily: "DMSans_700Bold", fontSize: 14 },
  habitForm: { gap: 16, paddingTop: 4 },
  habitLabel: { color: "white", fontFamily: "DMSans_500Medium", fontSize: 16 },
  days: { flexDirection: "row", gap: 3 },
  day: {
    flex: 1,
    minHeight: 44,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#333",
  },
  tagHint: {
    color: "#DDC5D8",
    fontFamily: "DMSans_400Regular",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  overlay: { flex: 1, justifyContent: "flex-end" },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: "#0001" },
  sheet: {
    backgroundColor: "#000",
    borderTopLeftRadius: 50,
    borderTopRightRadius: 50,
    paddingHorizontal: 24,
    paddingTop: 14,
    minHeight: 265,
  },
  handle: {
    width: 38,
    height: 4,
    backgroundColor: "#555",
    borderRadius: 4,
    alignSelf: "center",
    marginBottom: 30,
  },
  close: { position: "absolute", right: 17, top: 15, padding: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "#555B62",
    borderRadius: 24,
    minHeight: 40,
    paddingHorizontal: 13,
    paddingVertical: 6,
    color: "white",
    fontFamily: "DMSans_400Regular",
    fontSize: 16,
  },
  mainInput: { minHeight: 34 },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
    marginLeft: 36,
    marginBottom: 7,
  },
  subInput: { minHeight: 30, fontSize: 14, maxWidth: 210 },
  icon: {
    minWidth: 36,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  color: { width: 28, height: 28, borderRadius: 20 },
  tagPanel: { paddingTop: 18 },
  add: {
    backgroundColor: "#FF00A8",
    borderRadius: 30,
    alignSelf: "center",
    paddingHorizontal: 24,
    paddingVertical: 8,
    minHeight: 44,
    justifyContent: "center",
    marginTop: 26,
    marginBottom: 4,
  },
  addText: { fontFamily: "DMSans_500Medium", color: "white", fontSize: 21 },
  error: {
    color: palette.pink,
    fontFamily: "DMSans_400Regular",
    paddingVertical: 10,
  },
});
