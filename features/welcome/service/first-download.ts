import chatState$ from "@/database/chat";
import { downloadModelById, findModelById } from "@/shared/ai/models";
import { observable } from "@legendapp/state";

/** The lightest one made for Portuguese. */
const FIRST_MODEL_ID = "tucano2-0.5b";

interface FirstDownload {
  status: "idle" | "downloading" | "done" | "failed";
  /** 0 to 100. */
  progress: number;
}

/** Outside the screens, because the download goes on after leaving them. */
export const firstDownload$ = observable<FirstDownload>({
  status: "idle",
  progress: 0,
});

export function getFirstModel() {
  const model = findModelById(FIRST_MODEL_ID);
  if (!model) throw new Error(`${FIRST_MODEL_ID} is not in the catalog`);
  return model;
}

export async function startFirstDownload(): Promise<void> {
  if (firstDownload$.status.peek() === "downloading") return;
  const { id, downloadLink, modelType } = getFirstModel();
  firstDownload$.set({ status: "downloading", progress: 0 });
  const result = await downloadModelById(
    id,
    downloadLink,
    modelType,
    ({ progress }) => firstDownload$.progress.set(Math.round(progress)),
  );
  // The chat loads the last model used, and there is none yet
  if (result.success && !chatState$.lastModelId.peek()) {
    chatState$.lastModelId.set(id);
  }
  firstDownload$.status.set(result.success ? "done" : "failed");
}
