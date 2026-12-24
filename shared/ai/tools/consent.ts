import { observable } from "@legendapp/state";

export interface ConsentRequest {
  readonly id: number;
  readonly toolName: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** Requests waiting for the user, oldest first. The UI shows the first one. */
export const pendingConsents$ = observable<ConsentRequest[]>([]);

const resolvers = new Map<number, (allowed: boolean) => void>();
let nextId = 1;

/** Resolves to true only if the user explicitly allows this one execution. */
export function requestConsent(
  toolName: string,
  params: Record<string, unknown>,
): Promise<boolean> {
  return new Promise((resolve) => {
    const id = nextId++;
    resolvers.set(id, resolve);
    pendingConsents$.set((prev) => [...prev, { id, toolName, params }]);
  });
}

export function answerConsent(id: number, allowed: boolean): void {
  const resolve = resolvers.get(id);
  if (!resolve) return;
  resolvers.delete(id);
  pendingConsents$.set((prev) => prev.filter((request) => request.id !== id));
  resolve(allowed);
}

/** Denies everything still waiting, e.g. when the generation is cancelled. */
export function denyPendingConsents(): void {
  for (const { id } of pendingConsents$.peek()) answerConsent(id, false);
}
