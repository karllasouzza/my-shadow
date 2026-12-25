import { CatCanvas } from "@/components/cat/cat-canvas";
import { PORTRAIT } from "@/components/cat/cat-framing";
import { Text } from "@/components/ui/text";
import { getTextEngine } from "@/shared/ai/text-generation";
import { webSearchDefinition } from "@/shared/ai/tools";
import { File } from "expo-file-system";
import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { runChecks, runReopened, runSession, type Emit } from "./scenarios";
import {
  runRecordings,
  runStories,
  runTalkOver,
  runVoice,
} from "./voice-scenarios";

const PAUSE_MS = 3000;

/** Puts a model of the catalog where its download would, and selects it. */
async function importModel(path: string) {
  // Only here, because it opens the settings of the chat
  const { ensureModelsDirectory, getModelPath, loadModel } =
    await import("@/shared/ai/models");
  const source = new File(`file://${path}`);
  const id = source.name.replace(/\.gguf$/, "");
  // Without reading it first, the saved state would replace the new choice
  const { default: chatState$ } = await import("@/database/chat");
  chatState$.lastModelId.get();
  await ensureModelsDirectory();
  const target = new File(getModelPath(id, "gguf"));
  if (target.exists) target.delete();
  source.copy(target);
  const loaded = await loadModel(id);
  if (!loaded.success) throw new Error(loaded.error);
}

const openedAt = performance.now();
const reportCat = (isVisible: boolean) => {
  if (!isVisible) return;
  const ms = Math.round(performance.now() - openedAt);
  const event = { event: "check", name: "gato visível", value: { ms } };
  console.log(`PERF ${JSON.stringify(event)}`);
};

/** Opened by scripts/perf/android.mjs, which reads the events in the log. */
export function PerfScreen() {
  const { step, model, folder, recordings, cat, minutes } =
    useLocalSearchParams<{
      step:
        | "session"
        | "reopened"
        | "checks"
        | "voice"
        | "stories"
        | "over"
        | "recordings"
        | "import";
      model: string;
      folder?: string;
      /** Names of the files, separated by commas. */
      recordings?: string;
      /** "1" to have the animated cat on the screen during the measurement. */
      cat?: string;
      /** How long the cat talks with the microphone open. */
      minutes?: string;
    }>();
  const [status, setStatus] = useState("Medindo…");

  useEffect(() => {
    const emit: Emit = (event) => {
      console.log(`PERF ${JSON.stringify(event)}`);
      if (event.event !== "check") setStatus(JSON.stringify(event, null, 2));
    };
    const steps = {
      session: runSession,
      reopened: runReopened,
      checks: runChecks,
    };

    const run = async () => {
      if (step === "import") {
        await importModel(model);
        // The choice is saved a moment later, and "done" closes the app
        await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
        return emit({ event: "done" });
      }
      const engine = getTextEngine();
      const start = Date.now();
      const size = new File(`file://${model}`).size;
      const loaded = await engine.loadModel("perf-model", model, size);
      if (!loaded.success) throw new Error(loaded.error.message);
      const ms = Date.now() - start;
      emit({ event: "loaded", ms, config: loaded.data.config });

      const pause = () =>
        new Promise<void>((resolve) => setTimeout(resolve, PAUSE_MS));
      if (
        step === "voice" ||
        step === "stories" ||
        step === "over" ||
        step === "recordings"
      ) {
        const voiceRun = {
          engine,
          emit,
          folder: folder!,
          recordings: recordings?.split(",") ?? [],
          pause,
        };
        if (step === "over") await runTalkOver(voiceRun, Number(minutes));
        else if (step === "recordings")
          await runRecordings(voiceRun, setStatus);
        else await (step === "voice" ? runVoice : runStories)(voiceRun);
      } else {
        const tools = [webSearchDefinition];
        await steps[step]({ engine, emit, tools, pause });
      }
      emit({ event: "done" });
    };
    run().catch((error: Error) =>
      emit({ event: "error", message: error.message }),
    );
  }, [step, model, folder, recordings, minutes]);

  return (
    <View className="flex-1 bg-background p-6 justify-center">
      {cat === "1" && (
        <View style={{ height: 300 }}>
          <CatCanvas
            state="refletindo"
            camera={PORTRAIT}
            onVisibleChange={reportCat}
          />
        </View>
      )}
      <Text className="text-2xl">{status}</Text>
    </View>
  );
}
