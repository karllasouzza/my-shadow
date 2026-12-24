// Version 2 of sherpa-onnx is not on Maven, and 42 MB is too much for git.
import { Buffer } from "node:buffer";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const VERSION = "2.0.4";
const NAME = `sherpa-onnx-static-link-onnxruntime-${VERSION}.aar`;
const SHA256 =
  "0a8a733aeec4da28f0a22375606ee1c7d8b9c7125babd707a9a0d4e3a3975087";
const URL = `https://github.com/k2-fsa/sherpa-onnx/releases/download/v${VERSION}/${NAME}`;

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = join(root, "modules/ai-native/android/libs", NAME);
const isRight = (data) =>
  createHash("sha256").update(data).digest("hex") === SHA256;

if (!existsSync(target) || !isRight(readFileSync(target))) {
  const response = await fetch(URL);
  if (!response.ok) throw new Error(`${URL}: ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!isRight(data)) throw new Error(`${NAME}: the SHA-256 does not match`);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, data);
}
