import { KeyboardController } from "react-native-keyboard-controller";

/** Longer than the keyboard takes to close. */
const GIVE_UP_AFTER_MS = 500;

/**
 * Runs `action` once the keyboard is out of the way. It runs even if the phone
 * never says that the keyboard closed, so a button never stops answering.
 */
export function afterKeyboardCloses(action: () => void) {
  if (!KeyboardController.isVisible()) {
    action();
    return;
  }

  let hasRun = false;
  const run = () => {
    if (hasRun) return;
    hasRun = true;
    clearTimeout(timeout);
    action();
  };
  const timeout = setTimeout(run, GIVE_UP_AFTER_MS);
  KeyboardController.dismiss().then(run, run);
}
