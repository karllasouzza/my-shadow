/** A document in the shared storage of the phone. */
export interface DeviceFile {
  readonly id: string;
  readonly name: string;
  /** Path inside the storage, without the name. */
  readonly folder: string;
  readonly modifiedAt: number;
}

export interface FileText {
  readonly text: string;
  /** The file goes on past what was read. */
  readonly truncated: boolean;
}

/**
 * Where files come from. Search and reading only know this contract, so the
 * whole storage can be replaced by folders the person picks.
 */
export interface FileSource {
  /** Readable documents, the most recent first. */
  list(): Promise<DeviceFile[]>;
  /** After `maxMs`, gives what it already read. */
  readText(id: string, maxChars: number, maxMs: number): Promise<FileText>;
}
