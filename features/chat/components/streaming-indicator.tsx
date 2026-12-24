import { CatFigure } from "@/components/cat/cat-figure";
import { View } from "react-native";

export function StreamingIndicator() {
  return (
    <View className="py-1">
      <CatFigure pose="thinking" height={96} label="Pensando" />
    </View>
  );
}
