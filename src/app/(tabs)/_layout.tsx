import React from "react";
import { View } from "react-native";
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
}: {
  icon: LucideIcon;
  focused: boolean;
}) {
  return (
    <View
      style={{
        width: 70,
        height: 48,
        borderRadius: 28,
        backgroundColor: focused ? "#91D0FF" : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon
        size={28}
        color="black"
        fill={Icon === House && focused ? "black" : "none"}
      />
    </View>
  );
}
export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarShowLabel: false,
        tabBarActiveTintColor: "#000",
        tabBarInactiveTintColor: "#000",
        tabBarStyle: {
          position: "absolute",
          bottom: Math.max(insets.bottom, 18),
          marginHorizontal: 64,
          height: 54,
          paddingTop: 3,
          paddingBottom: 3,
          paddingHorizontal: 3,
          borderRadius: 32,
          backgroundColor: "#BEE4FF",
          borderTopWidth: 0,
          elevation: 0,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarAccessibilityLabel: "Home",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={House} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="calendar"
        options={{
          title: "Calendar",
          tabBarAccessibilityLabel: "Calendar",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={CalendarDays} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="log"
        options={{
          title: "Logs",
          tabBarAccessibilityLabel: "Logs",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={BookOpen} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarAccessibilityLabel: "Profile",
          tabBarIcon: ({ focused }) => (
            <TabSymbol icon={UserRound} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen name="todo" options={{ href: null }} />
    </Tabs>
  );
}
