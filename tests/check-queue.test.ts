import assert from "node:assert/strict";
import test from "node:test";
import { createCheckQueue } from "../src/check-queue";

function setup() {
  const log: string[] = [];
  const finish = new Map<string, () => void>();
  let remaining = 0;
  const queue = createCheckQueue<{ id: string }>({
    run: ({ id }, signal) => {
      log.push(`start ${id}`);
      return new Promise((resolve) => {
        finish.set(id, resolve);
        signal.addEventListener("abort", () => {
          log.push(`abort ${id}`);
          resolve();
        });
      });
    },
    onDropped: ({ id }) => log.push(`drop ${id}`),
    onBatchChange: (count) => {
      remaining = count;
    },
  });
  return {
    queue,
    log,
    remaining: () => remaining,
    async done(id: string) {
      finish.get(id)?.();
      await new Promise((resolve) => setImmediate(resolve));
    },
  };
}

const jobs = (...ids: string[]) => ids.map((id) => ({ id }));

test("a batch runs one job at a time", async () => {
  const { queue, log, remaining, done } = setup();
  queue.enqueue(jobs("a", "b"));
  assert.deepEqual(log, ["start a"]);
  assert.equal(remaining(), 2);
  await done("a");
  assert.deepEqual(log, ["start a", "start b"]);
  await done("b");
  assert.equal(remaining(), 0);
});

test("an opened dataset interrupts the batch, which then resumes", async () => {
  const { queue, log, remaining, done } = setup();
  queue.enqueue(jobs("a", "b"));
  queue.runNow({ id: "x" });
  assert.deepEqual(log, ["start a", "abort a", "drop a", "start x"]);
  assert.equal(remaining(), 2);
  await done("x");
  assert.equal(log.at(-1), "start a");
  await done("a");
  assert.equal(log.at(-1), "start b");
});

test("opening a waiting dataset does not run it twice", async () => {
  const { queue, log, done } = setup();
  queue.enqueue(jobs("a", "b"));
  queue.runNow({ id: "b" });
  await done("b");
  await done("a");
  assert.equal(log.filter((entry) => entry === "start b").length, 1);
});

test("cancelling stops the batch but not a dataset the user opened", async () => {
  const { queue, log, remaining, done } = setup();
  queue.enqueue(jobs("a", "b"));
  queue.cancelBatch();
  assert.deepEqual(log, ["start a", "abort a", "drop a"]);
  assert.equal(remaining(), 0);

  queue.runNow({ id: "x" });
  queue.enqueue(jobs("a"));
  queue.cancelBatch();
  await done("x");
  assert.equal(log.at(-1), "start x");
});
