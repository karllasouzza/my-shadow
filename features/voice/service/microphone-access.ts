import { AudioModule } from "expo-audio";
import { Platform } from "react-native";

export type MicrophoneBlocker = "microphone-denied" | "microphone-blocked";

/** Blocked means that only the settings of the phone can allow it now. */
export async function askForMicrophone(): Promise<MicrophoneBlocker | null> {
  const current = await AudioModule.getRecordingPermissionsAsync();
  if (current.granted) return null;
  if (!current.canAskAgain) return "microphone-blocked";
  const answer = await AudioModule.requestRecordingPermissionsAsync();
  if (answer.granted) return null;
  return answer.canAskAgain ? "microphone-denied" : "microphone-blocked";
}

/** On iPhone, an open microphone sends the sound to the quiet ear speaker. */
export async function setRecordingMode(
  allowsRecording: boolean,
): Promise<void> {
  if (Platform.OS !== "ios") return;
  await AudioModule.setAudioModeAsync({
    allowsRecording,
    playsInSilentMode: true,
  });
}
