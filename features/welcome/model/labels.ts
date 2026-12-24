import type { Profile, Treatment } from "@/shared/profile";

export const TREATMENTS: readonly {
  id: Treatment;
  title: string;
  example: string;
}[] = [
  { id: "feminine", title: "No feminino", example: "“Você está pronta?”" },
  { id: "masculine", title: "No masculino", example: "“Você está pronto?”" },
  { id: "neutral", title: "Sem marcar gênero", example: "“Vamos começar?”" },
];

export const goalLabel = (goal: string): string =>
  goal[0].toUpperCase() + goal.slice(1);

/** One answer of the person, as the address of its screen names it. */
export type AnswerId = "nome" | "tratamento" | "ocupacao" | "objetivos";

const NOT_TOLD = "Você não contou";

/** The list of Sobre você. */
export function listAnswers(
  profile: Profile,
): { id: AnswerId; title: string; value: string }[] {
  const { name, treatment, occupation, goals } = profile;
  return [
    { id: "nome", title: "Nome", value: name ?? NOT_TOLD },
    {
      id: "tratamento",
      title: "Como eu falo com você",
      value: TREATMENTS.find(({ id }) => id === treatment)?.title ?? NOT_TOLD,
    },
    { id: "ocupacao", title: "O que você faz", value: occupation ?? NOT_TOLD },
    {
      id: "objetivos",
      title: "O que você quer mais na sua vida",
      value: goals?.length ? goalLabel(goals.join(", ")) : NOT_TOLD,
    },
  ];
}

/** The line of O que a Sombra sabe. */
export function profileSummary({ name, ...others }: Profile): string {
  if (name) return `Você se chama ${name}`;
  const hasOthers = Object.values(others).some((answer) => answer?.length);
  return hasOthers ? "O que você me contou" : "Ainda não sei nada";
}
