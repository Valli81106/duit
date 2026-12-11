import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GradientBackground } from "./GradientBackground";
export function TabPlaceholder({ title }: { title: string }) {
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.page}>
        <Text style={styles.title}>{title}</Text>
        <View style={styles.card}>
          <Text style={styles.copy}>Coming soon</Text>
          <Text style={styles.note}>A fresh space is on its way.</Text>
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, padding: 28 },
  title: {
    fontFamily: "DMSans_400Regular",
    color: "white",
    fontSize: 38,
    marginTop: 24,
  },
  card: {
    padding: 24,
    backgroundColor: "#FFFFFFCC",
    borderRadius: 24,
    marginTop: 30,
  },
  copy: { fontFamily: "DMSans_500Medium", fontSize: 22 },
  note: {
    fontFamily: "DMSans_400Regular",
    fontSize: 16,
    lineHeight: 24,
    marginTop: 14,
  },
});
