import { TabBar } from "@/components/tab-bar";
import { Tabs } from "expo-router";

export default function TabsLayout() {
  return (
    <Tabs
      backBehavior="history"
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: "Hoje" }} />
      <Tabs.Screen name="conversas" options={{ title: "Conversas" }} />
      <Tabs.Screen name="espelho" options={{ title: "Espelho" }} />
      {/* Not in the tab bar: it stays mounted, so answers go on being written. */}
      <Tabs.Screen name="conversar" options={{ title: "Conversa" }} />
    </Tabs>
  );
}
