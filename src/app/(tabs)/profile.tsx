import React from "react";
import { View, Text, StyleSheet } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { GradientBackground } from "../../components/GradientBackground";
import { BackupControl } from "../../cloud/BackupControl";
export default function PlaceholderScreen() {
  return (
    <GradientBackground home>
      <SafeAreaView style={styles.root}>
        <Text style={styles.title}>Profile</Text>
        <View style={styles.card}>
          <Text style={styles.copy}>Your profile design is coming later.</Text>
          <BackupControl />
        </View>
      </SafeAreaView>
    </GradientBackground>
  );
}
const styles = StyleSheet.create({
  root: { flex: 1, padding: 24 },
  title: {
    fontFamily: "DMSans_700Bold",
    fontSize: 32,
    color: "white",
    marginTop: 20,
  },
  card: {
    marginTop: 30,
    padding: 24,
    borderRadius: 24,
    backgroundColor: "#FFFFFFD9",
  },
  copy: { fontFamily: "DMSans_400Regular", fontSize: 16, textAlign: "center" },
});
