import { TodayScreen } from "@/features/today/view/today-screen";
import { getInvitation } from "@/features/welcome/service/invitation";
import { Redirect } from "expo-router";
import { useState } from "react";

export default function TodayTab() {
  // Only when the app opens: erasing every conversation later is not arriving
  const [isNew] = useState(() => getInvitation() === "welcome");
  return isNew ? <Redirect href="/inicio" /> : <TodayScreen />;
}
