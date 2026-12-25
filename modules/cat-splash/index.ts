import { requireOptionalNativeModule } from "expo";

const CatSplash = requireOptionalNativeModule<{
  setLook(look: string | null): void;
}>("CatSplash");

/** `null` is the black cat. Does nothing outside Android. */
export function setSplashLook(look: string | null): void {
  CatSplash?.setLook(look);
}
