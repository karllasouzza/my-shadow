import { Switch } from "@/components/ui/switch";
import { Text } from "@/components/ui/text";
import {
  hasAbility,
  isAbilityOn,
  setAbility,
  type Ability,
} from "@/shared/abilities";
import { useValue } from "@legendapp/state/react";
import { useState } from "react";
import { View } from "react-native";
import { toast } from "sonner-native";

const LABELS: Record<Ability, { title: string; description: string }> = {
  web: {
    title: "Pesquisar na internet",
    description:
      "Só quando você pede ou pergunta algo do dia, como notícias. Esse pedido vai para o DuckDuckGo, e eu abro os primeiros sites que ele achar. O resto da conversa fica aqui.",
  },
  files: {
    title: "Procurar nos arquivos do celular",
    description:
      "Leio PDF, Word, Excel, PowerPoint e texto, sem mudar nem enviar nada. Ao ligar, o Android pode pedir o acesso.",
  },
  thinking: {
    title: "Pensar antes de responder",
    description: "A resposta demora mais.",
  },
};

/** Turns one ability of the cat on or off, in any screen. */
export function AbilitySwitch({ ability }: { ability: Ability }) {
  const [isChanging, setIsChanging] = useState(false);
  const isOn = useValue(() => isAbilityOn(ability));
  if (!hasAbility(ability)) return null;

  const { title, description } = LABELS[ability];
  const change = async (checked: boolean) => {
    setIsChanging(true);
    try {
      const isOn = await setAbility(ability, checked);
      if (checked && !isOn) {
        toast.info(
          "Continua desligado: o acesso aos arquivos não foi ligado nos ajustes do Android.",
        );
      }
    } catch {
      toast.error("Não consegui abrir os ajustes do Android.");
    }
    setIsChanging(false);
  };

  return (
    <View className="min-h-16 flex-row items-center gap-4 py-2">
      <View className="flex-1 gap-0.5">
        <Text className="font-semibold">{title}</Text>
        <Text className="text-sm text-muted-foreground">{description}</Text>
      </View>
      <Switch
        checked={isOn}
        onCheckedChange={change}
        disabled={isChanging}
        accessibilityLabel={title}
      />
    </View>
  );
}
