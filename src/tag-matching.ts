import { captureFirstGroup } from "./capture-pattern";
import { matchesExpectedValue, selectorFixedTags } from "./osm-selector";
import type {
  Dataset,
  DatasetPoint,
  PropertyTagMapping,
  PropertyTagRule,
  TagGap,
  TagMapping,
} from "./types";

type Tags = Record<string, string>;

/**
 * Resolve the full set of OSM tags implied by one official record.
 *
 * Tags the dataset's `osmSelector` requires are expectations by definition, so
 * they are merged in automatically and need not be repeated in `tagMapping`.
 * An explicit mapping wins, which is how a dataset states an expectation
 * stricter than what it queries for.
 */
export function expectedTags(official: DatasetPoint, dataset: Dataset): Tags {
  return resolveTagMapping(
    official.props,
    dataset.tagMapping,
    selectorFixedTags(dataset.osmSelector),
  );
}

/** Find expected tags that are missing from or differ on an OSM object. */
export function findTagGaps(
  official: DatasetPoint,
  osm: DatasetPoint,
  dataset: Dataset,
): TagGap[] {
  const expected = expectedTags(official, dataset);
  const gaps: TagGap[] = [];

  for (const [key, expectedValue] of Object.entries(expected)) {
    const actualValue = osm.props[key];
    const osmValue = typeof actualValue === "string" ? actualValue : undefined;
    if (osmValue === undefined || !matchesExpectedValue(expectedValue, osmValue)) {
      gaps.push({ key, expected: expectedValue, osmValue });
    }
  }

  return gaps;
}

/**
 * Whether a gap is a tag OSM lacks, as opposed to a value OSM states
 * differently. Only a missing tag is a suggestion; a differing value is a
 * disagreement to verify, because the official record may be the stale side —
 * and because "fixing" a primary key such as `amenity=fountain` would turn one
 * correctly tagged feature into another.
 */
export function isMissingTag(gap: TagGap): boolean {
  return gap.osmValue === undefined;
}

function resolveTagMapping(
  properties: DatasetPoint["props"],
  tagMapping: TagMapping | undefined,
  selectorTags: Tags,
): Tags {
  const tags = new Map([
    ...Object.entries(selectorTags),
    ...Object.entries(tagMapping?.fixed ?? {}),
  ]);

  for (const [osmKey, propertyMapping] of Object.entries(tagMapping?.fromProps ?? {})) {
    const value = resolvePropertyValue(properties, propertyMapping);
    if (value !== null) tags.set(osmKey, value);
  }

  return Object.fromEntries(tags);
}

function resolvePropertyValue(
  properties: DatasetPoint["props"],
  propertyMapping: PropertyTagMapping,
): string | null {
  const rule = normalizePropertyTagRule(propertyMapping);
  const sourceValue = readProperty(properties, rule.property);
  if (sourceValue === null) return null;

  const extractedValue = extractValue(sourceValue, rule.extract);
  if (extractedValue === null) return null;

  if (rule.constant !== undefined) return rule.constant;
  if (rule.values !== undefined) {
    return Object.hasOwn(rule.values, extractedValue)
      ? rule.values[extractedValue]
      : null;
  }
  return extractedValue;
}

function normalizePropertyTagRule(
  propertyMapping: PropertyTagMapping,
): PropertyTagRule {
  return typeof propertyMapping === "string"
    ? { property: propertyMapping }
    : propertyMapping;
}

function readProperty(
  properties: DatasetPoint["props"],
  property: string,
): string | null {
  const source = properties[property];
  if (source === undefined || source === null) return null;
  if (
    typeof source !== "string" &&
    typeof source !== "number" &&
    typeof source !== "boolean"
  ) {
    return null;
  }
  if (typeof source === "number" && !Number.isFinite(source)) return null;

  const value = String(source).trim();
  return value === "" ? null : value;
}

function extractValue(value: string, pattern: string | undefined): string | null {
  if (pattern === undefined) return value;

  const extracted = captureFirstGroup(pattern, value)?.trim();
  return extracted ? extracted : null;
}
