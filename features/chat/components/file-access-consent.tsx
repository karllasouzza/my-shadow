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
import { FILE_TOOLS } from "@/shared/ai/tools";
import { answerConsent, pendingConsents$ } from "@/shared/ai/tools/consent";
import { openFileAccessSettings } from "@/shared/device-files";
import { useValue } from "@legendapp/state/react";
import { View } from "react-native";
import { toast } from "sonner-native";

/** Shown when a file is needed and the access is still off in Android. */
export function FileAccessConsent() {
  const request = useValue(pendingConsents$)[0];
  if (!request || !FILE_TOOLS.includes(request.toolName)) return null;

  const allow = async () => {
    let allowed = false;
    try {
      allowed = await openFileAccessSettings();
    } catch {
      toast.error("Não consegui abrir os ajustes do Android.");
    }
    answerConsent(request.id, allowed);
  };

  return (
    <AlertDialog
      key={request.id}
      open
      // "Agora não" and the Android back button.
      onOpenChange={(open) => {
        if (!open) answerConsent(request.id, false);
      }}
    >
      <AlertDialogContent>
        <View className="items-center">
          <CatFigure pose="searching" height={130} />
        </View>
        <AlertDialogHeader>
          <AlertDialogTitle>Posso procurar nos seus arquivos?</AlertDialogTitle>
          <AlertDialogDescription>
            Leio PDF, Word, Excel, PowerPoint e texto aqui mesmo. Nada sai do
            celular, e eu não mudo nem apago nada. O Android vai abrir os
            ajustes: ligue o acesso da Sombra e volte para cá.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Text>Agora não</Text>
          </AlertDialogCancel>
          {/* AlertDialogAction closes the dialog, i.e. denies, before onPress. */}
          <Button onPress={allow}>
            <Text>Abrir ajustes</Text>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
