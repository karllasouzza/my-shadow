import type { CatLook } from "@/shared/profile";

export type CatImage =
  | "sitting"
  | "listening"
  | "thinking"
  | "searching"
  | "sleeping"
  | "mirror"
  | "arriving"
  | "cuddling"
  | "collar"
  | "napping"
  | "waking"
  | "celebrating"
  | "portrait-calm"
  | "portrait-listening"
  | "portrait-thinking"
  | "portrait-speaking"
  | "portrait-playing"
  | "portrait-searching"
  | "portrait-asleep";

/**
 * The still cat in each look. The bundler only finds files whose whole path is
 * written, so there is a line for each one.
 */
export const CAT_IMAGES: Record<CatLook, Record<CatImage, number>> = {
  preto: {
    sitting: require("@/assets/images/cat/preto/sitting.webp"),
    listening: require("@/assets/images/cat/preto/listening.webp"),
    thinking: require("@/assets/images/cat/preto/thinking.webp"),
    searching: require("@/assets/images/cat/preto/searching.webp"),
    sleeping: require("@/assets/images/cat/preto/sleeping.webp"),
    mirror: require("@/assets/images/cat/preto/mirror.webp"),
    arriving: require("@/assets/images/cat/preto/arriving.webp"),
    cuddling: require("@/assets/images/cat/preto/cuddling.webp"),
    collar: require("@/assets/images/cat/preto/collar.webp"),
    napping: require("@/assets/images/cat/preto/napping.webp"),
    waking: require("@/assets/images/cat/preto/waking.webp"),
    celebrating: require("@/assets/images/cat/preto/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/preto/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/preto/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/preto/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/preto/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/preto/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/preto/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/preto/portrait-asleep.webp"),
  },
  frajola: {
    sitting: require("@/assets/images/cat/frajola/sitting.webp"),
    listening: require("@/assets/images/cat/frajola/listening.webp"),
    thinking: require("@/assets/images/cat/frajola/thinking.webp"),
    searching: require("@/assets/images/cat/frajola/searching.webp"),
    sleeping: require("@/assets/images/cat/frajola/sleeping.webp"),
    mirror: require("@/assets/images/cat/frajola/mirror.webp"),
    arriving: require("@/assets/images/cat/frajola/arriving.webp"),
    cuddling: require("@/assets/images/cat/frajola/cuddling.webp"),
    collar: require("@/assets/images/cat/frajola/collar.webp"),
    napping: require("@/assets/images/cat/frajola/napping.webp"),
    waking: require("@/assets/images/cat/frajola/waking.webp"),
    celebrating: require("@/assets/images/cat/frajola/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/frajola/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/frajola/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/frajola/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/frajola/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/frajola/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/frajola/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/frajola/portrait-asleep.webp"),
  },
  tigrado: {
    sitting: require("@/assets/images/cat/tigrado/sitting.webp"),
    listening: require("@/assets/images/cat/tigrado/listening.webp"),
    thinking: require("@/assets/images/cat/tigrado/thinking.webp"),
    searching: require("@/assets/images/cat/tigrado/searching.webp"),
    sleeping: require("@/assets/images/cat/tigrado/sleeping.webp"),
    mirror: require("@/assets/images/cat/tigrado/mirror.webp"),
    arriving: require("@/assets/images/cat/tigrado/arriving.webp"),
    cuddling: require("@/assets/images/cat/tigrado/cuddling.webp"),
    collar: require("@/assets/images/cat/tigrado/collar.webp"),
    napping: require("@/assets/images/cat/tigrado/napping.webp"),
    waking: require("@/assets/images/cat/tigrado/waking.webp"),
    celebrating: require("@/assets/images/cat/tigrado/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/tigrado/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/tigrado/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/tigrado/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/tigrado/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/tigrado/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/tigrado/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/tigrado/portrait-asleep.webp"),
  },
  laranja: {
    sitting: require("@/assets/images/cat/laranja/sitting.webp"),
    listening: require("@/assets/images/cat/laranja/listening.webp"),
    thinking: require("@/assets/images/cat/laranja/thinking.webp"),
    searching: require("@/assets/images/cat/laranja/searching.webp"),
    sleeping: require("@/assets/images/cat/laranja/sleeping.webp"),
    mirror: require("@/assets/images/cat/laranja/mirror.webp"),
    arriving: require("@/assets/images/cat/laranja/arriving.webp"),
    cuddling: require("@/assets/images/cat/laranja/cuddling.webp"),
    collar: require("@/assets/images/cat/laranja/collar.webp"),
    napping: require("@/assets/images/cat/laranja/napping.webp"),
    waking: require("@/assets/images/cat/laranja/waking.webp"),
    celebrating: require("@/assets/images/cat/laranja/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/laranja/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/laranja/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/laranja/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/laranja/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/laranja/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/laranja/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/laranja/portrait-asleep.webp"),
  },
  branco: {
    sitting: require("@/assets/images/cat/branco/sitting.webp"),
    listening: require("@/assets/images/cat/branco/listening.webp"),
    thinking: require("@/assets/images/cat/branco/thinking.webp"),
    searching: require("@/assets/images/cat/branco/searching.webp"),
    sleeping: require("@/assets/images/cat/branco/sleeping.webp"),
    mirror: require("@/assets/images/cat/branco/mirror.webp"),
    arriving: require("@/assets/images/cat/branco/arriving.webp"),
    cuddling: require("@/assets/images/cat/branco/cuddling.webp"),
    collar: require("@/assets/images/cat/branco/collar.webp"),
    napping: require("@/assets/images/cat/branco/napping.webp"),
    waking: require("@/assets/images/cat/branco/waking.webp"),
    celebrating: require("@/assets/images/cat/branco/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/branco/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/branco/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/branco/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/branco/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/branco/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/branco/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/branco/portrait-asleep.webp"),
  },
  siames: {
    sitting: require("@/assets/images/cat/siames/sitting.webp"),
    listening: require("@/assets/images/cat/siames/listening.webp"),
    thinking: require("@/assets/images/cat/siames/thinking.webp"),
    searching: require("@/assets/images/cat/siames/searching.webp"),
    sleeping: require("@/assets/images/cat/siames/sleeping.webp"),
    mirror: require("@/assets/images/cat/siames/mirror.webp"),
    arriving: require("@/assets/images/cat/siames/arriving.webp"),
    cuddling: require("@/assets/images/cat/siames/cuddling.webp"),
    collar: require("@/assets/images/cat/siames/collar.webp"),
    napping: require("@/assets/images/cat/siames/napping.webp"),
    waking: require("@/assets/images/cat/siames/waking.webp"),
    celebrating: require("@/assets/images/cat/siames/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/siames/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/siames/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/siames/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/siames/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/siames/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/siames/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/siames/portrait-asleep.webp"),
  },
  pintado: {
    sitting: require("@/assets/images/cat/pintado/sitting.webp"),
    listening: require("@/assets/images/cat/pintado/listening.webp"),
    thinking: require("@/assets/images/cat/pintado/thinking.webp"),
    searching: require("@/assets/images/cat/pintado/searching.webp"),
    sleeping: require("@/assets/images/cat/pintado/sleeping.webp"),
    mirror: require("@/assets/images/cat/pintado/mirror.webp"),
    arriving: require("@/assets/images/cat/pintado/arriving.webp"),
    cuddling: require("@/assets/images/cat/pintado/cuddling.webp"),
    collar: require("@/assets/images/cat/pintado/collar.webp"),
    napping: require("@/assets/images/cat/pintado/napping.webp"),
    waking: require("@/assets/images/cat/pintado/waking.webp"),
    celebrating: require("@/assets/images/cat/pintado/celebrating.webp"),
    "portrait-calm": require("@/assets/images/cat/pintado/portrait-calm.webp"),
    "portrait-listening": require("@/assets/images/cat/pintado/portrait-listening.webp"),
    "portrait-thinking": require("@/assets/images/cat/pintado/portrait-thinking.webp"),
    "portrait-speaking": require("@/assets/images/cat/pintado/portrait-speaking.webp"),
    "portrait-playing": require("@/assets/images/cat/pintado/portrait-playing.webp"),
    "portrait-searching": require("@/assets/images/cat/pintado/portrait-searching.webp"),
    "portrait-asleep": require("@/assets/images/cat/pintado/portrait-asleep.webp"),
  },
};
