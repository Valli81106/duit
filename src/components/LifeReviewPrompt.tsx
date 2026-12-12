import React, { useCallback, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { router, useFocusEffect } from "expo-router";
import {
  getWheelReviewDue,
  dismissWheelReviewPrompt,
  LifeReview,
} from "../storage/profile";
export function LifeReviewPrompt() {
  const [due, setDue] = useState<LifeReview | null>(null),
    [error, setError] = useState("");
  const locked = useRef(false);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      const check = async () => {
        try {
          const review = await getWheelReviewDue();
          if (active) setDue(review);
        } catch {
          /* The profile still exposes manual review if the reminder cannot load. */
        }
      };
      void check();
      const subscription = AppState.addEventListener("change", (state) => {
        if (state === "active") void check();
      });
      return () => {
        active = false;
        subscription.remove();
        setDue(null);
      };
    }, []),
  );
  const dismiss = async (review: boolean) => {
    if (!due || locked.current) return;
    locked.current = true;
    setError("");
    try {
      await dismissWheelReviewPrompt(due.id);
      const id = due.id;
      setDue(null);
      if (review)
        router.navigate({
          pathname: "/(tabs)/profile",
          params: { reviewWheel: id },
        });
    } catch {
      setError("Could not save your choice. Please try again.");
    } finally {
      locked.current = false;
    }
  };
  return (
    <Modal
      visible={!!due}
      transparent
      animationType="fade"
      onRequestClose={() => void dismiss(false)}
    >
      <View style={styles.overlay}>
        <View accessibilityViewIsModal style={styles.card}>
          <Text style={styles.title}>Time to check in</Text>
          <Text style={styles.copy}>
            It’s been a month since your last Wheel of Life review. Review and
            update your wheel, then compare it with your earlier check-ins.
          </Text>
          {!!error && (
            <Text accessibilityRole="alert" style={styles.copy}>
              {error}
            </Text>
          )}
          <Pressable
            accessibilityRole="button"
            onPress={() => void dismiss(true)}
            style={styles.primary}
          >
            <Text style={styles.primaryText}>Review and update</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => void dismiss(false)}
            style={styles.secondary}
          >
            <Text style={styles.copy}>Remind me tomorrow</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#06162B80",
    padding: 24,
    justifyContent: "center",
  },
  card: { backgroundColor: "#EEF7FF", borderRadius: 28, padding: 24, gap: 16 },
  title: { fontFamily: "DMSans_700Bold", fontSize: 25, color: "#080808" },
  copy: {
    fontFamily: "DMSans_400Regular",
    fontSize: 16,
    lineHeight: 24,
    color: "#23334A",
  },
  primary: {
    backgroundColor: "#080808",
    borderRadius: 24,
    padding: 14,
    alignItems: "center",
  },
  primaryText: { fontFamily: "DMSans_700Bold", fontSize: 16, color: "white" },
  secondary: { minHeight: 44, alignItems: "center", justifyContent: "center" },
});
