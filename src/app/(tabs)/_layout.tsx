import React from "react";
import { Text, View, useWindowDimensions } from "react-native";
import { GlassTabBackground } from "../../components/GlassTabBackground";
import { Tabs } from "expo-router";
import BookOpen from "lucide-react-native/icons/book-open";
import CalendarDays from "lucide-react-native/icons/calendar-days";
import House from "lucide-react-native/icons/house";
import UserRound from "lucide-react-native/icons/user-round";
import type { LucideIcon } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
function TabSymbol({
  icon: Icon,
  focused,
  label,
}: {
  icon: LucideIcon;
  focused: boolean;
  label: string;
}) {
  return (
    <View
      style={{
        width: "100%",
        maxWidth: 86,
        height: 56,
        borderRadius: 28,
        backgroundColor: focused ? "rgba(255,255,255,0.65)" : "transparent",
        borderWidth: 1,
        borderColor: focused ? "rgba(255,255,255,0.8)" : "transparent",
        gap: 2,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon
        size={24}
        color={focused ? "#000DFF" : "#182740"}
        fill={Icon === House && focused ? "#000DFF" : "none"}
      />
      <Text
        style={{
          fontFamily: focused ? "DMSans_700Bold" : "DMSans_500Medium",
          fontSize: 10,
          color: focused ? "#000DFF" : "#182740",
        }}
      >
        {label}
      </Text>
    </View>
  );
}
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarHideOnKeyboard: true,
        tabBarBackground: () => <GlassTabBackground />,
        tabBarIconStyle: { width: "100%", height: 56 },
        tabBarItemStyle: { borderRadius: 30 },
        tabBarActiveTintColor: "#000",
        tabBarInactiveTintColor: "#000",
        tabBarStyle: {
          position: "absolute",
          bottom: Math.max(insets.bottom, 16),
          marginHorizontal: Math.max(16, (width - 380) / 2),
          height: 68,
          paddingTop: 6,
          paddingBottom: 6,
          paddingHorizontal: 6,
          borderRadius: 36,
          backgroundColor: "transparent",
          borderTopWidth: 0,
          shadowColor: "#243960",
          shadowOffset: { width: 0, height: 6 },
          shadowOpacity: 0.16,
          shadowRadius: 18,
          elevation: 6,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarAccessibilityLabel: "Home",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={House} focused={focused} label="Home" />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          tabBarAccessibilityLabel: "Calendar",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={CalendarDays} focused={focused} label="Calendar" />
          ),
        }}
      />
      <Tabs.Screen
        name="log"
        options={{
          title: "Logs",
          tabBarAccessibilityLabel: "Logs",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={BookOpen} focused={focused} label="Logs" />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarAccessibilityLabel: "Profile",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={UserRound} focused={focused} label="Profile" />
          ),
        }}
      />
      <Tabs.Screen name="todo" options={{ href: null }} />
    </Tabs>
  );
}
