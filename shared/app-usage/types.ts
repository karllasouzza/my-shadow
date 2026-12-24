import { z } from "zod";

/** Versão do texto de aceite. Aumente ao mudar o que o app lê ou para quê. */
export const DISCLOSURE_VERSION = 1;

export const usageStatusSchema = z.object({
  /** Serviço de acessibilidade ligado, que permite perceber a rolagem. */
  scrollAccess: z.boolean(),
  /** "Acesso ao uso", que permite saber quais apps foram abertos. */
  usageAccess: z.boolean(),
  notifications: z.boolean(),
  /** 0 enquanto a pessoa não aceitou o texto de aceite. */
  consentVersion: z.number(),
});

export const installedAppSchema = z.object({
  packageName: z.string(),
  label: z.string(),
});

export const usageConfigSchema = z.object({
  /** Pacotes que a pessoa quer usar menos: só neles a rolagem é percebida. */
  wantLess: z.array(z.string()),
  /** Pacotes que a pessoa quer usar mais, como leitura e idiomas. */
  wantMore: z.array(z.string()),
  /** Minutos de rolagem até o aviso. */
  scrollMinutes: z.number().int().min(1).max(120),
  /** Dias sem abrir até o app contar como esquecido. */
  forgottenDays: z.number().int().min(1).max(60),
  /** Lembrete de app esquecido, no máximo um por dia. Desligado de fábrica. */
  remindersEnabled: z.boolean(),
  /** Hora aproximada do lembrete, de 0 a 23. */
  reminderHour: z.number().int().min(0).max(23),
});

export const dailyUsageSchema = z.object({
  /** Dia no fuso do celular, como "2026-12-24". */
  day: z.string(),
  packageName: z.string(),
  /** Tempo do app na tela. Fica em 0 sem o acesso ao uso. */
  foregroundSeconds: z.number(),
  /** Tempo rolando feed. Só existe para os apps de `wantLess`. */
  scrollSeconds: z.number(),
  /** Vídeos curtos passados, aproximado. */
  videos: z.number(),
});

export const interventionSchema = z.object({
  id: z.string(),
  kind: z.enum(["scroll", "forgotten"]),
  packageName: z.string(),
  /** Milissegundos desde 1970. */
  at: z.number(),
  minutes: z.number(),
  videos: z.number(),
  /** Dias sem abrir: do app sugerido em "scroll", do próprio app em "forgotten". */
  days: z.number(),
  suggestedPackage: z.string().nullable(),
  /** `null` enquanto a pessoa não respondeu. */
  response: z
    .enum(["leave", "snooze", "mute_today", "open_app", "dismissed"])
    .nullable(),
  respondedAt: z.number().nullable(),
});

export type UsageStatus = z.infer<typeof usageStatusSchema>;
export type InstalledApp = z.infer<typeof installedAppSchema>;
export type UsageConfig = z.infer<typeof usageConfigSchema>;
export type DailyUsage = z.infer<typeof dailyUsageSchema>;
export type Intervention = z.infer<typeof interventionSchema>;
