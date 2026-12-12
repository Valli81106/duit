import React, { useRef } from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Check from "lucide-react-native/icons/check";
import ChevronsRight from "lucide-react-native/icons/chevrons-right";
import { LinearGradient } from "expo-linear-gradient";
export function HabitRow({
  name,
  done,
  disabled,
  onToggle,
  onDelete,
}: {
  name: string;
  done: boolean;
  disabled: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const x = useRef(new Animated.Value(0)).current;
  const callbacks = useRef({ done, disabled, onToggle });
  callbacks.current = { done, disabled, onToggle };
  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 12 &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.5,
      onPanResponderMove: (_, gesture) =>
        x.setValue(Math.max(-65, Math.min(90, gesture.dx))),
      onPanResponderRelease: (_, gesture) => {
        const current = callbacks.current;
        if (
          !current.disabled &&
          ((gesture.dx > 60 && !current.done) ||
            (gesture.dx < -60 && current.done))
        )
          current.onToggle();
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () =>
        Animated.spring(x, { toValue: 0, useNativeDriver: true }).start(),
    }),
  ).current;
  return (
    <View style={styles.track}>
      <Animated.View
        {...pan.panHandlers}
        style={{ transform: [{ translateX: x }] }}
      >
        <LinearGradient
          colors={done ? ["#0867D8", "#3358C7"] : ["#FD85DF", "#E79ADE"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.gradient}
        >
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={name}
            accessibilityState={{ checked: done, disabled }}
            onPress={onToggle}
            disabled={disabled}
            onLongPress={onDelete}
            style={styles.row}
          >
            <Text style={[styles.name, { color: done ? "white" : "#301C35" }]}>
              {name}
            </Text>
            {done ? (
              <View style={styles.completed}>
                <Check size={20} color="white" strokeWidth={3.5} />
              </View>
            ) : (
              <ChevronsRight size={19} color="#301C35" />
            )}
          </Pressable>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}
const styles = StyleSheet.create({
  completed: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#FFFFFF26",
    alignItems: "center",
    justifyContent: "center",
  },
  track: { borderRadius: 24, backgroundColor: "#FFFFFF20", marginBottom: 8 },
  gradient: {
    borderRadius: 24,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  row: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 40,
    paddingLeft: 16,
    paddingRight: 14,
  },
  name: {
    fontFamily: "DMSans_500Medium",
    fontSize: 20,
    color: "white",
    flex: 1,
  },
});
