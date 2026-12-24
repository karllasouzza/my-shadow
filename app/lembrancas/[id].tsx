import { MemoryScreen } from "@/features/memory/view/memory-screen";
import { useLocalSearchParams } from "expo-router";

export default function MemoryRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <MemoryScreen id={id} />;
}
