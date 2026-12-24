import type { VoiceId } from "@/features/voice/model/sample-player";
import { speakerOf } from "@/features/voice/service/voice-choice";
import { getCat } from "@/shared/profile";
import { loadSpeaking, play, synthesize } from "@/shared/ai/speech";

/** Resolves when it ends or is stopped. Rejects when there was no sound. */
export async function playSample(voice: VoiceId): Promise<void> {
  const loaded = await loadSpeaking();
  if (!loaded.success) throw new Error(loaded.error.message);
  const sound = await synthesize(
    `Oi, eu sou ${getCat().the}. Que bom falar com você.`,
    speakerOf(voice),
  );
  if (sound === null) return;
  await play(sound);
}
