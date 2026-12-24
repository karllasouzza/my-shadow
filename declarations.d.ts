declare module "*.svg" {
  import { SvgProps } from "react-native-svg";
  const content: React.FC<SvgProps>;
  export default content;
}

declare module "@fugood/react-native-audio-pcm-stream" {
  import type { EventSubscription } from "react-native";

  interface AudioStreamOptions {
    sampleRate: number;
    channels: 1 | 2;
    bitsPerSample: 8 | 16;
    audioSource?: number;
    bufferSize?: number;
    wavFile: string;
  }

  const AudioRecord: {
    init(options: AudioStreamOptions): Promise<void> | void;
    start(): void;
    stop(): Promise<unknown> | void;
    on(event: "data", callback: (base64: string) => void): EventSubscription;
  };
  export default AudioRecord;
}
