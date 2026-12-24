/** expo-file-system over a real temporary folder. */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const cacheRoot = fs.mkdtempSync(path.join(os.tmpdir(), "my-shadow-"));
export const disk = { free: 10 * 1024 ** 3 };

const join = (parts: (string | Entry)[]) =>
  path.join(
    ...parts.map((p) =>
      typeof p === "string" ? p.replace("file://", "") : p.path,
    ),
  );

class Entry {
  path: string;
  constructor(...parts: (string | Entry)[]) {
    this.path = join(parts);
  }
  get uri() {
    return `file://${encodeURI(this.path)}`;
  }
  get name() {
    return path.basename(this.path);
  }
  get exists() {
    return fs.existsSync(this.path);
  }
  delete() {
    fs.rmSync(this.path, { recursive: true });
  }
  copy(destination: Entry) {
    fs.copyFileSync(this.path, destination.path);
  }
  move(destination: Entry) {
    fs.renameSync(this.path, destination.path);
    this.path = destination.path;
  }
}

export class File extends Entry {
  /** Lets a test pretend a file is large. */
  static sizes = new Map<string, number>();
  get size() {
    return File.sizes.get(this.path) ?? fs.statSync(this.path).size;
  }
  get modificationTime() {
    return fs.statSync(this.path).mtimeMs;
  }
}

export class Directory extends Entry {
  create() {
    fs.mkdirSync(this.path, { recursive: true });
  }
  list(): (File | Directory)[] {
    return fs
      .readdirSync(this.path, { withFileTypes: true })
      .map((entry) =>
        entry.isDirectory()
          ? new Directory(this, entry.name)
          : new File(this, entry.name),
      );
  }
}

export const Paths = {
  get cache() {
    return new Directory(cacheRoot);
  },
  get document() {
    return new Directory(cacheRoot, "documents");
  },
  get availableDiskSpace() {
    return disk.free;
  },
};
