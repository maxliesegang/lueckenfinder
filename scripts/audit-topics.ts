// Audits the shipped topic catalog (presets/topics.json) against the rules a
// human topic review used to run by hand: deprecated tags in the wrong half,
// a relaxed pass that cannot rescue anything, `tagMapping.fixed` contradicting
// the branches, and exclusions that leave synonym values through. Runs
// offline, on every `npm run verify`, so a new or edited topic is checked at
// authoring time.
//
// With --probe the script also replays the app's comparison for every shipped
// dataset: cached official data, one Overpass request per topic (shared where
// two datasets ask the same question), then the four result buckets. That is
// what detects the drift the static rules cannot see — a tagging scheme
// migrating away from the topic, or a topic quietly matching nothing. The
// probe needs the network, reports failures as rows rather than exit codes,
// and prints a markdown table so the monthly refresh workflow can drop it
// into its step summary and pull request body:
//
//   npm run audit:topics                 static rules only
//   npm run audit:topics -- --probe      static rules + live Overpass probe
//   npm run audit:topics -- --probe --city=karlsruhe    one city only

import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadBoundary } from "../src/boundary";
import { datasetsFromPack } from "../src/city-pack";
import { compareDataset, createComparisonResponseCache } from "../src/comparison";
import { datasetMatchRadiusM } from "../src/constraints";
import { OFFICIAL_TRUNCATED } from "../src/errors";
import type { BBox } from "../src/geo";
import {
  detectTruncation,
  formatTruncation,
  loadOfficial,
  type OfficialData,
  type OfficialTruncation,
  parseOfficialGeoJson,
} from "../src/official";
import { type OverpassOptions, runOverpass } from "../src/overpass";
import { PRESET_PACKS } from "../src/presets";
import { OSM_TOPICS } from "../src/topics";
import type { Dataset } from "../src/types";
import { cacheFilePath, parseCityFilters, selectPacks } from "./preset-cache";
import { formatTopGaps, probeMetrics, probeSignals } from "./probe-metrics";
import {
  type AuditFinding,
  auditTopics,
  parseTopicAuditManifest,
  type TopicAuditManifest,
} from "./topic-audit";
import rawManifest from "./topic-audit-data.json";

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, "..", "public", "presets-data");

/**
 * Identifies the probe to Overpass, as its usage policy asks and as its
 * endpoints require: a generic Node agent is turned away.
 */
const PROBE_USER_AGENT = "lueckenfinder-topic-probe/1.0";

function probeOverpass(query: string, bbox: BBox, options?: OverpassOptions) {
  return runOverpass(query, bbox, { ...options, userAgent: PROBE_USER_AGENT });
}

async function main(): Promise<void> {
  const manifest = parseTopicAuditManifest(rawManifest);
  if (!manifest) {
    throw new TypeError("scripts/topic-audit-data.json is not a valid audit manifest");
  }

  runStaticAudit(manifest);
  if (process.argv.includes("--probe")) {
    await probeShippedDatasets(parseCityFilters(process.argv));
  }
}

function runStaticAudit(manifest: TopicAuditManifest): void {
  const findings = auditTopics(OSM_TOPICS, manifest);
  for (const finding of findings) {
    console.log(`${label(finding)} ${finding.topicId}: ${finding.message}`);
  }
  const count = (severity: AuditFinding["severity"]) =>
    findings.filter((finding) => finding.severity === severity).length;
  console.log(
    `\n${OSM_TOPICS.size} topics checked: ${count("error")} error(s), ` +
      `${count("warning")} warning(s), ${count("note")} note(s).`,
  );
  if (count("error") > 0) {
    throw new Error("Topic audit found errors; see the lines above.");
  }
}

function label(finding: AuditFinding): string {
  switch (finding.severity) {
    case "error":
      return "ERROR";
    case "warning":
      return "WARN ";
    case "note":
      return "note ";
  }
}

/**
 * Probe every shipped dataset, city by city. One response cache per city
 * mirrors the app, so the four recycling datasets still share their relaxed
 * Overpass request. A dataset that cannot be compared (dead portal, emptied
 * cache, Overpass outage) becomes a failed row and a note — never a non-zero
 * exit, because a probe outage must not block the cache refresh around it.
 */
async function probeShippedDatasets(cityIds: readonly string[]): Promise<void> {
  const { packs, unknownCityIds } = selectPacks(PRESET_PACKS, cityIds);
  if (unknownCityIds.length > 0) {
    throw new Error(
      `Unknown --city value(s): ${unknownCityIds.join(", ")}. ` +
        `Available: ${PRESET_PACKS.map((pack) => pack.city.id).join(", ")}`,
    );
  }
  if (packs.length === 0) {
    throw new Error("No city packs to probe.");
  }

  let probed = 0;
  let failed = 0;
  const sections: string[] = [];

  for (const pack of packs) {
    console.log(`\n${pack.city.name} (${pack.datasets.length} datasets)`);
    const cache = createComparisonResponseCache();
    const truncations = new Map<string, OfficialTruncation>();
    const loadOfficial = loadOfficialFromCache(cacheDir, truncations);
    const rows: string[] = [];
    const qualityRows: string[] = [];
    const notes: string[] = [];
    const signals: string[] = [];

    for (const dataset of datasetsFromPack(pack)) {
      try {
        const outcome = await compareDataset(dataset, datasetMatchRadiusM(dataset), {
          cache,
          boundaryRelationId: pack.city.osmRelationId,
          dependencies: {
            loadOfficial,
            runOverpass: probeOverpass,
            loadBoundary: (relationId, options) =>
              loadBoundary(relationId, { ...options, userAgent: PROBE_USER_AGENT }),
          },
        });
        probed += 1;
        for (const warning of outcome.warnings) {
          const truncation =
            warning === OFFICIAL_TRUNCATED ? truncations.get(dataset.id) : undefined;
          const detail = truncation ? ` (${formatTruncation(truncation)})` : "";
          notes.push(`- \`${dataset.id}\`: ${warning}${detail}`);
        }
        const { matched, needsTagging, valueConflicts, missingInOsm, onlyInOsm } =
          outcome.result;
        console.log(
          `  OK ${dataset.id}: official ${outcome.officialCount}, matched ` +
            `${matched.length}, needs tags ${needsTagging.length}, values differ ` +
            `${valueConflicts.length}, missing ` +
            `${missingInOsm.length}, only in OSM ${onlyInOsm.length}`,
        );
        rows.push(
          [
            `\`${dataset.id}\``,
            dataset.topic ?? "—",
            outcome.officialCount,
            matched.length,
            needsTagging.length,
            valueConflicts.length,
            missingInOsm.length,
            onlyInOsm.length,
          ].join(" | "),
        );

        const metrics = probeMetrics(outcome.result);
        const { claimed, beyondRadius, criteria, none } = metrics.nearest;
        qualityRows.push(
          [
            `\`${dataset.id}\``,
            datasetMatchRadiusM(dataset),
            metrics.distantPairs,
            outcome.outsideBoundary,
            `${claimed} / ${beyondRadius} / ${criteria} / ${none}`,
            formatTopGaps(metrics.gaps),
          ].join(" | "),
        );
        for (const signal of probeSignals(dataset, metrics)) {
          console.warn(`  SIGNAL ${signal.datasetId}: ${signal.message}`);
          signals.push(`- \`${signal.datasetId}\`: ${signal.message}`);
        }
      } catch (error) {
        failed += 1;
        const message = errorMessage(error);
        console.warn(`  FAILED ${dataset.id}: ${message}`);
        notes.push(`- \`${dataset.id}\`: probe failed — ${message}`);
        rows.push(
          `\`${dataset.id}\` | ${dataset.topic ?? "—"} | — | — | — | — | — | —`,
        );
      }
    }

    sections.push(
      [
        `### ${pack.city.name}`,
        "",
        "| dataset | topic | official | matched | needs tags | values differ | missing | only in OSM |",
        "|---|---|---:|---:|---:|---:|---:|---:|",
        ...rows,
        "",
        "Why results may be off: pairs flagged as far apart; OSM-only objects " +
          "dropped for lying outside the city boundary; for each record " +
          "missing from OSM, whether its nearest OSM object is paired with another " +
          "record, beyond the radius, within it but outside the criteria, or absent; " +
          "and the most frequent tag gaps (≠ differing value, + missing tag).",
        "",
        "| dataset | radius (m) | distant pairs | OSM-only outside city | nearest: paired / beyond / criteria / none | top gaps |",
        "|---|---:|---:|---:|---|---|",
        ...qualityRows,
        ...(signals.length > 0 ? ["", "**Signals**", "", ...signals] : []),
        ...(notes.length > 0 ? ["", "**Notes**", "", ...notes] : []),
      ].join("\n"),
    );
  }

  console.log(
    `\nProbed ${probed}/${probed + failed} shipped datasets across ` +
      `${packs.length} ${packs.length === 1 ? "city" : "cities"}.`,
  );
  console.log("\n<!-- probe:markdown -->");
  console.log(sections.join("\n\n"));
}

/** Official data from the build-time cache, falling back to the live URL. */
function loadOfficialFromCache(
  directory: string,
  truncations: Map<string, OfficialTruncation>,
): typeof loadOfficial {
  return async (dataset, options) => {
    const cached = await tryLoadCached(directory, truncations, dataset);
    return cached ?? loadOfficial(dataset, options);
  };
}

async function tryLoadCached(
  directory: string,
  truncations: Map<string, OfficialTruncation>,
  dataset: Dataset,
): Promise<OfficialData | null> {
  if (dataset.source !== "preset" || dataset.cityId === undefined) return null;
  try {
    const json: unknown = JSON.parse(
      await readFile(
        join(directory, cacheFilePath(dataset.cityId, dataset.id)),
        "utf8",
      ),
    );
    const data: OfficialData = {
      points: parseOfficialGeoJson(json),
      truncation: detectTruncation(json),
      provenance: { kind: "unknown" },
    };
    if (data.truncation) truncations.set(dataset.id, data.truncation);
    return data;
  } catch {
    // A missing or corrupt cache falls through to the live URL, which is what
    // the app-side `loadOfficial` would have done.
    return null;
  }
}

function errorMessage(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (!("cause" in error) || error.cause === undefined) return error.message;
  return `${error.message}: ${errorMessage(error.cause)}`;
}

await main();
