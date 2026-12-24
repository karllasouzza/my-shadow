import { PerfScreen } from "@/features/perf/perf-screen";
import Constants from "expo-constants";
import { Redirect } from "expo-router";

export default function PerfRoute() {
  const isPerfVariant =
    Constants.expoConfig?.android?.package === "com.myshadow.app.perf";
  return isPerfVariant ? <PerfScreen /> : <Redirect href="/" />;
}
