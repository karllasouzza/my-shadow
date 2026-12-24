import { vars } from "nativewind";

/**
 * Cores da marca Sombra, em canais HSL.
 *
 * De dia a parede é lilás e o gato é preto. À noite a parede escurece e os
 * olhos acendem no botão principal. global.css repete estes valores para as
 * classes do Tailwind; tests/unit/shared/theme.test.ts confere os dois.
 */
export const rawColors = {
  default: {
    light: {
      // Núcleo
      "--color-background": "248 67% 97.6%",
      "--color-foreground": "253 19% 9.2%",
      // Superfícies
      "--color-card": "0 0% 100%",
      "--color-card-foreground": "253 19% 9.2%",
      "--color-popover": "0 0% 100%",
      "--color-popover-foreground": "253 19% 9.2%",
      // Botão principal
      "--color-primary": "253 19% 9.2%",
      "--color-primary-foreground": "0 0% 100%",
      // Superfícies suaves
      "--color-secondary": "248 69% 93.7%",
      "--color-secondary-foreground": "253 19% 9.2%",
      "--color-muted": "248 69% 93.7%",
      "--color-muted-foreground": "250 12% 39.2%",
      "--color-accent": "248 69% 93.7%",
      "--color-accent-foreground": "253 19% 9.2%",
      // Erro
      "--color-destructive": "5 72% 37.3%",
      "--color-destructive-foreground": "0 0% 100%",
      // Linhas
      "--color-border": "249 40% 90.2%",
      "--color-input": "249 40% 90.2%",
      "--color-ring": "253 19% 9.2%",
      // Cena do gato: parede, luz da janela, chão e olhos
      "--color-wall": "245 67% 82.4%",
      "--color-wall-foreground": "253 19% 9.2%",
      "--color-beam": "246 100% 92.4%",
      "--color-floor": "246 53% 72.7%",
      "--color-eye": "54 87% 62.4%",
      "--color-eye-foreground": "253 19% 9.2%",
    },
    dark: {
      // Núcleo
      "--color-background": "255 20% 7.8%",
      "--color-foreground": "251 58% 96.3%",
      // Superfícies
      "--color-card": "253 21% 13.3%",
      "--color-card-foreground": "251 58% 96.3%",
      "--color-popover": "253 21% 13.3%",
      "--color-popover-foreground": "251 58% 96.3%",
      // Botão principal
      "--color-primary": "54 87% 62.4%",
      "--color-primary-foreground": "253 19% 9.2%",
      // Superfícies suaves
      "--color-secondary": "249 25% 20%",
      "--color-secondary-foreground": "251 58% 96.3%",
      "--color-muted": "249 25% 20%",
      "--color-muted-foreground": "251 19% 70.6%",
      "--color-accent": "249 25% 20%",
      "--color-accent-foreground": "251 58% 96.3%",
      // Erro
      "--color-destructive": "7 100% 77.5%",
      "--color-destructive-foreground": "253 19% 9.2%",
      // Linhas
      "--color-border": "251 19% 21.8%",
      "--color-input": "251 19% 21.8%",
      "--color-ring": "251 58% 96.3%",
      // Cena do gato: parede, luz da janela, chão e olhos
      "--color-wall": "247 36% 23.7%",
      "--color-wall-foreground": "251 58% 96.3%",
      "--color-beam": "247 36% 36.9%",
      "--color-floor": "247 37% 17.5%",
      "--color-eye": "54 87% 62.4%",
      "--color-eye-foreground": "253 19% 9.2%",
    },
  },
} as const;

/**
 * Themes with NativeWind vars() for use in style props.
 */
export const themes = {
  default: {
    light: vars(rawColors.default.light),
    dark: vars(rawColors.default.dark),
  },
};
