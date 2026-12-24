import {
  LicenseModal,
  type License,
} from "@/components/molecules/license-modal";
import { TopBar } from "@/components/top-bar";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import data from "@/features/licenses/model/licenses.json";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { useState } from "react";
import { Pressable, SectionList, View } from "react-native";

interface Item {
  name: string;
  license: string;
  author?: string;
  /** Position in the list of texts, which many items share. */
  text: number;
}

const SECTIONS: { title: string; data: Item[] }[] = [
  { title: "Fontes", data: data.fonts },
  { title: "Bibliotecas", data: data.libraries },
];

export function LicensesScreen() {
  const [opened, setOpened] = useState<License | null>(null);

  return (
    <View className="flex-1 bg-background">
      <TopBar title="Licenças" showBack onBack={() => router.back()} />
      <SectionList
        sections={SECTIONS}
        keyExtractor={(item) => item.name}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 32 }}
        ListHeaderComponent={
          <Text className="leading-6 text-muted-foreground">
            O app usa o trabalho destas pessoas. Toque em um nome para ler a
            licença. Os modelos de voz têm licenças próprias, na tela Voz da
            Sombra.
          </Text>
        }
        renderSectionHeader={({ section }) => (
          <Text variant="h4" className="mb-1 mt-8">
            {section.title}
          </Text>
        )}
        renderItem={({ item }) => (
          <Pressable
            onPress={() =>
              setOpened({ title: item.name, text: data.texts[item.text] })
            }
            accessibilityRole="button"
            className="min-h-16 flex-row items-center gap-3 border-b border-border py-3 active:opacity-70"
          >
            <View className="flex-1 gap-0.5">
              <Text className="font-semibold">{item.name}</Text>
              <Text className="text-sm text-muted-foreground">
                {[item.license, item.author].filter(Boolean).join(", ")}
              </Text>
            </View>
            <Icon as={ChevronRight} className="size-5 text-muted-foreground" />
          </Pressable>
        )}
      />
      <LicenseModal license={opened} onClose={() => setOpened(null)} />
    </View>
  );
}
