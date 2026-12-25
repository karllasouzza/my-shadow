// Lets the app shrink into the small window of the voice conversation, drawn by
// modules/voice-call.
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

/** Without these, Android starts the app again when its size changes. */
const KEPT_CHANGES = [
  "screenSize",
  "smallestScreenSize",
  "screenLayout",
  "orientation",
];

module.exports = (config) =>
  withAndroidManifest(config, (config) => {
    const { $: activity } = AndroidConfig.Manifest.getMainActivityOrThrow(
      config.modResults,
    );
    const changes = (activity["android:configChanges"] ?? "").split("|");
    activity["android:configChanges"] = [
      ...new Set([...changes, ...KEPT_CHANGES]),
    ]
      .filter(Boolean)
      .join("|");
    activity["android:supportsPictureInPicture"] = "true";
    return config;
  });
