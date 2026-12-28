import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { replaceStoredPayload } from "../src/stored-list";

const KEY = "lueckenfinder:test";
const storage = new Map<string, string>();
let refuseBackup = false;

const entriesOf = (payload: unknown) => (Array.isArray(payload) ? payload : null);
const backups = () =>
  [...storage].filter(([key]) => key.startsWith(`${KEY}:backup:`)).map(([, v]) => v);

beforeEach(() => {
  storage.clear();
  refuseBackup = false;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => {
        if (refuseBackup && key !== KEY) throw new Error("quota exceeded");
        storage.set(key, value);
      },
    },
  });
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "localStorage");
});

test("a readable or absent payload is replaced without a backup", () => {
  replaceStoredPayload(KEY, "[1]", entriesOf);
  replaceStoredPayload(KEY, "[2]", entriesOf);
  assert.equal(storage.get(KEY), "[2]");
  assert.deepEqual(backups(), []);
});

test("a payload that cannot be read is backed up before it is replaced", () => {
  for (const unreadable of ["{damaged", '{"version":2}']) {
    storage.clear();
    storage.set(KEY, unreadable);
    replaceStoredPayload(KEY, "[1]", entriesOf);
    assert.equal(storage.get(KEY), "[1]");
    assert.deepEqual(backups(), [unreadable]);
  }
});

test("an unreadable payload stays in place when it cannot be backed up", () => {
  storage.set(KEY, "{damaged");
  refuseBackup = true;
  assert.throws(() => replaceStoredPayload(KEY, "[1]", entriesOf), /quota/);
  assert.equal(storage.get(KEY), "{damaged");
});
