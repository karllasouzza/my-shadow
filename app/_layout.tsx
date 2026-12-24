import UserPreferencesProvider from "@/context/user-preferences/provider";
import "@/lib/reanimated-config";
import { PortalHost } from "@rn-primitives/portal";
import { Stack } from "expo-router";
import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Toaster } from "sonner-native";
import "../global.css";

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <UserPreferencesProvider>
            <Stack
              screenOptions={{
                headerShown: false,
              }}
              initialRouteName="(tabs)"
            >
              <Stack.Screen
                name="history"
                options={{
                  animation: "slide_from_left",
                }}
              />
              <Stack.Screen
                name="(tabs)"
                options={{
                  animation: "fade",
                }}
              />
              <Stack.Screen
                name="models"
                options={{
                  animation: "slide_from_right",
                }}
              />
              <Stack.Screen
                name="controle"
                options={{
                  animation: "slide_from_right",
                }}
              />
            </Stack>
            <PortalHost />
            <Toaster />
          </UserPreferencesProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
