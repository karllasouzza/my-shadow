import { getInvitation } from "@/features/welcome/service/invitation";
import { WelcomeScreen } from "@/features/welcome/view/welcome-screen";
import { useState } from "react";

export default function WelcomeRoute() {
  const [isNew] = useState(() => getInvitation() === "welcome");
  return <WelcomeScreen isNew={isNew} />;
}
