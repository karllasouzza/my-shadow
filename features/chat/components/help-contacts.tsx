import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { HELP, type Risk } from "@/shared/safety";
import { Phone } from "lucide-react-native";
import { Linking, Pressable, View } from "react-native";
import { toast } from "sonner-native";

/** Opens the phone with the number typed. The person still has to call. */
const dial = (phone: string) =>
  Linking.openURL(`tel:${phone}`).catch(() =>
    toast.error(`Não consegui abrir o telefone. O número é ${phone}.`),
  );

export function HelpContacts({ risk }: { risk: Risk }) {
  return (
    <View className="gap-2">
      {HELP[risk].contacts.map(({ name, phone, description }) => (
        <Pressable
          key={phone}
          onPress={() => dial(phone)}
          accessibilityRole="button"
          accessibilityLabel={`Ligar para ${name}, ${phone}. ${description}`}
          className="min-h-14 flex-row items-center gap-3 rounded-3xl bg-muted px-4 py-2.5 active:opacity-70"
        >
          <Icon as={Phone} className="size-5 text-foreground" />
          <View className="flex-1">
            <Text className="font-semibold">
              {name.includes(phone) ? name : `${name}, ${phone}`}
            </Text>
            <Text className="text-sm text-muted-foreground">{description}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  );
}
