import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
export function DeletePrompt({
  name,
  onCancel,
  onDelete,
}: {
  name: string | null;
  onCancel: () => void;
  onDelete: () => void;
}) {
  return (
    <Modal
      visible={name !== null}
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.card}>
          <Text style={styles.title}>Delete {name}?</Text>
          <Text style={styles.copy}>This removes it from your saved list.</Text>
          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={onCancel}
              style={styles.button}
            >
              <Text>Cancel</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onDelete}
              style={styles.button}
            >
              <Text style={{ color: "#B51B48" }}>Delete</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#0007",
    justifyContent: "center",
    padding: 28,
  },
  card: { backgroundColor: "white", padding: 24, borderRadius: 24 },
  title: { fontFamily: "DMSans_500Medium", fontSize: 22 },
  copy: { fontFamily: "DMSans_400Regular", marginTop: 12 },
  actions: { flexDirection: "row", justifyContent: "flex-end", marginTop: 20 },
  button: { padding: 14, minHeight: 44 },
});
