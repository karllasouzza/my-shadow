import { CatFigure } from "@/components/cat/cat-figure";
import { TopBar } from "@/components/top-bar";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { relativeDay } from "@/features/memory/utils/memory-labels";
import {
  areDocumentsAvailable,
  listDocuments,
  type SombraDocument,
} from "@/shared/documents";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { ChevronRight, Search } from "lucide-react-native";
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { openDocument } from "../navigation";
import { filterDocuments } from "../utils/document-labels";

function DocumentRow({ document }: { document: SombraDocument }) {
  return (
    <Pressable
      onPress={() => openDocument(document.id)}
      accessibilityRole="button"
      className="min-h-16 flex-row items-center gap-3 border-b border-border py-4 active:opacity-70"
    >
      <View className="flex-1 gap-1">
        <Text className="font-semibold">{document.title}</Text>
        <Text className="text-sm text-muted-foreground" numberOfLines={1}>
          Mudou {relativeDay(document.updatedAt)}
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

export function DocumentsScreen() {
  const insets = useSafeAreaInsets();
  const documents = useValue(listDocuments);
  const [query, setQuery] = useState("");

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Documentos" showBack onBack={() => router.back()} />
      <FlatList
        data={filterDocuments(documents, query)}
        keyExtractor={(document) => document.id}
        renderItem={({ item }) => <DocumentRow document={item} />}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 32,
        }}
        ListHeaderComponent={
          documents.length > 0 ? (
            <View className="mb-2 h-12 flex-row items-center gap-2 rounded-2xl border border-border bg-card px-4">
              <Icon as={Search} className="size-5 text-muted-foreground" />
              <Input
                value={query}
                onChangeText={setQuery}
                placeholder="Buscar nos documentos"
                accessibilityLabel="Buscar nos documentos"
                className="h-full flex-1 border-0 bg-transparent px-0 shadow-none dark:bg-transparent sm:h-full"
              />
            </View>
          ) : null
        }
        ListEmptyComponent={
          !areDocumentsAvailable ? (
            <Notice
              title="Não consegui abrir os documentos"
              message="Eles ficam em arquivos criptografados, que não abriram. Feche e abra o app para tentar de novo."
            />
          ) : documents.length > 0 ? (
            <Text className="py-8 text-center text-muted-foreground">
              Não achei nenhum documento com essas palavras.
            </Text>
          ) : (
            <Notice
              title="Ainda não escrevi nada"
              message="Peça na conversa para eu guardar uma história, um resumo ou uma lista. Você também pode guardar uma resposta minha."
            />
          )
        }
        ListFooterComponent={
          documents.length > 0 ? (
            <Text className="pt-6 text-center text-sm text-muted-foreground">
              Ficam criptografados neste celular.
            </Text>
          ) : null
        }
      />
    </View>
  );
}
