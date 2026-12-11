import React, { useEffect, useRef } from "react";
import {
  Animated,
  StyleSheet,
  View,
  useWindowDimensions,
  AccessibilityInfo,
  Easing,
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
  flow = false,
}: {
  children: React.ReactNode;
  glow?: boolean;
  welcome?: boolean;
  home?: boolean;
  flow?: boolean;
}) {
  const motion = useRef(new Animated.Value(0)).current;
  const { width, height } = useWindowDimensions();
  useEffect(() => {
    let loop: Animated.CompositeAnimation | undefined;
    let disposed = false;
    const animate = (reduce: boolean) => {
      loop?.stop();
      motion.setValue(0);
      if (disposed || reduce || (!glow && !flow)) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(motion, {
            toValue: 1,
            duration: flow ? 12000 : 3300,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(motion, {
            toValue: 0,
            duration: flow ? 12000 : 3300,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );
      loop.start();
    };
    void AccessibilityInfo.isReduceMotionEnabled()
      .then(animate)
      .catch(() => animate(true));
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      animate,
    );
    return () => {
      disposed = true;
      loop?.stop();
      subscription.remove();
    };
  }, [glow, flow, motion]);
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
      {flow && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            width: width * 3,
            height: height * 2.8,
            left: -width,
            top: -height * 0.9,
            transform: [
              {
                translateX: motion.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-width * 0.25, width * 0.25],
                }),
              },
              {
                translateY: motion.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-height * 0.55, height * 0.55],
                }),
              },
              {
                rotate: motion.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["-10deg", "10deg"],
                }),
              },
            ],
          }}
        >
          <LinearGradient
            colors={[
              palette.blue,
              "#60A8FF",
              palette.pink,
              "#90A4FF",
              palette.blue,
            ]}
            locations={[0, 0.23, 0.5, 0.77, 1]}
            start={{ x: 0.15, y: 0 }}
            end={{ x: 0.85, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      )}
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
  root: { flex: 1, overflow: "hidden" },
  glow: {
    position: "absolute",
    top: "18%",
    left: 0,
    right: 0,
    alignItems: "center",
  },
});
