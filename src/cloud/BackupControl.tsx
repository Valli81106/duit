import React from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { router } from "expo-router";
import HardDrive from "lucide-react-native/icons/hard-drive";
import { JOURNAL_BLUE } from "../journal/dates";
export function BackupControl() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Backup and restore all data"
      onPress={() => router.push("/backup")}
      style={styles.button}
    >
      <HardDrive size={14} color={JOURNAL_BLUE} />
      <Text style={styles.text}>Backup & restore</Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 44,
    marginTop: 4,
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  text: { fontFamily: "DMSans_500Medium", fontSize: 12, color: JOURNAL_BLUE },
});
