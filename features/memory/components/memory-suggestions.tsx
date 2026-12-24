import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import {
  acceptSuggestion,
  refuseSuggestion,
  type MemorySuggestion,
} from "@/shared/memory";
import { useState } from "react";
import { View } from "react-native";
import { toast } from "sonner-native";
import {
  failureMessage,
  relativeDay,
  savedMessage,
} from "../utils/memory-labels";
import { MemorySheet } from "./memory-sheet";

function SuggestionCard({ suggestion }: { suggestion: MemorySuggestion }) {
  const [isEditing, setIsEditing] = useState(false);

  const accept = (text?: string) => {
    const result = acceptSuggestion(suggestion.id, text);
    if (result.ok) toast.success(savedMessage(result));
    return result;
  };

  const acceptAsIs = () => {
    const result = accept();
    if (!result.ok) toast.error(failureMessage(result.reason));
  };

  return (
    <View className="gap-1 rounded-3xl border border-border bg-card px-5 pb-3 pt-4">
      <Text variant="h4">“{suggestion.quote}”</Text>
      <Text className="text-sm text-muted-foreground">
        Você escreveu {relativeDay(suggestion.saidAt)}
      </Text>
      <View className="mt-2 flex-row flex-wrap items-center gap-1">
        <Button size="sm" className="h-11 px-4" onPress={acceptAsIs}>
          <Text>Guardar</Text>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-11"
          onPress={() => setIsEditing(true)}
        >
          <Text>Ajustar</Text>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="h-11"
          onPress={() => refuseSuggestion(suggestion.id)}
        >
          <Text>Não guardar</Text>
        </Button>
      </View>
      <MemorySheet
        open={isEditing}
        title="Ajustar e guardar"
        initialText={suggestion.quote}
        onSave={accept}
        onClose={() => setIsEditing(false)}
      />
    </View>
  );
}

export function MemorySuggestions({
  suggestions,
}: {
  suggestions: readonly MemorySuggestion[];
}) {
  return (
    <View className="gap-3">
      <Text variant="h3">Posso guardar?</Text>
      {suggestions.map((suggestion) => (
        <SuggestionCard key={suggestion.id} suggestion={suggestion} />
      ))}
    </View>
  );
}
