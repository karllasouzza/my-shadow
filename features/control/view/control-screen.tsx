import { AbilitySwitch } from "@/components/ability-switch";
import { TopBar } from "@/components/top-bar";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { openConversations } from "@/features/chat/navigation";
import { documentSummary } from "@/features/documents/utils/document-labels";
import { memorySummary } from "@/features/memory/utils/memory-labels";
import { useHistory } from "@/features/history/view-model/use-history";
import { addWidget, canAddWidgets } from "@/features/widgets/widget-task";
import { QUESTION_WIDGET, VOICE_WIDGET } from "@/features/widgets/widgets";
import { profileSummary } from "@/features/welcome/model/labels";
import { listDocuments } from "@/shared/documents";
import { getMemoryStatus, listMemories } from "@/shared/memory";
import { getCat, getProfile } from "@/shared/profile";
import { observer } from "@legendapp/state/react";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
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
  const cat = getCat();

  return (
    <View className="flex-1 bg-background">
      <TopBar
        title={`O que ${cat.the} sabe`}
        showBack
        onBack={() => router.back()}
      />
      <ScrollView contentContainerClassName="px-5 pb-8">
        <Row
          title="Sobre você"
          description={profileSummary(getProfile())}
          onPress={() => router.push("/sobre-voce")}
        />
        <Row
          title={`Sobre ${cat.the}`}
          description="Nome, gato ou gata, e voz"
          onPress={() => router.push("/sobre-gato")}
        />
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
          title={`Voz ${cat.of}`}
          description="Escolher a voz das conversas faladas"
          onPress={() => router.push("/voz")}
        />
        <View className="gap-2 border-b border-border py-2">
          <AbilitySwitch ability="web" />
          <AbilitySwitch ability="files" />
        </View>
        <Row title="Avisos do celular" description="Ainda não leio" />
        <Row title="Uso dos apps" description="Ainda não vejo" />
        {canAddWidgets && (
          <>
            <Text variant="h4" className="mt-8">
              Na tela inicial do celular
            </Text>
            <Row
              title={`Falar com ${cat.the}`}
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
