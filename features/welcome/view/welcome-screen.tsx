import { AbilitySwitch } from "@/components/ability-switch";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { getAvailableModels } from "@/shared/ai/models";
import {
  canSaveProfile,
  getProfile,
  isProfileEmpty,
  saveProfile,
  type Profile,
} from "@/shared/profile";
import { useValue } from "@legendapp/state/react";
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { BackHandler, View } from "react-native";
import {
  GoalsField,
  NameField,
  OccupationField,
  TreatmentField,
} from "../components/answer-fields";
import { DownloadStatus, firstModelSize } from "../components/download-status";
import { Stage } from "../components/stage";
import { stepLabel, welcomeSteps } from "../model/steps";
import {
  firstDownload$,
  getFirstModel,
  startFirstDownload,
} from "../service/first-download";
import { dismissInvitation } from "../service/invitation";

/** Opened over Hoje by who already used the app, or in its place. */
function openToday() {
  if (router.canDismiss()) router.dismissTo("/");
  else router.replace("/");
}

function finish() {
  dismissInvitation();
  openToday();
}

export function WelcomeScreen({ isNew }: { isNew: boolean }) {
  const [needsModel, setNeedsModel] = useState(isNew);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState<Profile>(getProfile);
  const downloadStatus = useValue(firstDownload$.status);

  useEffect(() => {
    let isActive = true;
    getAvailableModels().then((result) => {
      if (isActive && result.success) {
        setNeedsModel(result.data.length === 0);
      }
    });
    return () => {
      isActive = false;
    };
  }, []);

  const steps = useMemo(
    () => welcomeSteps({ isNew, canSaveProfile, needsModel }),
    [isNew, needsModel],
  );
  const step = steps[index];

  useEffect(() => {
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        if (index === 0) return false;
        setIndex(index - 1);
        return true;
      },
    );
    return () => subscription.remove();
  }, [index]);

  const goOn = () => setIndex(index + 1);
  const change = (changes: Profile) => setDraft({ ...draft, ...changes });
  /** Skipping keeps what was saved before, if anything. */
  const skip = () => {
    setDraft(getProfile());
    goOn();
  };
  const save = (answers: Profile) => {
    saveProfile(answers);
    setDraft(getProfile());
    goOn();
  };
  const question = (answers: Profile) => (
    <>
      <Button
        size="lg"
        onPress={() => save(answers)}
        disabled={isProfileEmpty({ ...answers, name: answers.name?.trim() })}
      >
        <Text>Continuar</Text>
      </Button>
      <Button variant="ghost" onPress={skip}>
        <Text>Pular</Text>
      </Button>
    </>
  );
  const label = stepLabel(steps, step);

  switch (step) {
    case "hello":
      return (
        <Stage
          pose="sitting"
          catHeight={320}
          isBig
          title="Oi. Eu sou a Sombra."
          actions={
            <>
              <Button size="lg" onPress={goOn}>
                <Text>Vamos começar</Text>
              </Button>
              <Button variant="ghost" onPress={finish}>
                <Text>Pular tudo</Text>
              </Button>
            </>
          }
        >
          <Text className="leading-6">
            Um gato preto que conversa com você e te ajuda a se conhecer. Antes,
            quero saber com quem estou falando.
          </Text>
          <Text className="text-sm text-muted-foreground">
            Dá para pular qualquer pergunta. As respostas ficam criptografadas
            neste celular.
          </Text>
        </Stage>
      );

    case "name":
      return (
        <Stage
          key={step}
          pose="listening"
          catHeight={200}
          label={label}
          title="Como eu te chamo?"
          actions={question({ name: draft.name })}
        >
          <NameField value={draft} onChange={change} />
        </Stage>
      );

    case "treatment":
      return (
        <Stage
          key={step}
          pose="sitting"
          catHeight={200}
          label={label}
          title="Como eu falo com você?"
          actions={question({ treatment: draft.treatment })}
        >
          <TreatmentField value={draft} onChange={change} />
        </Stage>
      );

    case "about":
      return (
        <Stage
          key={step}
          pose="thinking"
          catHeight={150}
          label={label}
          title="Quer me contar um pouco de você?"
          actions={question({
            occupation: draft.occupation?.trim(),
            goals: draft.goals,
          })}
        >
          <OccupationField value={draft} onChange={change} />
          <GoalsField value={draft} onChange={change} />
        </Stage>
      );

    case "abilities":
      return (
        <Stage
          key={step}
          pose="searching"
          catHeight={150}
          label={label}
          title="O que eu posso usar?"
          actions={
            <Button size="lg" onPress={goOn}>
              <Text>Continuar</Text>
            </Button>
          }
        >
          <Text className="text-muted-foreground">
            {isNew && "Tudo começa desligado. "}Você muda quando quiser.
          </Text>
          <View className="gap-2">
            <AbilitySwitch ability="web" />
            <AbilitySwitch ability="files" />
            <AbilitySwitch ability="thinking" />
          </View>
        </Stage>
      );

    case "model":
      return (
        <Stage
          key={step}
          pose="sleeping"
          catHeight={170}
          label={label}
          title="Só falta me acordar"
          actions={
            <>
              <Button
                size="lg"
                onPress={() => {
                  void startFirstDownload();
                  goOn();
                }}
              >
                <Text>Baixar agora</Text>
              </Button>
              <Button
                variant="ghost"
                onPress={() => {
                  finish();
                  router.push("/models");
                }}
              >
                <Text>Escolher outro modelo</Text>
              </Button>
              <Button variant="ghost" onPress={goOn}>
                <Text>Depois</Text>
              </Button>
            </>
          }
        >
          <Text className="leading-6">
            Para conversar, preciso baixar um modelo de IA. Isso acontece uma
            vez. Depois ele funciona sem internet, dentro do seu celular.
          </Text>
          <View className="flex-row items-center gap-3 rounded-3xl bg-accent p-5">
            <View className="flex-1 gap-0.5">
              <Text className="font-semibold">
                {getFirstModel().displayName}
              </Text>
              <Text className="text-sm text-muted-foreground">
                Leve e feito para o português
              </Text>
            </View>
            <Text className="font-semibold">{firstModelSize()}</Text>
          </View>
          <Text className="text-sm text-muted-foreground">
            De preferência, use o wi-fi.
          </Text>
        </Stage>
      );

    case "ready": {
      const { name } = getProfile();
      return (
        <Stage
          key={step}
          pose="mirror"
          catHeight={300}
          isBig
          title={name ? `Prazer, ${name}.` : "Prazer."}
          actions={
            <Button size="lg" onPress={finish}>
              <Text>Entrar</Text>
            </Button>
          }
        >
          {downloadStatus === "downloading" && (
            <Text className="leading-6">
              Estou baixando o que falta. Enquanto isso, pode olhar o app.
            </Text>
          )}
          <DownloadStatus />
          {canSaveProfile && (
            <Text className="text-sm text-muted-foreground">
              Mudou de ideia sobre alguma resposta? Ela fica em O que a Sombra
              sabe, em Sobre você.
            </Text>
          )}
        </Stage>
      );
    }
  }
}
