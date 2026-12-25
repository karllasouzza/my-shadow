// One opening screen theme for each look of the cat, chosen at run time by
// modules/cat-splash. The pictures are in assets/images/splash.
const {
  AndroidConfig,
  withAndroidStyles,
  withDangerousMod,
} = require("expo/config-plugins");
const fs = require("fs");
const path = require("path");

const SOURCE = "assets/images/splash";
const BASE = "Theme.App.SplashScreen";

const looks = (root) =>
  fs
    .readdirSync(path.join(root, SOURCE))
    .filter((file) => file.endsWith(".png"))
    .map((file) => path.basename(file, ".png"));

module.exports = (config) => {
  config = withDangerousMod(config, [
    "android",
    (config) => {
      const { projectRoot, platformProjectRoot } = config.modRequest;
      const folder = path.join(
        platformProjectRoot,
        "app/src/main/res/drawable-xxhdpi",
      );
      fs.mkdirSync(folder, { recursive: true });
      for (const look of looks(projectRoot)) {
        fs.copyFileSync(
          path.join(projectRoot, SOURCE, `${look}.png`),
          path.join(folder, `splashscreen_logo_${look}.png`),
        );
      }
      return config;
    },
  ]);

  return withAndroidStyles(config, (config) => {
    for (const look of looks(config.modRequest.projectRoot)) {
      config.modResults = AndroidConfig.Styles.assignStylesValue(
        config.modResults,
        {
          add: true,
          parent: { name: `${BASE}.${look}`, parent: BASE },
          name: "windowSplashScreenAnimatedIcon",
          value: `@drawable/splashscreen_logo_${look}`,
        },
      );
    }
    return config;
  });
};
