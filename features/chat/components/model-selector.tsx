import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { cn } from "@/lib/utils";
import { AvailableModel } from "@/shared/ai/types/model-loader";
import React, { useMemo } from "react";
import { Pressable, View } from "react-native";

export interface ModelSelectorProps {
  models: AvailableModel[];
  selectedModelId: string | null;
  selectedWhisperModelId: string | null;
  isLoading: boolean;
  error: string | null;
  onSelectLlm: (modelId: string) => void;
  onSelectWhisper: (modelId: string) => void;
}

export function ModelSelector({
  models,
  selectedModelId,
  selectedWhisperModelId,
  isLoading,
  error,
  onSelectLlm,
  onSelectWhisper,
}: ModelSelectorProps) {
  const llmModels = useMemo(
    () => models.filter((m) => m.modelType === "gguf"),
    [models],
  );
  const whisperModels = useMemo(
    () => models.filter((m) => m.modelType === "bin"),
    [models],
  );

  if (models.length === 0) return null;

  return (
    <View className="gap-2">
      {/* LLM section */}
      {llmModels.length > 0 && (
        <>
          <Text className="font-semibold">
            {isLoading ? "Carregando o modelo…" : "Modelo de IA"}
          </Text>
          {llmModels.map((model) => {
            const isSelected = model.id === selectedModelId;
            return (
              <Pressable
                key={model.id}
                disabled={isLoading}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onSelectLlm(model.id);
                }}
                className={cn(
                  "flex-row items-center gap-3 px-4 py-3 border rounded-2xl",
                  isSelected
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card",
                )}
                accessibilityRole="button"
                accessibilityLabel={model.displayName}
              >
                <View className="flex-row flex-1 items-center gap-2">
                  <Text
                    className="font-medium text-foreground"
                    numberOfLines={1}
                  >
                    {model.displayName}
                  </Text>
                  <Text
                    className="text-muted-foreground text-xs"
                    numberOfLines={1}
                  >
                    ({model.bytes})
                  </Text>
                </View>
                {isSelected && (
                  <Icon
                    as={require("lucide-react-native").Check}
                    className="size-4 text-primary"
                  />
                )}
              </Pressable>
            );
          })}
        </>
      )}

      {/* Whisper section */}
      {whisperModels.length > 0 && (
        <>
          <Text className="mt-2 font-semibold">Modelo que escuta sua voz</Text>
          {whisperModels.map((model) => {
            const isSelected = model.id === selectedWhisperModelId;
            return (
              <Pressable
                key={model.id}
                disabled={isLoading}
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onSelectWhisper(model.id);
                }}
                className={cn(
                  "flex-row items-center gap-3 px-4 py-3 border rounded-2xl",
                  isSelected
                    ? "border-primary bg-primary/10"
                    : "border-border bg-card",
                )}
                accessibilityRole="button"
                accessibilityLabel={model.displayName}
              >
                <View className="flex-row flex-1 items-center gap-2">
                  <Icon
                    as={require("lucide-react-native").Mic}
                    className="size-4 text-muted-foreground"
                  />
                  <Text
                    className="font-medium text-foreground"
                    numberOfLines={1}
                  >
                    {model.displayName}
                  </Text>
                </View>
                {isSelected && (
                  <Icon
                    as={require("lucide-react-native").Check}
                    className="size-4 text-primary"
                  />
                )}
              </Pressable>
            );
          })}
        </>
      )}

      {!!error && (
        <Text className="px-1 pt-1 text-destructive text-sm">{error}</Text>
      )}
    </View>
  );
}
