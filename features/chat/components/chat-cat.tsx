import { CatPortrait, type CatMood } from "@/components/cat/cat-portrait";
import { Text } from "@/components/ui/text";
import { View } from "react-native";

/** The 3D here shares the phone with the AI model. False keeps still images. */
const HAS_LIVE_CAT = true;

const CAT_HEIGHT = 88;

/** Free space the end of the message list needs to stay clear of the cat. */
export const CHAT_CAT_CLEARANCE = CAT_HEIGHT + 16;

const ACTIVITIES = {
  resting: { mood: "calm", label: null },
  /** The person is typing. */
  reading: { mood: "listening", label: null },
  listening: { mood: "listening", label: "Ouvindo você" },
  thinking: { mood: "playing", label: "Pensando" },
  searching: { mood: "searching", label: "Procurando" },
  speaking: { mood: "speaking", label: "Falando" },
  writing: { mood: "speaking", label: "Respondendo" },
} satisfies Record<string, { mood: CatMood; label: string | null }>;

export type ChatActivity = keyof typeof ACTIVITIES;

/**
 * The cat sitting on its parent's top edge, doing what is happening in the
 * chat. It floats over the messages, and touches go through to them.
 */
export function ChatCat({ activity }: { activity: ChatActivity }) {
  const { mood, label } = ACTIVITIES[activity];

  return (
    <View
      className="absolute bottom-full left-0 right-0 flex-row items-end pl-2"
      pointerEvents="none"
    >
      <View style={{ width: 150 }}>
        <CatPortrait mood={mood} height={CAT_HEIGHT} animated={HAS_LIVE_CAT} />
      </View>
      <View className="mb-3" accessibilityLiveRegion="polite">
        {label && (
          // Drawn anew for each label: on Android, one kept its square corners
          // when the text changed.
          <View
            key={label}
            className="rounded-2xl border border-border bg-card px-3 py-1"
          >
            <Text className="text-sm text-muted-foreground">{label}</Text>
          </View>
        )}
      </View>
    </View>
  );
}
