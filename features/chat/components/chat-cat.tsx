import { CatPortrait, type CatMood } from "@/components/cat/cat-portrait";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

/** The 3D here shares the phone with the AI model. False keeps still images. */
const HAS_LIVE_CAT = true;

const ACTIVITIES = {
  resting: { mood: "calm", label: null },
  /** The person is typing. */
  reading: { mood: "listening", label: null },
  listening: { mood: "listening", label: "Ouvindo você" },
  thinking: { mood: "playing", label: "Pensando" },
  searching: { mood: "searching", label: "Procurando" },
  writing: { mood: "speaking", label: "Respondendo" },
} satisfies Record<string, { mood: CatMood; label: string | null }>;

export type ChatActivity = keyof typeof ACTIVITIES;

/** The cat on top of the text field, doing what is happening in the chat. */
export function ChatCat({ activity }: { activity: ChatActivity }) {
  const { mood, label } = ACTIVITIES[activity];

  return (
    <View className="flex-row items-end pl-2">
      <View style={{ width: 150 }}>
        <CatPortrait mood={mood} height={88} animated={HAS_LIVE_CAT} />
      </View>
      <Text
        className="mb-3 text-sm text-muted-foreground"
        accessibilityLiveRegion="polite"
      >
        {label}
      </Text>
    </View>
  );
}
