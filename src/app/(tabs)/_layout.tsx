import { Feather, Ionicons, MaterialIcons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import React from "react";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        tabBarStyle: {
          position: "absolute",
          left: 16,
          right: 16,
          bottom: 18, // space from bottom
          height: 65,

          borderRadius: 22, // rounded corners
          paddingTop: 8,
          paddingBottom: 8,

          backgroundColor: "#fff",

          borderTopWidth: 0, // removes default top border

          elevation: 8, // android shadow
          shadowColor: "#000", // ios shadow
          shadowOpacity: 0.08,
          shadowRadius: 10,
          shadowOffset: {
            width: 0,
            height: 4,
          },
        },

        tabBarActiveTintColor: "#1A00CC",
        tabBarInactiveTintColor: "#999",

        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "500",
          marginBottom: 4,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Home",
          tabBarIcon: ({ color, size }) => (
            <Feather name="home" size={size} color={typeof color === "string" ? color : "#999"} />
          ),
        }}
      />

      <Tabs.Screen
        name="log"
        options={{
          title: "Log",
          tabBarIcon: ({ color, size }) => (
            <Feather name="book-open" size={size} color={typeof color === "string" ? color : "#999"} />
          ),
        }}
      />

      <Tabs.Screen
        name="todo"
        options={{
          title: "Tasks",
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons
              name="check-circle-outline"
              size={size}
              color={typeof color === "string" ? color : "#999"}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: "Profile",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="person-outline" size={size} color={typeof color === "string" ? color : "#999"} />
          ),
        }}
      />
    </Tabs>
  );
}
