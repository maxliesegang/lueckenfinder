export interface CheckJob {
  id: string;
}

export interface CheckQueue<Job extends CheckJob> {
  /** Run a job now, ahead of the batch and in place of whatever is running. */
  runNow: (job: Job) => void;
  /** Append jobs to work through one after another. */
  enqueue: (jobs: readonly Job[]) => void;
  /** Drop waiting batch jobs and stop the running one if it belongs to them. */
  cancelBatch: () => void;
  dispose: () => void;
}

interface CheckQueueOptions<Job extends CheckJob> {
  /** Must not reject; failures are the runner's to record. */
  run: (job: Job, signal: AbortSignal) => Promise<void>;
  /** The job stopped, or was dropped, before it produced anything. */
  onDropped: (job: Job) => void;
  onBatchChange: (remaining: number) => void;
}

/**
 * Runs comparisons strictly one at a time, because public Overpass servers
 * allow only a couple of requests per visitor. Opening a dataset must not wait
 * for a running batch, though: it interrupts the batch, which then resumes.
 */
export function createCheckQueue<Job extends CheckJob>({
  run,
  onDropped,
  onBatchChange,
}: CheckQueueOptions<Job>): CheckQueue<Job> {
  let batch: Job[] = [];
  let urgent: Job | undefined;
  let active: { job: Job; batch: boolean; controller: AbortController } | undefined;

  function reportBatch(): void {
    onBatchChange(batch.length + (active?.batch ? 1 : 0));
  }

  function pump(): void {
    if (active) return;
    const fromBatch = urgent === undefined;
    const job = urgent ?? batch.shift();
    urgent = undefined;
    if (!job) {
      reportBatch();
      return;
    }
    const current = { job, batch: fromBatch, controller: new AbortController() };
    active = current;
    reportBatch();
    void run(job, current.controller.signal).finally(() => {
      // An interrupted job was already replaced by its successor.
      if (active !== current) return;
      active = undefined;
      pump();
    });
  }

  function stopActive(): void {
    active?.controller.abort();
    active = undefined;
  }

  return {
    runNow(job) {
      const interrupted = active;
      batch = batch.filter((entry) => entry.id !== job.id);
      stopActive();
      if (interrupted && interrupted.job.id !== job.id) {
        if (interrupted.batch) batch.unshift(interrupted.job);
        onDropped(interrupted.job);
      }
      urgent = job;
      pump();
    },
    enqueue(jobs) {
      const known = new Set(batch.map((entry) => entry.id));
      if (active) known.add(active.job.id);
      batch.push(...jobs.filter((job) => !known.has(job.id)));
      pump();
      reportBatch();
    },
    cancelBatch() {
      batch = [];
      if (active?.batch) {
        const { job } = active;
        stopActive();
        onDropped(job);
      }
      pump();
    },
    dispose() {
      batch = [];
      urgent = undefined;
      stopActive();
    },
  };
}
