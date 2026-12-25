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
      // Android refuses to install an older number over the last one
      versionCode: Math.floor(Date.now() / 60_000),
    },
  };
};
