/**
 * Reading and rewriting the lists the app keeps in `localStorage`, without
 * losing what this version of the app cannot read.
 *
 * Every save rewrites the whole list, so an entry that was merely skipped on
 * load would be erased by the next unrelated save. Entries that do not
 * validate are therefore written back untouched, and a payload that cannot be
 * read at all — damaged JSON, or a version written by a newer app — is copied
 * to a backup key before it is replaced.
 */

export interface StoredList<T> {
  /** Entries that validated, in stored order. */
  items: T[];
  /** Entries that did not, exactly as stored, to be passed back on save. */
  unreadable: unknown[];
}

/** The entries in a decoded payload, or null when its format is unknown. */
export type EntriesOf = (payload: unknown) => unknown[] | null;

export function partitionEntries<T>(
  entries: readonly unknown[],
  parse: (entry: unknown) => T | null,
): StoredList<T> {
  const list: StoredList<T> = { items: [], unreadable: [] };
  for (const entry of entries) {
    const item = parse(entry);
    if (item === null) list.unreadable.push(entry);
    else list.items.push(item);
  }
  return list;
}

/** Entries of a raw stored string, or null when it cannot be read at all. */
export function decodeEntries(raw: string, entriesOf: EntriesOf): unknown[] | null {
  try {
    return entriesOf(JSON.parse(raw));
  } catch {
    return null;
  }
}

/**
 * Replace a stored payload. Throws when storage refuses, and in particular
 * leaves an unreadable payload in place if it could not be backed up first.
 */
export function replaceStoredPayload(
  key: string,
  payload: string,
  entriesOf: EntriesOf,
): void {
  let current: string | null = null;
  try {
    current = localStorage.getItem(key);
  } catch {
    // Storage that cannot be read holds nothing the app could preserve.
  }
  if (current && decodeEntries(current, entriesOf) === null) {
    localStorage.setItem(`${key}:backup:${new Date().toISOString()}`, current);
  }
  localStorage.setItem(key, payload);
}
