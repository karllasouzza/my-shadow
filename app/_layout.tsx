import UserPreferencesProvider from "@/context/user-preferences/provider";
import chatState$, { areChatsPersisted } from "@/database/chat";
import "@/lib/reanimated-config";
import { clearTemporary } from "@/shared/ai/context-cache";
import { getTextEngine } from "@/shared/ai/text-generation";
import { onMemoryForgotten } from "@/shared/memory";
import { onProfileChanged } from "@/shared/profile";
import { updateAppIconOnLeaving } from "@/features/welcome/service/app-icon";
import { VoiceCallHost } from "@/features/voice/view/voice-call-host";
import { refreshWidgets } from "@/features/widgets/widget-task";
import { PortalHost } from "@rn-primitives/portal";
import { Stack } from "expo-router";
import React, { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { toast, Toaster } from "sonner-native";
import "../global.css";

// An unexpected shutdown may have left a readable copy of a conversation
clearTemporary();

// What the model already read may contain a text the person asked to forget
onMemoryForgotten((conversationIds) => {
  for (const id of conversationIds) void getTextEngine().forgetConversation(id);
});

// The old name and answers start every conversation the model already read
onProfileChanged(() => {
  for (const id of Object.keys(chatState$.conversations.peek() ?? {})) {
    void getTextEngine().forgetConversation(id);
  }
});

export default function RootLayout() {
  useEffect(updateAppIconOnLeaving, []);
  useEffect(() => {
    refreshWidgets().catch(() => {});
    if (areChatsPersisted) return;
    toast.error("Não foi possível abrir suas conversas com segurança.", {
      description:
        "O que você escrever agora não será salvo. Feche e abra o app para tentar de novo.",
      duration: Infinity,
    });
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
        <SafeAreaProvider>
          <UserPreferencesProvider>
            <VoiceCallHost>
              <Stack
                screenOptions={{
                  headerShown: false,
                }}
                initialRouteName="(tabs)"
              >
                <Stack.Screen
                  name="(tabs)"
                  options={{
                    animation: "fade",
                  }}
                />
                <Stack.Screen
                  name="inicio"
                  options={{
                    animation: "fade",
                  }}
                />
                <Stack.Screen
                  name="sobre-gato"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="sobre-voce/index"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="sobre-voce/[id]"
                  options={{
                    animation: "slide_from_right",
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
                <Stack.Screen
                  name="lembrancas/index"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="lembrancas/[id]"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="documentos/index"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="documentos/[id]"
                  options={{
                    animation: "slide_from_right",
                  }}
                />
                <Stack.Screen
                  name="falar"
                  options={{
                    // The rest of the movement is in the screen itself
                    animation: "fade",
                  }}
                />
              </Stack>
            </VoiceCallHost>
            <PortalHost />
            <Toaster />
          </UserPreferencesProvider>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
