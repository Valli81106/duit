import React, { useState } from "react";
import {
  Platform,
  StyleSheet,
  Text,
  TextLayoutEvent,
  View,
} from "react-native";

/** Draw a strong strike on every native text line, including wrapped labels. */
export function TaskText({
  text,
  done,
  small = false,
}: {
  text: string;
  done: boolean;
  small?: boolean;
}) {
  const [lines, setLines] = useState<
    { x: number; y: number; width: number; height: number }[]
  >([]);
  const layout = (event: TextLayoutEvent) => {
    const next = event.nativeEvent.lines.map(({ x, y, width, height }) => ({
      x,
      y,
      width,
      height,
    }));
    setLines((previous) =>
      JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
  };
  return (
    <View style={[styles.wrap, small && styles.sub]}>
      <Text
        onTextLayout={layout}
        style={[
          styles.text,
          { fontSize: small ? 14 : 18 },
          done && styles.done,
          done && (Platform.OS === "web" || !lines.length) && styles.fallback,
        ]}
      >
        {text}
      </Text>
      {done &&
        Platform.OS !== "web" &&
        lines.map((line, index) => (
          <View
            key={index}
            pointerEvents="none"
            style={[
              styles.strike,
              {
                left: line.x,
                top: line.y + line.height * 0.55,
                width: line.width,
              },
            ]}
          />
        ))}
    </View>
  );
}
const styles = StyleSheet.create({
  wrap: { flexShrink: 1, position: "relative", maxWidth: "100%" },
  sub: { flex: 1 },
  text: { fontFamily: "DMSans_700Bold", color: "#080808" },
  done: { fontFamily: "DMSans_400Regular", color: "#526D85" },
  fallback: {
    textDecorationLine: "line-through",
    textDecorationColor: "#526D85",
    textDecorationStyle: "double",
  },
  strike: {
    position: "absolute",
    height: 2.5,
    borderRadius: 2,
    backgroundColor: "#526D85",
  },
});
