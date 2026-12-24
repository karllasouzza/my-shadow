import {
  AppModal,
  AppModalContent,
  AppModalHandle,
} from "@/components/molecules/app-modal";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { MAX_MEMORY_LENGTH, type MemoryResult } from "@/shared/memory";
import React, { useState } from "react";
import { View } from "react-native";
import { failureMessage } from "../utils/memory-labels";

interface MemoryFormProps {
  title: string;
  initialText: string;
  onSave: (text: string) => MemoryResult;
  onClose: () => void;
}

interface MemorySheetProps extends MemoryFormProps {
  open: boolean;
}

function MemoryForm({ title, initialText, onSave, onClose }: MemoryFormProps) {
  const [text, setText] = useState(initialText);
  const [problem, setProblem] = useState<string | null>(null);

  const length = text.trim().length;
  const isTooLong = length > MAX_MEMORY_LENGTH;
  const message = isTooLong ? failureMessage("too_long") : problem;

  const save = () => {
    const result = onSave(text);
    if (result.ok) onClose();
    else setProblem(failureMessage(result.reason));
  };

  return (
    <View className="gap-3 px-6">
      <Text variant="h3">{title}</Text>
      <Text className="text-muted-foreground">
        Deixe só o que importa. Uso essa frase em outras conversas.
      </Text>
      <Textarea
        value={text}
        onChangeText={(value) => {
          setText(value);
          setProblem(null);
        }}
        accessibilityLabel="O que devo lembrar"
        className="max-h-48 min-h-20 rounded-2xl bg-card p-4 font-sans text-base"
      />
      <View className="flex-row gap-3">
        <Text
          className="flex-1 text-sm text-destructive"
          accessibilityLiveRegion="polite"
        >
          {message}
        </Text>
        <Text
          className={cn(
            "text-sm text-muted-foreground",
            isTooLong && "text-destructive",
          )}
        >
          {length} de {MAX_MEMORY_LENGTH} letras
        </Text>
      </View>
      <Button onPress={save} disabled={length === 0 || isTooLong}>
        <Text>Guardar</Text>
      </Button>
      <Button variant="ghost" onPress={onClose}>
        <Text>Agora não</Text>
      </Button>
    </View>
  );
}

/** Where a memory's text is adjusted before it is saved. */
export function MemorySheet({ open, ...form }: MemorySheetProps) {
  return (
    <AppModal
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen) form.onClose();
      }}
    >
      <AppModalContent>
        <AppModalHandle />
        <MemoryForm {...form} />
      </AppModalContent>
    </AppModal>
  );
}
