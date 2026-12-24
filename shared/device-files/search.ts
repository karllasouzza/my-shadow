import { keywords, normalize } from "@/shared/memory/text";
import { splitPassages, type Passage } from "./passages";
import type { DeviceFile, FileSource } from "./types";

const MAX_MATCHES = 4;
/** Below half of the words, the match is usually a coincidence. */
const MIN_COVERAGE = 0.5;
const SEARCH_CHARS = 60_000;
const SEARCH_MS = 8_000;
const FILES_AT_ONCE = 3;
/** Passages kept in memory, never on disk, so the next search is faster. */
const MAX_CACHED_PASSAGES = 5_000;

const PARTS_PASSAGES = 6;
const READ_CHARS = 200_000;

/** Words that ask for a kind of file instead of a subject. */
const KINDS: Record<string, readonly string[]> = {
  pdf: ["pdf"],
  pdfs: ["pdf"],
  docx: ["docx"],
  word: ["docx", "odt"],
  pptx: ["pptx"],
  powerpoint: ["pptx"],
  slides: ["pptx"],
  xlsx: ["xlsx"],
  excel: ["xlsx", "csv"],
  planilha: ["xlsx", "csv"],
  planilhas: ["xlsx", "csv"],
  csv: ["csv"],
  txt: ["txt", "md"],
};
const GENERIC = new Set(keywords("arquivo documento pasta celular file document"));

export interface FileMatch {
  readonly file: DeviceFile;
  /** The part of the text closest to the search. Empty if it was not opened. */
  readonly excerpt: string;
}

export interface FileSearch {
  readonly matches: readonly FileMatch[];
  /** Files whose text was searched, out of `total`. The rest only by name. */
  readonly opened: number;
  readonly total: number;
}

export interface FilePart {
  readonly file: DeviceFile;
  readonly text: string;
  readonly part: number;
  readonly parts: number;
  /** The file goes on past the last part. */
  readonly truncated: boolean;
}

interface Query {
  readonly words: readonly string[];
  readonly extensions: ReadonlySet<string>;
}

const extensionOf = (name: string): string =>
  name.slice(name.lastIndexOf(".") + 1).toLowerCase();

const withoutExtension = (name: string): string =>
  name.includes(".") ? name.slice(0, name.lastIndexOf(".")) : name;

function parseQuery(query: string): Query {
  const kinds: string[] = [];
  const subject: string[] = [];
  for (const word of normalize(query).split(" ")) {
    if (Object.hasOwn(KINDS, word)) kinds.push(...KINDS[word]);
    else subject.push(word);
  }
  const words = keywords(subject.join(" ")).filter((w) => !GENERIC.has(w));
  return { words: [...new Set(words)], extensions: new Set(kinds) };
}

const nameWords = ({ name, folder }: DeviceFile): Set<string> =>
  new Set(keywords(`${withoutExtension(name)} ${folder}`));

/** How much of the search is in the name or in one same passage, from 0 to 1. */
function coverage(
  words: readonly string[],
  name: ReadonlySet<string>,
  passage?: Passage,
): number {
  const found = words.filter((w) => name.has(w) || passage?.words.has(w));
  return words.length === 0 ? 0 : found.length / words.length;
}

function bestPassage(
  words: readonly string[],
  passages: readonly Passage[],
): number {
  const none = new Set<string>();
  let best = 0;
  let bestScore = 0;
  passages.forEach((passage, index) => {
    const score = coverage(words, none, passage);
    if (score > bestScore) {
      best = index;
      bestScore = score;
    }
  });
  return best;
}

export function createFileSearch(source: FileSource, now = Date.now) {
  const cache = new Map<string, readonly Passage[]>();
  let cachedPassages = 0;

  async function passagesOf(file: DeviceFile): Promise<readonly Passage[]> {
    const key = `${file.id}:${file.modifiedAt}`;
    const cached = cache.get(key);
    if (cached) return cached;
    // A file that cannot be opened can still be found by its name.
    const passages = await source.readText(file.id, SEARCH_CHARS).then(
      ({ text }) => splitPassages(text),
      () => [],
    );
    cache.set(key, passages);
    cachedPassages += passages.length;
    for (const [oldest, dropped] of cache) {
      if (cachedPassages <= MAX_CACHED_PASSAGES) break;
      cache.delete(oldest);
      cachedPassages -= dropped.length;
    }
    return passages;
  }

  /**
   * Looks at every name, then opens files until the time is over: first the
   * ones whose name matches, then the most recent.
   */
  async function search(
    text: string,
    signal?: AbortSignal,
  ): Promise<FileSearch> {
    const { words, extensions } = parseQuery(text);
    const all = await source.list();
    const files =
      extensions.size > 0
        ? all.filter(({ name }) => extensions.has(extensionOf(name)))
        : all;
    if (words.length === 0) {
      const matches = files
        .slice(0, MAX_MATCHES)
        .map((file) => ({ file, excerpt: "" }));
      return { matches, opened: 0, total: files.length };
    }

    const candidates = files
      .map((file) => {
        const name = nameWords(file);
        const byName = coverage(words, name);
        return { file, name, byName, score: byName, excerpt: "" };
      })
      .sort((a, b) => b.byName - a.byName);

    const deadline = now() + SEARCH_MS;
    let next = 0;
    let opened = 0;
    let complete = 0;
    let isOver = false;
    const openFiles = async () => {
      while (
        !isOver &&
        next < candidates.length &&
        complete < MAX_MATCHES &&
        now() < deadline &&
        !signal?.aborted
      ) {
        const candidate = candidates[next++];
        const passages = await passagesOf(candidate.file);
        // What arrives after the answer must not change it.
        if (isOver) return;
        opened++;
        const passage = passages[bestPassage(words, passages)];
        if (!passage) continue;
        candidate.score = coverage(words, candidate.name, passage);
        candidate.excerpt = passage.text;
        if (candidate.score === 1) complete++;
      }
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One slow file must not hold the answer.
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, SEARCH_MS);
    });
    await Promise.race([
      Promise.all(Array.from({ length: FILES_AT_ONCE }, openFiles)),
      timeout,
    ]);
    clearTimeout(timer);
    isOver = true;

    const matches = candidates
      .filter(({ score }) => score >= MIN_COVERAGE)
      .sort((a, b) => b.score - a.score || b.byName - a.byName)
      .slice(0, MAX_MATCHES)
      .map(({ file, excerpt }) => ({ file, excerpt }));
    return { matches, opened, total: files.length };
  }

  /** The model repeats names with small mistakes, so the closest one counts. */
  async function findByName(name: string): Promise<DeviceFile | null> {
    const files = await source.list();
    const exact = files.find((file) => file.name === name);
    if (exact) return exact;
    const wanted = normalize(name);
    const same = files.find(
      (file) =>
        normalize(file.name) === wanted ||
        normalize(withoutExtension(file.name)) === wanted,
    );
    if (same) return same;

    const words = [...new Set(keywords(withoutExtension(name)))];
    let closest: DeviceFile | null = null;
    let score = MIN_COVERAGE;
    for (const file of files) {
      const candidate = coverage(words, nameWords(file));
      if (candidate > score) {
        closest = file;
        score = candidate;
      }
    }
    return closest;
  }

  /**
   * One part of a file, small enough for the context of the model: the one
   * about a subject, or the one with that number. Null if there is no such file.
   */
  async function read(
    name: string,
    { about = "", part = 1 }: { about?: string; part?: number } = {},
  ): Promise<FilePart | null> {
    const file = await findByName(name);
    if (!file) return null;
    const { text, truncated } = await source.readText(file.id, READ_CHARS);
    const passages = splitPassages(text);
    const parts = Math.ceil(passages.length / PARTS_PASSAGES);
    const { words } = parseQuery(about);
    const wanted =
      words.length > 0
        ? Math.floor(bestPassage(words, passages) / PARTS_PASSAGES) + 1
        : Math.min(Math.max(1, Math.trunc(part) || 1), Math.max(1, parts));
    const start = (wanted - 1) * PARTS_PASSAGES;
    return {
      file,
      text: passages
        .slice(start, start + PARTS_PASSAGES)
        .map((passage) => passage.text)
        .join("\n"),
      part: wanted,
      parts,
      truncated,
    };
  }

  return { search, read };
}
