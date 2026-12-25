import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Text } from "@/components/ui/text";
import { useValue } from "@legendapp/state/react";
import { View } from "react-native";
import {
  firstDownload$,
  getFirstModel,
  startFirstDownload,
} from "../service/first-download";

const toMegabytes = (bytes: number) => Math.round(bytes / 1_000_000);
export const firstModelSize = () =>
  `${toMegabytes(getFirstModel().fileSizeBytes)} MB`;

/** How the first model is arriving. Nothing before the download starts. */
export function DownloadStatus() {
  const { status, progress } = useValue(firstDownload$);
  const { displayName, fileSizeBytes } = getFirstModel();
  if (status === "idle") return null;

  if (status === "failed") {
    return (
      <View className="gap-3">
        <Text>
          Não consegui baixar o {displayName}. Veja se há internet e espaço no
          celular.
        </Text>
        <Button variant="outline" onPress={startFirstDownload}>
          <Text>Tentar de novo</Text>
        </Button>
      </View>
    );
  }

  if (status === "done") {
    return <Text>O {displayName} já está no seu celular.</Text>;
  }

  const received = toMegabytes((fileSizeBytes * progress) / 100);
  return (
    // Android keeps the first value it read from the bar, so the label says it
    <View
      className="gap-2"
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Baixando o ${displayName}: ${received} de ${firstModelSize()}`}
    >
      <Progress
        value={progress}
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
      />
      <Text className="text-sm text-muted-foreground">
        {displayName}: {received} de {firstModelSize()}
      </Text>
    </View>
  );
}
