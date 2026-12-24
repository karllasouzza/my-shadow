import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { answerConsent, pendingConsents$ } from "@/shared/ai/tools/consent";
import { useValue } from "@legendapp/state/react";
import { View } from "react-native";

/** Shows the exact text a web search would send and asks before sending it. */
export function WebSearchConsent() {
  const request = useValue(pendingConsents$)[0];
  if (!request) return null;

  return (
    <AlertDialog
      key={request.id}
      open
      // "Não pesquisar" and the Android back button.
      onOpenChange={(open) => {
        if (!open) answerConsent(request.id, false);
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Pesquisar na web?</AlertDialogTitle>
          <AlertDialogDescription>
            A IA quer enviar este texto ao DuckDuckGo. O restante da conversa
            continua no aparelho.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <View className="bg-muted p-3 rounded-md">
          <Text>{String(request.params["query"] ?? "")}</Text>
        </View>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Text>Não pesquisar</Text>
          </AlertDialogCancel>
          {/* AlertDialogAction closes the dialog, i.e. denies, before onPress. */}
          <Button onPress={() => answerConsent(request.id, true)}>
            <Text>Pesquisar</Text>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
