// Writes the licenses of everything that goes inside the app. Run it again
// after adding or removing a dependency:
//
//   bunx expo export --platform android --source-maps --output-dir /tmp/sombra
//   node scripts/generate-licenses.mjs /tmp/sombra
import {
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

const OUTPUT = "features/licenses/model/licenses.json";
const BUNDLES = "_expo/static/js/android";

const FONTS = [
  ["Gabarito", "@expo-google-fonts/gabarito"],
  ["Instrument Sans", "@expo-google-fonts/instrument-sans"],
  ["Material Symbols", "@expo-google-fonts/material-symbols"],
];

/** Native code inside the packages, which the bundle does not show. */
const NATIVE = [
  ["llama.cpp e ggml", "MIT", "node_modules/llama.rn/vendor/llama.cpp/LICENSE"],
  // whisper.rn ships the code of the same authors without the license file.
  ["whisper.cpp", "MIT", "node_modules/llama.rn/vendor/llama.cpp/LICENSE"],
  ["codec.cpp", "MIT", "node_modules/llama.rn/vendor/codec.cpp/LICENSE"],
  [
    "PocketFFT",
    "BSD-3-Clause",
    "node_modules/llama.rn/vendor/codec.cpp/src/third_party/pocketfft/LICENSE.md",
  ],
  // Its library comes without the file, and the text is the same everywhere.
  ["sherpa-onnx", "Apache-2.0", "node_modules/@eslint/object-schema/LICENSE"],
];

const exported = process.argv[2];
if (!exported) throw new Error("Tell the folder of the exported app");

const texts = [];
function addText(text) {
  const clean = text.replace(/\r\n/g, "\n").trim();
  const known = texts.indexOf(clean);
  return known >= 0 ? known : texts.push(clean) - 1;
}

const read = (path) => readFileSync(path, "utf8");

function licenseText(folder) {
  return readdirSync(folder)
    .filter((name) => /^(licen[sc]e|copying|notice)/i.test(name))
    .map((name) => join(folder, name))
    .filter((path) => statSync(path).isFile())
    .map(read)
    .join("\n\n");
}

function authorOf({ author }) {
  if (!author) return undefined;
  const name = typeof author === "string" ? author : author.name;
  return name?.replace(/\s*[<(].*$/, "").trim() || undefined;
}

const MIT_TERMS = read("node_modules/react/LICENSE").split("\n\n");
/** For packages that declare MIT but forgot to include the file. */
const mitText = (author) =>
  ["MIT License", author && `Copyright (c) ${author}`, ...MIT_TERMS.slice(2)]
    .filter(Boolean)
    .join("\n\n");

const bundles = join(exported, BUNDLES);
const map = readdirSync(bundles).find((name) => name.endsWith(".map"));
const folders = new Map();
for (const source of JSON.parse(read(join(bundles, map))).sources) {
  const start = source.lastIndexOf("node_modules/");
  if (start < 0) continue;
  const [scope, name] = source.slice(start + 13).split("/");
  const id = scope.startsWith("@") ? `${scope}/${name}` : scope;
  const folder = source.slice(source.indexOf("node_modules/"), start + 13) + id;
  if (!folders.has(id) && existsSync(join(folder, "package.json"))) {
    folders.set(id, folder);
  }
}

const libraries = [...folders].map(([name, folder]) => {
  const info = JSON.parse(read(join(folder, "package.json")));
  const author = authorOf(info);
  let text = licenseText(folder);
  if (!text) {
    if (info.license !== "MIT") throw new Error(`${name} has no license text`);
    text = mitText(author);
  }
  return { name, license: info.license, author, text: addText(text) };
});
for (const [name, license, path] of NATIVE) {
  libraries.push({ name, license, text: addText(read(path)) });
}
// Inside sherpa-onnx, also without the file
libraries.push({
  name: "ONNX Runtime",
  license: "MIT",
  author: "Microsoft Corporation",
  text: addText(mitText("Microsoft Corporation")),
});
libraries.sort((a, b) => a.name.localeCompare(b.name));

const fonts = FONTS.map(([name, id]) => {
  const text = read(join("node_modules", id, "LICENSE_FONT"));
  const license = /SIL Open Font License/i.test(text)
    ? "SIL Open Font License 1.1"
    : "Apache License 2.0";
  return { name, license, text: addText(text) };
});

writeFileSync(
  OUTPUT,
  `${JSON.stringify({ fonts, libraries, texts }, null, 2)}\n`,
);
console.log(`${fonts.length} fonts, ${libraries.length} libraries`);
