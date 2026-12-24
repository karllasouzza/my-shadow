import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { openConversation } from "@/features/chat/navigation";
import {
  correctMemory,
  forgetMemory,
  listMemories,
  setPinned,
} from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { toast } from "sonner-native";
import { ForgetDialog } from "../components/forget-dialog";
import { MemorySheet } from "../components/memory-sheet";
import { ToggleRow } from "../components/toggle-row";
import { failureMessage, relativeDay } from "../utils/memory-labels";

export function MemoryScreen({ id }: { id: string }) {
  const memories = useValue(listMemories);
  const memory = memories.find((item) => item.id === id);
  const [isEditing, setIsEditing] = useState(false);
  const [isForgetting, setIsForgetting] = useState(false);

  if (!memory) {
    return (
      <View className="flex-1 bg-background">
        <TopBar title="Lembrança" showBack onBack={() => router.back()} />
        <Text className="px-5 py-8 text-center text-muted-foreground">
          Essa lembrança foi apagada.
        </Text>
      </View>
    );
  }

  const togglePinned = (pinned: boolean) => {
    const result = setPinned(id, pinned);
    if (!result.ok) toast.error(failureMessage(result.reason));
  };

  const forget = () => {
    forgetMemory(id);
    router.back();
  };

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Lembrança" showBack onBack={() => router.back()} />
      <ScrollView contentContainerClassName="gap-6 px-5 pb-10 pt-2">
        <View className="rounded-3xl bg-wall p-6">
          <Text variant="h3" className="text-wall-foreground">
            {memory.text}
          </Text>
        </View>

        <View className="items-start gap-2">
          <Text variant="h4">O que você escreveu</Text>
          <Text className="text-muted-foreground" selectable>
            “{memory.quote}”
          </Text>
          <Button
            variant="ghost"
            className="-ml-2 px-2"
            onPress={() => openConversation(memory.conversationId)}
          >
            <Text>
              Ver a conversa {conversationDay(memory.saidAt)}
            </Text>
          </Button>
        </View>

        <ToggleRow
          title="Lembrar em toda conversa"
          description="Para o que não posso esquecer, como seu nome"
          checked={memory.pinned}
          onChange={togglePinned}
        />

        <View className="gap-3">
          <Button onPress={() => setIsEditing(true)}>
            <Text>Corrigir</Text>
          </Button>
          <Button
            variant="outline"
            className="border-destructive"
            onPress={() => setIsForgetting(true)}
          >
            <Text className="text-destructive">Apagar lembrança</Text>
          </Button>
          <Text className="text-center text-sm text-muted-foreground">
            Apagar aqui não apaga a mensagem da conversa.
          </Text>
        </View>
      </ScrollView>

      <MemorySheet
        open={isEditing}
        title="Corrigir"
        initialText={memory.text}
        onSave={(text) => correctMemory(id, text)}
        onClose={() => setIsEditing(false)}
      />
      <ForgetDialog
        open={isForgetting}
        title="Apagar esta lembrança?"
        description="Eu deixo de usar essa frase. A mensagem original continua na conversa."
        confirmLabel="Apagar"
        onConfirm={forget}
        onClose={() => setIsForgetting(false)}
      />
    </View>
  );
}

/** "de hoje", "de ontem" or "de 20 de dezembro". */
function conversationDay(iso: string): string {
  return `de ${relativeDay(iso).replace(/^em /, "")}`;
}
