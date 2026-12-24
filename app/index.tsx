// Tela só para o teste em aparelho; não entra no PR.
import {
  appUsage,
  type DailyUsage,
  type InstalledApp,
  type Intervention,
  scrollDisclosure as d,
  type UsageConfig,
  type UsageStatus,
} from "@/shared/app-usage";
import { useCallback, useEffect, useState } from "react";
import {
  AppState,
  PermissionsAndroid,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

const FEEDS = [
  "com.instagram.android",
  "com.zhiliaoapp.musically",
  "com.ss.android.ugc.trill",
  "com.google.android.youtube",
  "com.facebook.katana",
];

export default function ScrollTest() {
  const [status, setStatus] = useState<UsageStatus>();
  const [config, setConfig] = useState<UsageConfig>();
  const [apps, setApps] = useState<InstalledApp[]>([]);
  const [usage, setUsage] = useState<DailyUsage[]>([]);
  const [items, setItems] = useState<Intervention[]>([]);
  const [error, setError] = useState<string>();

  const run = useCallback(async (action?: () => Promise<unknown>) => {
    try {
      await action?.();
      setStatus(await appUsage.getStatus());
      setConfig(await appUsage.getConfig());
      setApps(await appUsage.listApps());
      setUsage(await appUsage.getUsage(1));
      setItems(await appUsage.getInterventions(10));
      setError(undefined);
    } catch (e) {
      setError(String(e));
    }
  }, []);

  useEffect(() => {
    void run();
    const state = AppState.addEventListener("change", (s) => {
      if (s === "active") void run();
    });
    return () => state.remove();
  }, [run]);

  if (!appUsage.isSupported) return <Text>Sem suporte</Text>;
  const label = (name: string) =>
    apps.find((a) => a.packageName === name)?.label ?? name;
  const toggle = (key: "wantLess" | "wantMore", name: string) =>
    run(async () => {
      if (!config) return;
      const list = config[key];
      await appUsage.updateConfig({
        [key]: list.includes(name)
          ? list.filter((x) => x !== name)
          : [...list, name],
      });
    });

  return (
    <ScrollView contentContainerStyle={s.page}>
      <Text style={s.h}>Teste do detector de scroll</Text>
      {error && <Text style={s.error}>{error}</Text>}
      {status?.consentVersion === 0 ? (
        <View style={s.box}>
          <Text style={s.h}>{d.title}</Text>
          {[d.intro, ...d.reads, d.neverKeeps, d.use, d.sharing].map((t) => (
            <Text key={t} style={s.t}>
              {t}
            </Text>
          ))}
          <Button
            text={d.accept}
            onPress={() => run(appUsage.acceptDisclosure)}
          />
          <Text style={s.t}>Para recusar, é só fechar este app.</Text>
        </View>
      ) : (
        <>
          <Button
            text={`${status?.notifications ? "✓" : "1."} Permitir notificações`}
            onPress={() =>
              run(() =>
                PermissionsAndroid.request(
                  "android.permission.POST_NOTIFICATIONS",
                ),
              )
            }
          />
          <Button
            text={`${status?.scrollAccess ? "✓" : "2."} Ligar "Perceber a rolagem sem fim"`}
            onPress={() => run(appUsage.openScrollAccessSettings)}
          />
          <Button
            text={`${status?.usageAccess ? "✓" : "3."} Liberar acesso ao uso (opcional)`}
            onPress={() => run(appUsage.openUsageAccessSettings)}
          />
          <Text style={s.h}>Quero menos</Text>
          {apps
            .filter((a) => FEEDS.includes(a.packageName))
            .map((a) => (
              <Button
                key={a.packageName}
                text={`${config?.wantLess.includes(a.packageName) ? "✓ " : ""}${a.label}`}
                onPress={() => toggle("wantLess", a.packageName)}
              />
            ))}
          <Text style={s.h}>Rolagem de hoje</Text>
          {usage
            .filter((u) => u.scrollSeconds > 0)
            .map((u) => (
              <Text key={u.packageName} style={s.t}>
                {label(u.packageName)}: {u.scrollSeconds} s, {u.videos} vídeos
              </Text>
            ))}
          <Text style={s.h}>Avisos</Text>
          {items.map((i) => (
            <Text key={i.id} style={s.t}>
              {new Date(i.at).toLocaleTimeString()} {label(i.packageName)}:{" "}
              {i.minutes} min, {i.videos} vídeos, resposta:{" "}
              {i.response ?? "nenhuma"}
            </Text>
          ))}
          <Text style={s.h}>Quero mais (toque para escolher)</Text>
          {apps
            .filter((a) => !config?.wantLess.includes(a.packageName))
            .map((a) => (
              <Button
                key={a.packageName}
                text={`${config?.wantMore.includes(a.packageName) ? "✓ " : ""}${a.label}`}
                onPress={() => toggle("wantMore", a.packageName)}
              />
            ))}
        </>
      )}
    </ScrollView>
  );
}

function Button({ text, onPress }: { text: string; onPress: () => void }) {
  return (
    <Pressable style={s.button} onPress={onPress}>
      <Text style={s.t}>{text}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  page: { padding: 16, gap: 10, backgroundColor: "#fff" },
  box: { gap: 10 },
  h: { fontSize: 18, fontWeight: "700", color: "#15131C", marginTop: 8 },
  t: { fontSize: 16, color: "#15131C" },
  error: { color: "#B00020" },
  button: { backgroundColor: "#DCD9F8", padding: 14, borderRadius: 12 },
});
