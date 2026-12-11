import React, { useEffect, useRef } from "react";
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  AccessibilityInfo,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Defs, RadialGradient, Stop, Ellipse } from "react-native-svg";

export const palette = {
  blue: "#0892FF",
  pink: "#FD85DF",
  pale: "#D3E6EF",
  ink: "#080808",
};
export function GradientBackground({
  children,
  glow = false,
  welcome = false,
  home = false,
}: {
  children: React.ReactNode;
  glow?: boolean;
  welcome?: boolean;
  home?: boolean;
}) {
  const motion = useRef(new Animated.Value(0)).current;
  const { width } = useWindowDimensions();
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let disposed = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (disposed || reduce || !glow) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(motion, {
            toValue: 1,
            duration: 3300,
            useNativeDriver: true,
          }),
          Animated.timing(motion, {
            toValue: 0,
            duration: 3300,
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    });
    return () => {
      disposed = true;
      loop?.stop();
    };
  }, [glow, motion]);
  return (
    <View style={styles.root}>
      <LinearGradient
        colors={
          welcome
            ? [palette.blue, "#8089ED", palette.pink]
            : home
              ? [palette.blue, "#69BEFF", "#FAFCFF"]
              : [palette.blue, palette.blue, palette.pale]
        }
        locations={welcome ? [0, 0.48, 1] : home ? [0, 0.5, 1] : [0, 0.43, 1]}
        style={StyleSheet.absoluteFill}
      />
      {glow && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.glow,
            {
              transform: [
                {
                  translateX: motion.interpolate({
                    inputRange: [0, 1],
                    outputRange: [-28, 28],
                  }),
                },
                {
                  scale: motion.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1.18],
                  }),
                },
              ],
            },
          ]}
        >
          <Svg width={width} height={430} viewBox="0 0 400 430">
            <Defs>
              <RadialGradient id="pink">
                <Stop offset="0" stopColor={palette.pink} stopOpacity="1" />
                <Stop
                  offset="0.45"
                  stopColor={palette.pink}
                  stopOpacity="0.85"
                />
                <Stop offset="1" stopColor={palette.pink} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Ellipse cx="200" cy="215" rx="200" ry="175" fill="url(#pink)" />
          </Svg>
        </Animated.View>
      )}
      {children}
    </View>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1 },
  glow: {
    position: "absolute",
    top: "18%",
    left: 0,
    right: 0,
    alignItems: "center",
  },
});
