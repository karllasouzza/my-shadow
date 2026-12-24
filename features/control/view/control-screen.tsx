import { TopBar } from "@/components/top-bar";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { openConversations } from "@/features/chat/navigation";
import { documentSummary } from "@/features/documents/utils/document-labels";
import { memorySummary } from "@/features/memory/utils/memory-labels";
import { useHistory } from "@/features/history/view-model/use-history";
import { addWidget, canAddWidgets } from "@/features/widgets/widget-task";
import { QUESTION_WIDGET, VOICE_WIDGET } from "@/features/widgets/widgets";
import {
  deviceFiles,
  hasFileAccess,
  openFileAccessSettings,
} from "@/shared/device-files";
import { listDocuments } from "@/shared/documents";
import { getMemoryStatus, listMemories } from "@/shared/memory";
import { observer } from "@legendapp/state/react";
import { router, useFocusEffect } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { toast } from "sonner-native";

interface RowProps {
  title: string;
  description: string;
  onPress?: () => void;
}

function Row({ title, description, onPress }: RowProps) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
    >
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </View>
      {onPress && (
        <Icon as={ChevronRight} className="size-5 text-muted-foreground" />
      )}
    </Pressable>
  );
}

function conversationCount(count: number): string {
  if (count === 0) return "Nenhuma guardada";
  if (count === 1) return "1 guardada neste celular";
  return `${count} guardadas neste celular`;
}

async function pinWidget(name: string) {
  const accepted = await addWidget(name).catch(() => false);
  if (!accepted) {
    toast.info("Segure um espaço vazio da tela inicial e procure por Sombra.");
  }
}

export const ControlScreen = observer(function ControlScreen() {
  const { conversations } = useHistory();
  const [canReadFiles, setCanReadFiles] = useState(hasFileAccess);

  // It can also be changed in the Android settings, outside the app.
  useFocusEffect(useCallback(() => setCanReadFiles(hasFileAccess()), []));

  const changeFileAccess = async () => {
    try {
      setCanReadFiles(await openFileAccessSettings());
    } catch {
      toast.error("Não consegui abrir os ajustes do Android.");
    }
  };

  return (
    <View className="flex-1 bg-background">
      <TopBar
        title="O que a Sombra sabe"
        showBack
        onBack={() => router.back()}
      />
      <ScrollView contentContainerClassName="px-5 pb-8">
        <Row
          title="Conversas"
          description={conversationCount(conversations.length)}
          onPress={openConversations}
        />
        <Row
          title="Lembranças"
          description={memorySummary(listMemories().length, getMemoryStatus())}
          onPress={() => router.push("/lembrancas")}
        />
        <Row
          title="Documentos"
          description={documentSummary(listDocuments().length)}
          onPress={() => router.push("/documentos")}
        />
        <Row
          title="Modelos de IA"
          description="Rodam dentro do celular"
          onPress={() => router.push("/models")}
        />
        <Row
          title="Voz da Sombra"
          description="Escolher a voz das conversas faladas"
          onPress={() => router.push("/voz")}
        />
        <Row
          title="Pesquisa na web"
          description="Mostro o texto e pergunto antes de cada busca"
        />
        {deviceFiles && (
          <Row
            title="Arquivos do celular"
            description={
              canReadFiles
                ? "Procuro e leio quando você pede. Nada sai do celular"
                : "Ainda não leio. Toque para permitir"
            }
            onPress={changeFileAccess}
          />
        )}
        <Row title="Avisos do celular" description="Ainda não leio" />
        <Row title="Uso dos apps" description="Ainda não vejo" />
        {canAddWidgets && (
          <>
            <Text variant="h4" className="mt-8">
              Na tela inicial do celular
            </Text>
            <Row
              title="Falar com a Sombra"
              description="Adicionar o atalho para conversar por voz"
              onPress={() => pinWidget(VOICE_WIDGET)}
            />
            <Row
              title="Pergunta do dia"
              description="Adicionar uma pergunta nova a cada dia"
              onPress={() => pinWidget(QUESTION_WIDGET)}
            />
          </>
        )}
        <Text variant="h4" className="mt-8">
          Sobre o app
        </Text>
        <Row
          title="Licenças"
          description="Fontes e bibliotecas que o app usa"
          onPress={() => router.push("/licencas")}
        />
      </ScrollView>
    </View>
  );
});
