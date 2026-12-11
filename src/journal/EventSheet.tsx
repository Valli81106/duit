import React, { useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import X from "lucide-react-native/icons/x";
import { randomUUID } from "../utils/id";
import { JournalEvent } from "./types";
import { JOURNAL_BLUE, dateLabel } from "./dates";
const COLORS = [
  "#FD85DF",
  "#000DFF",
  "#FF8A22",
  "#8CDCA9",
  "#B69AFF",
  "#D7D7D7",
];
export function EventSheet({
  event,
  day,
  onClose,
  onSave,
}: {
  event: JournalEvent | null;
  day: string;
  onClose: () => void;
  onSave: (event: JournalEvent) => Promise<void>;
}) {
  const [name, setName] = useState(event?.name ?? ""),
    [color, setColor] = useState(event?.color ?? COLORS[0]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const save = async () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await onSave({
        id: event?.id ?? randomUUID(),
        day,
        name: name.trim(),
        color,
        updatedAt: "",
        synced: false,
      });
      onClose();
    } catch {
      setError("Could not save this event. Please retry.");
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
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>
              {event ? "Edit event" : "Add event"} · {dateLabel(day)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close event editor"
              onPress={onClose}
              disabled={busy}
              style={styles.close}
            >
              <X color="black" size={22} />
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="Event name"
            value={name}
            onChangeText={setName}
            maxLength={250}
            autoFocus
            placeholder="What’s happening?"
            style={styles.input}
          />
          <Text style={styles.label}>Event color</Text>
          <View style={styles.colors}>
            {COLORS.map((value) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={`Event color ${value}`}
                accessibilityState={{ selected: color === value }}
                onPress={() => setColor(value)}
                style={[
                  styles.color,
                  {
                    backgroundColor: value,
                    borderWidth: color === value ? 3 : 0,
                  },
                ]}
              />
            ))}
          </View>
          {!!error && (
            <Text accessibilityRole="alert" style={styles.error}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            disabled={busy || !name.trim()}
            onPress={save}
            style={[styles.button, { opacity: busy || !name.trim() ? 0.5 : 1 }]}
          >
            <Text style={styles.buttonText}>
              {busy ? "Saving…" : "Add to Kalendar"}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "#0003", justifyContent: "flex-end" },
  sheet: {
    backgroundColor: "#FFF5FC",
    padding: 24,
    paddingBottom: 40,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: { fontFamily: "DMSans_500Medium", fontSize: 22, flex: 1 },
  close: { padding: 10 },
  input: {
    backgroundColor: "white",
    borderRadius: 24,
    padding: 14,
    fontFamily: "DMSans_400Regular",
    fontSize: 18,
  },
  label: { fontFamily: "DMSans_400Regular", fontSize: 15 },
  colors: { flexDirection: "row", gap: 10 },
  color: { width: 40, height: 40, borderRadius: 22, borderColor: "black" },
  button: {
    backgroundColor: JOURNAL_BLUE,
    padding: 14,
    alignItems: "center",
    borderRadius: 28,
  },
  buttonText: { fontFamily: "DMSans_500Medium", fontSize: 18, color: "white" },
  error: { color: "#A91648", fontSize: 14 },
});
