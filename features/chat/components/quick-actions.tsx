import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { ScrollView } from "react-native-gesture-handler";

const SUGGESTIONS = [
  "Me ajude a organizar o meu dia",
  "O que eu ando adiando?",
  "Quero criar um hábito novo",
];

interface QuickActionsProps {
  onSelect: (text: string) => void;
}

function QuickActions({ onSelect }: QuickActionsProps) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerClassName="gap-2"
    >
      {SUGGESTIONS.map((suggestion) => (
        <Button
          key={suggestion}
          variant="outline"
          onPress={() => onSelect(suggestion)}
        >
          <Text>{suggestion}</Text>
        </Button>
      ))}
    </ScrollView>
  );
}

export default QuickActions;
