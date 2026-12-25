// APP_VARIANT=perf builds the version used by `bun run perf:android`, which is
// installed next to the real app and never touches its conversations.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== "perf") return config;
  return {
    ...config,
    name: "My Shadow (testes)",
    scheme: "myshadowperf",
    android: {
      ...config.android,
      package: "com.myshadow.app.perf",
      // expo-image keeps the pictures by a number that changes with each build,
      // and forgets them only when the version changes: with a fixed one, the
      // white cat came out as the black one of an older build.
      versionCode: Math.floor(Date.now() / 60_000),
    },
  };
};
