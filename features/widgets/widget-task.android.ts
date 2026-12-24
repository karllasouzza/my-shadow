import { renderWidget } from "@/features/widgets/widget-views";
import { QUESTION_WIDGET } from "@/features/widgets/widgets";
import {
  registerWidgetTaskHandler,
  requestPinWidget,
  requestWidgetUpdate,
} from "react-native-android-widget";

/** Android calls this to draw a widget, even with the app closed. */
export function registerWidgets(): void {
  registerWidgetTaskHandler(async ({ widgetInfo, renderWidget: draw }) => {
    const widget = renderWidget(widgetInfo, new Date());
    if (widget) draw(widget);
  });
}

/** Android refreshes the question only every few hours, so the app helps. */
export async function refreshWidgets(): Promise<void> {
  await requestWidgetUpdate({
    widgetName: QUESTION_WIDGET,
    renderWidget: (info) => renderWidget(info, new Date())!,
  });
}

export const canAddWidgets = true;

/** False when the launcher cannot show the prompt to add a widget. */
export function addWidget(widgetName: string): Promise<boolean> {
  return requestPinWidget({ widgetName });
}
