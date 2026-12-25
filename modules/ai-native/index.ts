import { requireOptionalNativeModule } from "expo";

/** A sound began to be heard. */
interface SoundStart {
  sound: number;
  /** How long the words last, without the pause after them. */
  spokenMs: number;
}

interface AiNativeModule {
  addListener(
    event: "onSoundStart",
    listener: (started: SoundStart) => void,
  ): { remove(): void };
  getAvailableMemory(): number | null;
  getCpuMaxFrequencies(): number[];
  encryptFile(source: string, target: string, header: string): Promise<void>;
  decryptFile(source: string, target: string): Promise<string>;
  readFileHeader(source: string): Promise<string>;
  sha256OfFile(source: string): Promise<string>;
  loadListening(directory: string, threads: number): Promise<void>;
  loadSpeaking(directory: string, threads: number): Promise<void>;
  /** Takes 16-bit mono audio at 16 kHz. */
  transcribe(pcm: Uint8Array): Promise<string>;
  /** Resolves with null when speech was stopped meanwhile. */
  synthesize(
    text: string,
    speaker: number,
    /** The sound can be played many times, also after `stopSpeaking`. */
    keep: boolean,
  ): Promise<number | null>;
  /** Frees a sound that will not be played. */
  dropSound(sound: number): void;
  /** Resolves when the sound ends or is stopped. */
  play(sound: number, isFirst: boolean): Promise<Playback>;
  stopSpeaking(): void;
  /** Silences the voice, which goes on from the same point after `resume`. */
  holdSpeaking(): void;
  resumeSpeaking(): void;
  /** Whether a call-like recording leaves out what the phone itself plays. */
  cancelsEcho(): boolean;
  /** Gives the audio back to the other apps. Call it after `stopSpeaking`. */
  endSpeaking(): Promise<void>;
  /** Waits for the work in progress before freeing the models. */
  releaseSpeech(): Promise<void>;
}

export interface Playback {
  /** Time until the sound began, or null if it never did. */
  startMs: number | null;
  /** Another app took the audio. */
  lostAudio: boolean;
}

/** Null on iOS, on the web and in tests, where the module does not exist. */
const native = requireOptionalNativeModule<AiNativeModule>("AiNative");

/** Memory available to the app in bytes, or null when it cannot be read. */
export function getAvailableMemory(): number | null {
  return native?.getAvailableMemory() ?? null;
}

/** Maximum frequency of each CPU core in kHz; empty when it cannot be read. */
export function getCpuMaxFrequencies(): number[] {
  return native?.getCpuMaxFrequencies() ?? [];
}

/**
 * Encrypts whole files with a key kept in the Android Keystore. Paths have no
 * `file://`. Null where the module does not exist, such as iOS.
 */
export const fileVault: Pick<
  AiNativeModule,
  "encryptFile" | "decryptFile" | "readFileHeader"
> | null = native;

/** SHA-256 in lowercase hexadecimal. The path has no `file://`. */
export async function sha256OfFile(path: string): Promise<string> {
  if (!native) throw new Error("The native module is not available");
  return native.sha256OfFile(path);
}

/** Listens and speaks on the phone. Null where the module does not exist. */
export const nativeSpeech: Pick<
  AiNativeModule,
  | "loadListening"
  | "loadSpeaking"
  | "transcribe"
  | "synthesize"
  | "dropSound"
  | "play"
  | "addListener"
  | "stopSpeaking"
  | "holdSpeaking"
  | "resumeSpeaking"
  | "cancelsEcho"
  | "endSpeaking"
  | "releaseSpeech"
> | null = native;
