import { registerWidgets } from "@/features/widgets/widget-task";
import "expo-router/entry";

// Android starts this file without the app's screens to draw a widget.
registerWidgets();
