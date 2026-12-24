/** Widgets exist only on Android for now; see `widget-task.android.ts`. */
export function registerWidgets(): void {}

export async function refreshWidgets(): Promise<void> {}

export const canAddWidgets: boolean = false;

export async function addWidget(_widgetName: string): Promise<boolean> {
  return false;
}
