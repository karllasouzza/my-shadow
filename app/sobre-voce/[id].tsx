import {
  EditAnswerScreen,
  isAnswerId,
} from "@/features/welcome/view/edit-answer-screen";
import { Redirect, useLocalSearchParams } from "expo-router";

export default function EditAnswerRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return isAnswerId(id) ? (
    <EditAnswerScreen id={id} />
  ) : (
    <Redirect href="/sobre-voce" />
  );
}
