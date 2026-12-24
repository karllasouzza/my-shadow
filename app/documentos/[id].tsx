import { DocumentScreen } from "@/features/documents/view/document-screen";
import { useLocalSearchParams } from "expo-router";

export default function DocumentRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <DocumentScreen id={id} />;
}
