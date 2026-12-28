import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type CheckQueue, createCheckQueue } from "../check-queue";
import {
  type CheckSummaries,
  countBuckets,
  loadCheckSummaries,
  saveCheckSummaries,
} from "../check-summaries";
import {
  type ComparisonOutcome,
  type ComparisonStage,
  compareDataset,
  createComparisonResponseCache,
} from "../comparison";
import { datasetMatchRadiusM } from "../constraints";
import { buildFindings, type Finding } from "../findings";
import type { CityDefinition, Dataset } from "../types";

/** One dataset's comparison in this session. */
export interface Check {
  running: boolean;
  /** What a running comparison is waiting for. */
  stage?: ComparisonStage;
  /** The latest result; kept on screen while a rerun is under way. */
  outcome?: ComparisonOutcome;
  findings?: Finding[];
  /** Radius of `outcome`, or of the first run while there is none. */
  matchRadiusM: number;
  error?: unknown;
}

export interface RunOptions {
  matchRadiusM?: number;
  /** Bypass cached Overpass responses, e.g. to see a fix just made in OSM. */
  refreshOsm?: boolean;
}

export interface Checks {
  checks: Readonly<Record<string, Check>>;
  /** Counts of the last comparison per dataset, including earlier visits. */
  summaries: CheckSummaries;
  run: (dataset: Dataset, options?: RunOptions) => void;
  /** Compare one after another, with `refreshOsm` from fresh OSM data. */
  runAll: (datasets: readonly Dataset[], refreshOsm?: boolean) => void;
  cancelAll: () => void;
  /** Batch datasets still to do, including the running one. */
  remaining: number;
}

interface Job extends Required<RunOptions> {
  id: string;
  dataset: Dataset;
}

/** Owns every dataset comparison of the session and their order. */
export function useChecks(cities: readonly CityDefinition[]): Checks {
  const [cache] = useState(createComparisonResponseCache);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [summaries, setSummaries] = useState<CheckSummaries>(loadCheckSummaries);
  const [remaining, setRemaining] = useState(0);
  const citiesRef = useRef(cities);
  citiesRef.current = cities;

  const [queue] = useState<CheckQueue<Job>>(() =>
    createCheckQueue<Job>({ run: runJob, onDropped, onBatchChange: setRemaining }),
  );
  useEffect(() => () => queue.dispose(), [queue]);

  function patch(id: string, change: (previous: Check | undefined) => Check): void {
    setChecks((current) => ({ ...current, [id]: change(current[id]) }));
  }

  function onDropped({ id, matchRadiusM }: Job): void {
    patch(id, (previous) => ({ matchRadiusM, ...previous, running: false }));
  }

  async function runJob(job: Job, signal: AbortSignal): Promise<void> {
    const { id, dataset, matchRadiusM, refreshOsm } = job;
    patch(id, (previous) => ({
      matchRadiusM,
      ...previous,
      running: true,
      stage: undefined,
      error: undefined,
    }));
    try {
      const outcome = await compareDataset(dataset, matchRadiusM, {
        cache,
        refreshOsm,
        // Only a dataset that belongs to a city is clipped to it; a custom
        // dataset is shown in every city and may lie in none of them.
        boundaryRelationId: citiesRef.current.find((city) => city.id === dataset.cityId)
          ?.osmRelationId,
        signal,
        onStage: (stage) => {
          if (signal.aborted) return;
          patch(id, (previous) => ({
            matchRadiusM,
            ...previous,
            running: true,
            stage,
          }));
        },
      });
      if (signal.aborted) return;
      patch(id, () => ({
        running: false,
        outcome,
        findings: buildFindings(outcome.result),
        matchRadiusM,
      }));
      // A trial with another radius must not pass for the dataset's own result.
      if (matchRadiusM === datasetMatchRadiusM(dataset)) {
        setSummaries((current) => ({
          ...current,
          [id]: {
            counts: countBuckets(outcome.result),
            checkedAt: new Date().toISOString(),
          },
        }));
      }
    } catch (error) {
      if (signal.aborted) return;
      patch(id, (previous) => ({ matchRadiusM, ...previous, running: false, error }));
    }
  }

  const initialSummaries = useRef(summaries);
  useEffect(() => {
    if (summaries !== initialSummaries.current) saveCheckSummaries(summaries);
  }, [summaries]);

  const run = useCallback(
    (dataset: Dataset, options: RunOptions = {}) => {
      queue.runNow(createJob(dataset, options));
    },
    [queue],
  );
  const runAll = useCallback(
    (datasets: readonly Dataset[], refreshOsm = false) => {
      // Emptied once rather than bypassed per job, so datasets that ask OSM the
      // same question still share one fresh response.
      if (refreshOsm) cache.osm.clear();
      queue.enqueue(datasets.map((dataset) => createJob(dataset)));
    },
    [cache, queue],
  );

  return useMemo(
    () => ({
      checks,
      summaries,
      run,
      runAll,
      cancelAll: queue.cancelBatch,
      remaining,
    }),
    [checks, summaries, run, runAll, queue, remaining],
  );
}

function createJob(dataset: Dataset, options: RunOptions = {}): Job {
  return {
    id: dataset.id,
    dataset,
    matchRadiusM: options.matchRadiusM ?? datasetMatchRadiusM(dataset),
    refreshOsm: options.refreshOsm ?? false,
  };
}
