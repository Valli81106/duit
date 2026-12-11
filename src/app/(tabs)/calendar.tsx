import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GradientBackground } from "../../components/GradientBackground";
export default function CalendarScreen() {
  return (
    <GradientBackground>
      <SafeAreaView style={styles.page}>
        <Text style={styles.title}>Calendar</Text>
        <View style={styles.card}>
          <Text style={styles.copy}>Your calendar is coming next.</Text>
          <Text style={styles.note}>
            Your saved events are safe. For now, head Home to focus on today.
          </Text>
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
