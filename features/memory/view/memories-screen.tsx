import { CatFigure } from "@/components/cat/cat-figure";
import { TopBar } from "@/components/top-bar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import {
  forgetEverything,
  getMemoryStatus,
  listMemories,
  setMemoryEnabled,
  type Memory,
} from "@/shared/memory";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { ChevronRight, Search } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ForgetDialog } from "../components/forget-dialog";
import { ToggleRow } from "../components/toggle-row";
import { openMemory } from "../navigation";
import { filterMemories, relativeDay } from "../utils/memory-labels";

function MemoryRow({ memory }: { memory: Memory }) {
  return (
    <Pressable
      onPress={() => openMemory(memory.id)}
      accessibilityRole="button"
      className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
    >
      <View className="flex-1 gap-1">
        <Text className="font-semibold">{memory.text}</Text>
        <Text className="text-sm text-muted-foreground">
          Você me contou {relativeDay(memory.saidAt)}
          {memory.pinned && ". Vai em toda conversa"}
        </Text>
      </View>
      <Icon as={ChevronRight} className="size-5 text-muted-foreground" />
    </Pressable>
  );
}

function Notice({ title, message }: { title: string; message: string }) {
  return (
    <View className="items-center px-3 py-12">
      <CatFigure pose="sleeping" height={120} />
      <Text variant="h3" className="mb-2 mt-6 text-center">
        {title}
      </Text>
      <Text className="text-center text-muted-foreground">{message}</Text>
    </View>
  );
}

export function MemoriesScreen() {
  const insets = useSafeAreaInsets();
  const status = useValue(getMemoryStatus);
  const memories = useValue(listMemories);
  const [query, setQuery] = useState("");
  const [isForgetting, setIsForgetting] = useState(false);

  const count = memories.length;
  const countLabel = count === 1 ? "1 lembrança" : `${count} lembranças`;

  if (status === "unavailable") {
    return (
      <View className="flex-1 bg-background">
        <TopBar title="Lembranças" showBack onBack={() => router.back()} />
        <Notice
          title="Não consegui abrir as lembranças"
          message="Elas ficam em um arquivo criptografado, e ele não abriu. Não vou usar nem guardar nada agora. Feche e abra o app para tentar de novo."
        />
      </View>
    );
  }

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Lembranças" showBack onBack={() => router.back()} />
      <FlatList
        data={filterMemories(memories, query)}
        keyExtractor={(memory) => memory.id}
        renderItem={({ item }) => <MemoryRow memory={item} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 32,
        }}
        ListHeaderComponent={
          <View className="gap-4 pb-2">
            <ToggleRow
              title="Usar nas conversas"
              description="Desligar não apaga nada"
              checked={status === "on"}
              onChange={setMemoryEnabled}
            />
            {count > 0 && (
              <View className="h-12 flex-row items-center gap-2 rounded-2xl border border-border bg-card px-4">
                <Icon as={Search} className="size-5 text-muted-foreground" />
                <Input
                  value={query}
                  onChangeText={setQuery}
                  placeholder={`Buscar em ${countLabel}`}
                  accessibilityLabel="Buscar nas lembranças"
                  className="h-full flex-1 border-0 bg-transparent px-0 shadow-none dark:bg-transparent sm:h-full"
                />
              </View>
            )}
          </View>
        }
        ListEmptyComponent={
          count > 0 ? (
            <Text className="py-8 text-center text-muted-foreground">
              Não achei nenhuma lembrança com essas palavras.
            </Text>
          ) : (
            <Notice
              title="Ainda não guardei nada"
              message={
                status === "on"
                  ? "Na conversa, toque em Lembrar disto embaixo de uma mensagem sua."
                  : "Ligue o uso nas conversas para guardar algo."
              }
            />
          )
        }
        ListFooterComponent={
          count > 0 && !query ? (
            <View className="gap-4 pt-6">
              <Button
                variant="outline"
                className="border-destructive"
                onPress={() => setIsForgetting(true)}
              >
                <Text className="text-destructive">Esquecer tudo</Text>
              </Button>
              <Text className="text-center text-sm text-muted-foreground">
                São frases suas, criptografadas neste celular.
              </Text>
            </View>
          ) : null
        }
      />
      <ForgetDialog
        open={isForgetting}
        title={`Esquecer ${countLabel}?`}
        description="As sugestões do Espelho também somem. As mensagens continuam nas conversas. Não dá para desfazer."
        confirmLabel="Esquecer tudo"
        onConfirm={forgetEverything}
        onClose={() => setIsForgetting(false)}
      />
    </View>
  );
}
