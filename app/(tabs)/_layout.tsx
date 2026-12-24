import { TabBar } from "@/components/tab-bar";
import { Tabs } from "expo-router";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <TabBar {...props} />}
    >
      <Tabs.Screen name="index" options={{ title: "Hoje" }} />
      <Tabs.Screen name="conversar" options={{ title: "Conversar" }} />
      <Tabs.Screen name="espelho" options={{ title: "Espelho" }} />
    </Tabs>
  );
}
