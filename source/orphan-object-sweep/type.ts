/** Where to sweep, from when, and how to know an object has a row. */
export interface OrphanObjectSweep {
  /** The prefix swept (an application's area under one branch: `fileAreaPrefix`). */
  prefix: string;
  /** Now, in milliseconds. */
  now: number;
  /** How old an object must be to go, in milliseconds (a day by default: an upload being saved gets its row first). */
  maximumAge?: number;
  /** Which of these keys belong to a row (the rest go). */
  readKnownKeys(keys: string[]): Promise<Set<string>>;
}
