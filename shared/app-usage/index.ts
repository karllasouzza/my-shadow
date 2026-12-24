import { requireOptionalNativeModule } from "expo";
import { z } from "zod";

import {
  dailyUsageSchema,
  type DailyUsage,
  DISCLOSURE_VERSION,
  installedAppSchema,
  type InstalledApp,
  interventionSchema,
  type Intervention,
  usageConfigSchema,
  type UsageConfig,
  usageStatusSchema,
  type UsageStatus,
} from "./types";

export * from "./disclosure";
export * from "./types";

/** O módulo nativo troca objetos como JSON; os schemas conferem o formato aqui. */
export interface AppUsageNative {
  isSupported: boolean;
  getStatus(): Promise<string>;
  setConsent(version: number): Promise<void>;
  openScrollAccessSettings(): Promise<void>;
  openUsageAccessSettings(): Promise<void>;
  listApps(): Promise<string>;
  getAppIcon(packageName: string): Promise<string | null>;
  getConfig(): Promise<string>;
  setConfig(json: string): Promise<void>;
  getUsage(days: number): Promise<string>;
  getInterventions(limit: number): Promise<string>;
  clearHistory(): Promise<void>;
  addListener(
    event: "onIntervention",
    listener: (event: { json: string }) => void,
  ): { remove(): void };
}

export class ConsentRequiredError extends Error {
  constructor() {
    super("A pessoa precisa aceitar o texto antes de ligar a detecção.");
    this.name = "ConsentRequiredError";
  }
}

export function createAppUsage(native: AppUsageNative | null) {
  const supported = native?.isSupported === true;

  function api(): AppUsageNative {
    if (!native || !supported) {
      throw new Error("A percepção de uso exige Android 9 ou mais novo.");
    }
    return native;
  }

  async function getStatus(): Promise<UsageStatus> {
    return usageStatusSchema.parse(JSON.parse(await api().getStatus()));
  }

  async function getConfig(): Promise<UsageConfig> {
    return usageConfigSchema.parse(JSON.parse(await api().getConfig()));
  }

  return {
    /** Falso no iPhone, na web e antes do Android 9. Confira antes do resto. */
    isSupported: supported,

    getStatus,

    /** Chame só quando a pessoa tocar em aceitar, na tela de `scrollDisclosure`. */
    acceptDisclosure: async () => api().setConsent(DISCLOSURE_VERSION),

    /** Para a detecção na hora, mesmo com o serviço ainda ligado no Android. */
    revokeConsent: async () => api().setConsent(0),

    /** Abre a tela do Android. O retorno não diz se a pessoa ligou: leia o status. */
    async openScrollAccessSettings(): Promise<void> {
      const { consentVersion } = await getStatus();
      if (consentVersion < DISCLOSURE_VERSION) throw new ConsentRequiredError();
      await api().openScrollAccessSettings();
    },

    openUsageAccessSettings: async () => api().openUsageAccessSettings(),

    /** Apps com ícone na gaveta, em ordem alfabética. */
    async listApps(): Promise<InstalledApp[]> {
      return z
        .array(installedAppSchema)
        .parse(JSON.parse(await api().listApps()));
    },

    /** URI de um PNG, ou `null` se o app foi desinstalado. */
    getAppIcon: async (packageName: string) => api().getAppIcon(packageName),

    getConfig,

    /** Muda só os campos informados. Um app não pode estar nas duas listas. */
    async updateConfig(changes: Partial<UsageConfig>): Promise<UsageConfig> {
      const next = usageConfigSchema.parse({
        ...(await getConfig()),
        ...changes,
      });
      const repeated = next.wantLess.find((app) => next.wantMore.includes(app));
      if (repeated) {
        throw new Error(`${repeated} está em "quero menos" e em "quero mais".`);
      }
      await api().setConfig(JSON.stringify(next));
      return next;
    },

    /** Uso por app e por dia, contando hoje. O histórico guarda 90 dias. */
    async getUsage(days: number): Promise<DailyUsage[]> {
      return z
        .array(dailyUsageSchema)
        .parse(JSON.parse(await api().getUsage(days)));
    },

    /** Do mais recente para o mais antigo. */
    async getInterventions(limit = 50): Promise<Intervention[]> {
      return z
        .array(interventionSchema)
        .parse(JSON.parse(await api().getInterventions(limit)));
    },

    /** Avisa quando um aviso sai e de novo quando a pessoa responde. */
    onIntervention(listener: (item: Intervention) => void): () => void {
      const subscription = api().addListener("onIntervention", ({ json }) =>
        listener(interventionSchema.parse(JSON.parse(json))),
      );
      return () => subscription.remove();
    },

    /** Apaga uso e avisos. As escolhas continuam. */
    clearHistory: async () => api().clearHistory(),
  };
}

export const appUsage = createAppUsage(
  requireOptionalNativeModule<AppUsageNative>("AppUsage"),
);
