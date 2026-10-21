// Pure rules for the topic audit. Kept separate from audit-topics.ts so the
// checks can be tested without touching the network, the disk, or the shipped
// catalog.
//
// Topics are the shared vocabulary every city pack points at, so a selector
// that has drifted from current OSM tagging practice drifts every city at
// once. The checks below are the ones a human topic review ran by hand,
// stated precisely enough for CI to run them on every pull request:
//
//   1. deprecated-tag     a deprecated tag must not appear in a strict
//                         selector or in `tagMapping.fixed`. The relaxed half
//                         is exactly where it belongs: that is how objects
//                         tagged the outdated way are found and retagged.
//   2. broad-relation     the relaxed pass must earn its keep. Warn when it
//                         matches nothing the strict pass does not already
//                         cover, and note when the two cannot share one
//                         Overpass request.
//   3. fixed-partial      `tagMapping.fixed` must not put back a tag that
//                         only some `anyOf` branches require — objects
//                         satisfying a different branch would be told to add
//                         a tag they do not need.
//   4. exclude-synonyms   exclusions are usually plural. Warn when a list
//                         covers part of a known synonym group and leaves
//                         values that would silently slip through.
//
// The facts the rules compare against (which tags are deprecated, which
// values are synonyms) live in `topic-audit-data.json`, next to the CLI, with
// a wiki link and a checked date per entry so refreshing them is itself a
// reviewable change.

import type { OsmCriteria } from "../src/dataset-criteria";
import type { OsmSelector, OsmTagFilter } from "../src/osm-selector";
import { selectorIsSubsetOf } from "../src/osm-selector";
import { httpUrl, isRecord, nonEmptyString } from "../src/validation";

/** A tag known to be deprecated, with the date its status was last checked. */
export interface DeprecatedTag {
  key: string;
  /** The deprecated value, or undefined when the whole key is outdated. */
  value?: string;
  note: string;
  wiki: string;
  checkedOn: string;
}

/**
 * Values that only exclude together: listing one of them rules out that value
 * alone and lets its synonyms through.
 */
export interface SynonymGroup {
  key: string;
  values: string[];
  note: string;
}

export interface TopicAuditManifest {
  deprecated: DeprecatedTag[];
  synonyms: SynonymGroup[];
}

export function parseTopicAuditManifest(value: unknown): TopicAuditManifest | null {
  if (!isRecord(value)) return null;
  const deprecated = parseDeprecated(value.deprecated);
  const synonyms = parseSynonyms(value.synonyms);
  if (deprecated === null || synonyms === null) return null;
  return { deprecated, synonyms };
}

function parseDeprecated(value: unknown): DeprecatedTag[] | null {
  if (!Array.isArray(value)) return null;
  const entries: DeprecatedTag[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) return null;
    const key = nonEmptyString(raw.key);
    const note = nonEmptyString(raw.note);
    const wiki = httpUrl(raw.wiki);
    const checkedOn = nonEmptyString(raw.checkedOn);
    if (
      key === null ||
      note === null ||
      wiki === null ||
      checkedOn === null ||
      !CHECKED_ON.test(checkedOn)
    ) {
      return null;
    }
    const entry: DeprecatedTag = { key, note, wiki, checkedOn };
    if (raw.value !== undefined) {
      const tagValue = nonEmptyString(raw.value);
      if (tagValue === null) return null;
      entry.value = tagValue;
    }
    entries.push(entry);
  }
  return entries;
}

function parseSynonyms(value: unknown): SynonymGroup[] | null {
  if (!Array.isArray(value)) return null;
  const entries: SynonymGroup[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) return null;
    const key = nonEmptyString(raw.key);
    const note = nonEmptyString(raw.note);
    if (key === null || note === null || !Array.isArray(raw.values)) return null;
    const values: string[] = [];
    for (const entry of raw.values) {
      const tagValue = nonEmptyString(entry);
      if (tagValue === null) return null;
      values.push(tagValue);
    }
    if (values.length === 0) return null;
    entries.push({ key, values, note });
  }
  return entries;
}

/** The date formats `checkedOn` accepts; anything else fails the parse. */
const CHECKED_ON = /^\d{4}-\d{2}-\d{2}$/;

export type Severity = "error" | "warning" | "note";

export interface AuditFinding {
  topicId: string;
  rule: string;
  severity: Severity;
  message: string;
}

export function auditTopics(
  topics: ReadonlyMap<string, OsmCriteria>,
  manifest: TopicAuditManifest,
): AuditFinding[] {
  return [...topics.entries()].flatMap(([topicId, criteria]) =>
    auditTopic(topicId, criteria, manifest),
  );
}

export function auditTopic(
  topicId: string,
  criteria: OsmCriteria,
  manifest: TopicAuditManifest,
): AuditFinding[] {
  const findings: AuditFinding[] = [];
  checkDeprecatedTags(topicId, criteria, manifest, findings);
  checkBroadRelation(topicId, criteria, findings);
  checkFixedTags(topicId, criteria, findings);
  checkExcludeSynonyms(topicId, criteria, manifest, findings);
  return findings;
}

/** A selector checks as its own conditions plus every `anyOf` branch. */
function selectorFilters(selector: OsmSelector): OsmTagFilter[] {
  return [selector, ...(selector.anyOf ?? [])];
}

function checkDeprecatedTags(
  topicId: string,
  criteria: OsmCriteria,
  manifest: TopicAuditManifest,
  findings: AuditFinding[],
): void {
  // Raw `overpassQuery` strings have no structure to inspect; keeping the
  // selector form is what keeps the query and its expectations checkable.
  if (criteria.osmSelector === undefined) return;
  const strict = selectorFilters(criteria.osmSelector);

  for (const entry of manifest.deprecated) {
    const label =
      entry.value === undefined ? `"${entry.key}"` : `"${entry.key}"="${entry.value}"`;
    if (strict.some((filter) => usesDeprecated(filter, entry))) {
      findings.push({
        topicId,
        rule: "deprecated-tag",
        severity: "error",
        message:
          `strict criteria use the deprecated tag ${label}; ` +
          "it belongs in the relaxed half (broadSelector), which is where " +
          `outdated tagging gets found and retagged. ${entry.note} ${entry.wiki}`,
      });
    }
    const fixed = criteria.tagMapping?.fixed;
    if (fixed !== undefined && fixedUses(fixed, entry)) {
      findings.push({
        topicId,
        rule: "deprecated-tag",
        severity: "error",
        message:
          `tagMapping.fixed expects the deprecated tag ${label}; expected ` +
          `tags must use the current scheme. ${entry.note} ${entry.wiki}`,
      });
    }
  }
}

/** Whether a deprecated tag appears as a requirement in `filter`. */
function usesDeprecated(filter: OsmTagFilter, entry: DeprecatedTag): boolean {
  const exact = filter.tags?.[entry.key];
  if (exact !== undefined && (entry.value === undefined || exact === entry.value)) {
    return true;
  }
  const anyValue = filter.anyValue?.[entry.key];
  if (
    anyValue !== undefined &&
    (entry.value === undefined || anyValue.includes(entry.value))
  ) {
    return true;
  }
  // Excluding or awaiting a deprecated value's key is fine; only a deprecated
  // *value* is specific enough to trip on `anyValue`. A whole deprecated key
  // is flagged wherever it is demanded.
  return entry.value === undefined && filter.present?.includes(entry.key) === true;
}

function fixedUses(fixed: Record<string, string>, entry: DeprecatedTag): boolean {
  const value = fixed[entry.key];
  return value !== undefined && (entry.value === undefined || value === entry.value);
}

function checkBroadRelation(
  topicId: string,
  criteria: OsmCriteria,
  findings: AuditFinding[],
): void {
  const { osmSelector, broadSelector, broadMatchQuery } = criteria;
  if (!broadSelector && !broadMatchQuery) {
    findings.push({
      topicId,
      rule: "broad-missing",
      severity: "note",
      message:
        "no relaxed pass: an OSM object tagged for the same thing in a " +
        "slightly different scheme surfaces as missing from OSM rather than " +
        "as needing tags. Deliberate for topics whose strict tags are " +
        "unambiguous; otherwise pair the selector with a broadSelector.",
    });
    return;
  }
  // Raw QL halves have no structure to compare, and a broad without a strict
  // selector has nothing to be relaxed against.
  if (osmSelector === undefined || broadSelector === undefined) return;

  if (selectorIsSubsetOf(broadSelector, osmSelector)) {
    findings.push({
      topicId,
      rule: "broad-redundant",
      severity: "warning",
      message:
        "the relaxed pass matches nothing the strict pass does not already " +
        "match, so no object is ever rescued into needs-tagging; state broader " +
        "criteria or drop the broadSelector.",
    });
  } else if (!selectorIsSubsetOf(osmSelector, broadSelector)) {
    findings.push({
      topicId,
      rule: "broad-not-superset",
      severity: "note",
      message:
        "the strict criteria are not a subset of the relaxed ones, so both " +
        "halves go into one union request instead of one reused request. " +
        "Correct, just more data over the wire.",
    });
  }
}

function checkFixedTags(
  topicId: string,
  criteria: OsmCriteria,
  findings: AuditFinding[],
): void {
  const fixed = criteria.tagMapping?.fixed;
  const selector = criteria.osmSelector;
  const anyOf = selector?.anyOf;
  if (fixed === undefined || selector === undefined || anyOf === undefined) return;

  // Expectations come from the strict selector: an object rescued by the
  // relaxed half is told to add the strict tags, so it is the strict branches
  // a fixed tag must not contradict. (The relaxed branches rescue objects the
  // strict criteria will re-tag anyway; their tags are the suggestion, not an
  // expectation.)
  for (const [key] of Object.entries(fixed)) {
    const requiredByBase =
      selector.tags?.[key] !== undefined ||
      selector.anyValue?.[key] !== undefined ||
      selector.present?.includes(key) === true;
    if (requiredByBase) continue;

    const requiring = anyOf.filter((branch) => requiresKey(branch, key));
    if (requiring.length === 0) continue;
    if (requiring.length < anyOf.length) {
      findings.push({
        topicId,
        rule: "fixed-partial-branch",
        severity: "error",
        message:
          `tagMapping.fixed expects "${key}=${fixed[key]}", but only ` +
          `${requiring.length} of ${anyOf.length} anyOf branches require that ` +
          "key. Objects satisfying a different branch would be told to add a " +
          "tag they do not need; drop the fixed tag or scope it to a dataset " +
          "whose records all match one branch.",
      });
      continue;
    }

    // Every branch requires the key. When they all demand the same exact
    // value, a fixed tag disagreeing with it would tell every match to change.
    const demanded = new Set(
      requiring.flatMap((branch) =>
        branch.anyValue?.[key] !== undefined ? [] : [branch.tags?.[key]],
      ),
    );
    if (demanded.size === 1 && !demanded.has(undefined)) {
      const [value] = demanded;
      if (value !== undefined && value !== fixed[key]) {
        findings.push({
          topicId,
          rule: "fixed-conflict",
          severity: "error",
          message:
            `tagMapping.fixed expects "${key}=${fixed[key]}" while every ` +
            `anyOf branch requires "${key}=${value}"; the two contradict, so ` +
            "every match would be reported as a tag difference.",
        });
      }
    }
  }
}

function requiresKey(filter: OsmTagFilter, key: string): boolean {
  return filter.tags?.[key] !== undefined || filter.anyValue?.[key] !== undefined;
}

function checkExcludeSynonyms(
  topicId: string,
  criteria: OsmCriteria,
  manifest: TopicAuditManifest,
  findings: AuditFinding[],
): void {
  const selectors = [criteria.osmSelector, criteria.broadSelector];
  for (const selector of selectors) {
    if (selector === undefined) continue;
    for (const filter of selectorFilters(selector)) {
      for (const [key, values] of Object.entries(filter.exclude ?? {})) {
        const group = manifest.synonyms.find((candidate) => candidate.key === key);
        if (group === undefined) continue;
        const missing = group.values.filter((value) => !values.includes(value));
        // No overlap means the exclusion is about something else entirely.
        if (missing.length === 0 || missing.length === group.values.length) {
          continue;
        }
        const covered = group.values.filter((value) => values.includes(value));
        findings.push({
          topicId,
          rule: "exclude-synonyms",
          severity: "warning",
          message:
            `exclude on "${key}" rules out ${listOf(covered)} but leaves ` +
            `${listOf(missing)}, which would then satisfy the exclusion after ` +
            `all. ${group.note}`,
        });
      }
    }
  }
}

function listOf(values: string[]): string {
  return values.map((value) => `"${value}"`).join(", ");
}
