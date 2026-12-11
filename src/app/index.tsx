import React, { useEffect, useRef, useState } from "react";
import { Animated, Text, View, StyleSheet, Pressable } from "react-native";
import { router } from "expo-router";
import Logo from "../../assets/branding/duitlogo.svg";
import { GradientBackground } from "../components/GradientBackground";
import { hasOnboarded } from "../storage/user";
export default function Index() {
  const opacity = useRef(new Animated.Value(1)).current;
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        // Keep the onboarding visible while reviewing designs in Expo Go.
        const done = __DEV__ ? false : await hasOnboarded();
        if (!active) return;
        Animated.timing(opacity, {
          toValue: 0,
          duration: 500,
          useNativeDriver: true,
        }).start(({ finished }) => {
          if (active && finished)
            router.replace(done ? "/(tabs)/home" : "/onboarding/welcome");
        });
      } catch {
        if (active) setFailed(true);
      }
    }, 1900);
    return () => {
      active = false;
      clearTimeout(timer);
      opacity.stopAnimation();
    };
  }, [opacity]);
  return (
    <GradientBackground glow>
      <Animated.View style={[styles.center, { opacity }]}>
        <Logo width={195} height={148} />
        <Text style={styles.word}>duit</Text>
        {failed && (
          <Pressable onPress={() => router.replace("/onboarding/welcome")}>
            <Text>Could not load your profile. Open setup →</Text>
          </Pressable>
        )}
      </Animated.View>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 130,
  },
  word: {
    fontFamily: "GochiHand_400Regular",
    fontSize: 80,
    letterSpacing: 9,
    color: "white",
    marginTop: 15,
  },
});
