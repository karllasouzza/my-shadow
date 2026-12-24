// APP_VARIANT=perf builds the version used by `bun run perf:android`, which is
// installed next to the real app and never touches its conversations.
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== "perf") return config;
  return {
    ...config,
    name: "My Shadow (testes)",
    scheme: "myshadowperf",
    android: { ...config.android, package: "com.myshadow.app.perf" },
  };
};
