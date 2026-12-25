import { describe, expect, it } from "bun:test";

/** The screens do not render here, so this reads what they write. */
const source = async (path: string) =>
  (await Bun.file(path).text()).replace(/\s+/g, " ");

describe("voice-screens", () => {
  it("explica o bloqueio por falta de memória", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /memory: \{[^}]*"Não há memória livre para conversar por voz\. Feche outros apps e tente de novo\."/,
    );
    expect(screen).toContain("BLOCKERS[blocker]");
    expect(screen).toContain("{view.message}");
  });

  it("mostra o tamanho do download antes de começar", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(/voice: \{[^}]*VOICE_PACK_BYTES \/ 1024 \*\* 2/);
    expect(
      await source("features/model-management/view-model/use-models.ts"),
    ).toContain("fileSizeBytes: VOICE_PACK_BYTES");
  });

  it("mostra os créditos e as regras de uso", async () => {
    const screen = await source("features/voice/view/voice-settings.tsx");
    expect(screen).toMatch(/VOICE_CREDITS\.map/);
    expect(screen).toMatch(/VOICE_RULES\.map/);
  });

  it("mostra inteira a ajuda e a resposta sem som", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toContain(
      "isReplyWhole = !!voice?.helpRisk || state?.notice === NOTICES.speech",
    );
    expect(screen).toMatch(/isReplyWhole \? \( <Text[^>]*> \{state\.reply\}/);
  });

  it("troca Interromper por Pausar onde dá para falar por cima (INT-07, INT-08)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(/thinking: \{[^}]*action: "Pausar"/);
    expect(screen).toMatch(/speaking: \{[^}]*action: "Pausar"/);
    expect(screen).toContain("needsTouch = isTalking && !voice?.canTalkOver");
    expect(screen).toContain('needsTouch && { action: "Interromper" }');
    expect(screen).toContain(
      "if (needsTouch) voice.interrupt(); else voice.pause()",
    );
  });

  it("encerra ao lado de pausar (INT-11)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /<CallButton icon=\{PhoneOff\} label="Encerrar"[^>]*onPress=\{close\}/,
    );
  });

  it("liga e desliga o microfone, entre Pausar e Encerrar (INT-12, INT-13)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /onPress=\{act\} \/>.*onPress=\{\(\) => voice\.setMuted\(!voice\.isMuted\)\}.*label="Encerrar"/,
    );
    expect(screen).toContain(
      'voice.isMuted ? "Ligar microfone" : "Desligar microfone"',
    );
  });

  it("abre a voz em Pensar em voz alta comigo (INT-10)", async () => {
    const screen = await source("features/mirror/view/mirror-screen.tsx");
    expect(screen).toMatch(
      /onPress=\{\(\) => startVoiceConversation\(\)\}> <Text>Pensar em voz alta comigo/,
    );
  });

  it("vai para o chat sem encerrar a conversa (VOZ-74)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /onPress=\{leave\} accessibilityLabel="Ver por escrito, sem encerrar"/,
    );
    const bar = await source("features/voice/view/voice-call-host.tsx");
    expect(bar).toMatch(/onPress=\{\(\) => \{[^}]*router\.push\("\/falar"\)/);
    expect(bar).toMatch(
      /onPress=\{endVoiceCall\} accessibilityLabel="Encerrar conversa por voz"/,
    );
    expect(await source("app/_layout.tsx")).toContain("<VoiceCallHost> <Stack");
  });

  it("mostra a contagem em cima de Encerrar e na barra (DES-03)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /label="Encerrar"[^>]*countdown=\{isActive \? voice\?\.endsIn : null\} onPress=\{close\}/,
    );
    expect(screen).toContain("progress={(1 - countdown / COUNTDOWN_SECONDS)");
    const bar = await source("features/voice/view/voice-call-host.tsx");
    expect(bar).toContain("`Encerra em ${endsIn} s`");
  });

  it("um toque na tela ou na barra adia o fim (DES-02)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toContain("onTouchStart={voice?.touch}");
    const bar = await source("features/voice/view/voice-call-host.tsx");
    expect(bar).toContain("onTouchStart={voice?.touch}");
  });

  it("anuncia a contagem uma vez, sem ler cada segundo (DES-08)", async () => {
    const notice = await source("features/voice/view/use-countdown-notice.ts");
    expect(notice).toMatch(/announceForAccessibility\(.*\}, \[isCounting\]\)/);
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toMatch(
      /importantForAccessibility="no" accessibilityElementsHidden > \{countdown\}/,
    );
  });

  it("diz por que encerrou, quando a pessoa volta ao app (DES-07)", async () => {
    const host = await source("features/voice/view/voice-call-host.tsx");
    expect(host).toContain("onSilence: endSilentCall");
    expect(host).toMatch(
      /currentState !== "active"\) return; toast\.info\("Encerrei porque ficou um tempo em silêncio\."\); forgetSilence\(\)/,
    );
  });

  it("fecha com o que estava na tela, depois da animação (VOZ-80)", async () => {
    const screen = await source("features/voice/view/live-voice-screen.tsx");
    expect(screen).toContain("voice = current ?? (hasEnded ? last : null)");
    expect(screen).toContain("leave = useCallback(() => leaveThen(goOn)");
    expect(screen).toContain("leaveThen(() => router.back())");
  });

  it("liga e desliga o puxar assunto, com a conta das pausas (PRO-21, PRO-22)", async () => {
    const settings = await source("features/voice/view/voice-settings.tsx");
    expect(settings).toMatch(
      /<ToggleRow title="Puxar assunto"[^>]*checked=\{bringsUpTopics\}/,
    );
    expect(settings).toContain("A conta fica só neste celular.");
    const screen = await source(
      "features/voice/view/voice-settings-screen.tsx",
    );
    expect(screen).toContain("onBringUpTopics={setBringsUpTopics}");
  });
});
