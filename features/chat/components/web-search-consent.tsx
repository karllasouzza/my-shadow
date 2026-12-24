import { CatFigure } from "@/components/cat/cat-figure";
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
  if (request?.toolName !== "web_search") return null;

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
        <View className="items-center">
          <CatFigure pose="searching" height={130} />
        </View>
        <AlertDialogHeader>
          <AlertDialogTitle>Isso eu só acho na web</AlertDialogTitle>
          <AlertDialogDescription>
            Para procurar, este texto sai do celular e vai para o DuckDuckGo. O
            resto da conversa fica aqui.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <View className="bg-muted p-3 rounded-2xl">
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
