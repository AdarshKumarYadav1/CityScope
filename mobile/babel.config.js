const path = require("path");

module.exports = function (api) {
  api.cache(true);
  const expoPreset = require.resolve("babel-preset-expo", {
    paths: [__dirname, path.dirname(require.resolve("expo/package.json"))],
  });

  return {
    presets: [
      [expoPreset, { jsxImportSource: "nativewind" }],
      "nativewind/babel",
    ],
  };
};
