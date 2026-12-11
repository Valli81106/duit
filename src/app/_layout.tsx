import { CloudProvider } from "../cloud/CloudProvider";
import React, { useState } from "react";
import { DataResetContext } from "../backup/ResetContext";
import { Stack } from "expo-router";
import { useFonts } from "expo-font";
import { GochiHand_400Regular } from "@expo-google-fonts/gochi-hand/400Regular";
import { DMSans_400Regular } from "@expo-google-fonts/dm-sans/400Regular";
import { DMSans_500Medium } from "@expo-google-fonts/dm-sans/500Medium";
import { DMSans_700Bold } from "@expo-google-fonts/dm-sans/700Bold";
import { ActivityIndicator, View } from "react-native";
import "../../global.css";
export default function RootLayout() {
  const [generation, setGeneration] = useState(0);
  const [loaded, error] = useFonts({
    GochiHand_400Regular,
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
  });
  if (!loaded && !error)
    return (
      <View
        style={{
          flex: 1,
          backgroundColor: "#0892FF",
          justifyContent: "center",
        }}
      >
        <ActivityIndicator color="white" />
      </View>
    );
  return (
    <DataResetContext.Provider
      value={() => setGeneration((value) => value + 1)}
    >
      <CloudProvider key={generation}>
        <Stack screenOptions={{ headerShown: false }} />
      </CloudProvider>
    </DataResetContext.Provider>
  );
}
