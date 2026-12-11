import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  View,
  ViewStyle,
} from "react-native";
import {
  GlassView,
  isGlassEffectAPIAvailable,
  isLiquidGlassAvailable,
} from "expo-glass-effect";
import { LinearGradient } from "expo-linear-gradient";

export function GlassTabBackground() {
  const [reduceTransparency, setReduceTransparency] = useState(true);
  useEffect(() => {
    if (typeof AccessibilityInfo.isReduceTransparencyEnabled !== "function") {
      setReduceTransparency(false);
      return;
    }
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled()
      .then((value) => {
        if (active) setReduceTransparency(value);
      })
      .catch(() => {
        if (active) setReduceTransparency(false);
      });
    const listener = AccessibilityInfo.addEventListener(
      "reduceTransparencyChanged",
      setReduceTransparency,
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  const nativeGlass =
    Platform.OS === "ios" &&
    isGlassEffectAPIAvailable() &&
    isLiquidGlassAvailable();
  return (
    <View
      pointerEvents="none"
      style={[styles.shell, reduceTransparency && styles.opaque]}
    >
      {nativeGlass ? (
        <GlassView
          glassEffectStyle="regular"
          colorScheme="light"
          style={StyleSheet.absoluteFill}
        />
      ) : (
        !reduceTransparency && (
          <LinearGradient
            colors={[
              "rgba(255,255,255,0.68)",
              "rgba(240,245,255,0.30)",
              "rgba(255,255,255,0.48)",
            ]}
            locations={[0, 0.55, 1]}
            style={[
              StyleSheet.absoluteFill,
              Platform.OS === "web" && styles.webBlur,
            ]}
          />
        )
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  shell: {
    ...StyleSheet.absoluteFill,
    borderRadius: 36,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.72)",
  },
  opaque: { backgroundColor: "#F0F3FA" },
  webBlur: { backdropFilter: "blur(24px) saturate(160%)" } as ViewStyle,
});
