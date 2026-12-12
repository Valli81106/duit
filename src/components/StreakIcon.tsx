import React from "react";
import { Image } from "react-native";

export function StreakIcon({ size = 29 }: { size?: number }) {
  return (
    <Image
      source={require("../../assets/branding/streak-flame.png")}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible={false}
    />
  );
}
