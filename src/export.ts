import { osmObjectLink } from "./editors";
import type { Finding } from "./findings";
import { expectedTags, isMissingTag } from "./tag-matching";
import type { Dataset, TagGap } from "./types";

const COLUMNS = [
  "result",
  "name",
  "lat",
  "lon",
  "osm_id",
  "osm_url",
  "distance_m",
  "missing_tags",
  "differing_tags",
  "official_tags",
  "attribution",
] as const;

type ExportRow = Record<(typeof COLUMNS)[number], string | number>;

function exportRow(finding: Finding, dataset: Dataset, attribution: string): ExportRow {
  const { official, osm, pair } = finding;
  const gaps = pair?.attributeGaps ?? [];
  const list = (entries: readonly string[]) => entries.join("; ");
  const differing = (gap: TagGap) =>
    `${gap.key}: OSM=${gap.osmValue}, official=${gap.expected}`;
  return {
    result: finding.bucket,
    name: finding.title ?? "",
    lat: finding.point.lat,
    lon: finding.point.lon,
    osm_id: osm?.osmRef ?? "",
    osm_url: (osm && osmObjectLink(osm)) ?? "",
    distance_m: pair?.distanceM ?? "",
    missing_tags: list(
      gaps.filter(isMissingTag).map((gap) => `${gap.key}=${gap.expected}`),
    ),
    differing_tags: list(gaps.filter((gap) => !isMissingTag(gap)).map(differing)),
    official_tags: official
      ? list(
          Object.entries(expectedTags(official, dataset)).map(
            ([key, value]) => `${key}=${value}`,
          ),
        )
      : "",
    attribution,
  };
}

export function findingsToCsv(
  findings: readonly Finding[],
  dataset: Dataset,
  attribution: string,
): string {
  const lines = findings.map((finding) => {
    const row = exportRow(finding, dataset, attribution);
    return COLUMNS.map((column) => csvCell(row[column])).join(",");
  });
  return `${[COLUMNS.join(","), ...lines].join("\r\n")}\r\n`;
}

export function findingsToGeoJson(
  findings: readonly Finding[],
  dataset: Dataset,
  attribution: string,
): GeoJSON.FeatureCollection<GeoJSON.Point> {
  return {
    type: "FeatureCollection",
    features: findings.map((finding) => {
      const { lat, lon, ...properties } = exportRow(finding, dataset, attribution);
      return {
        type: "Feature",
        geometry: {
          type: "Point",
          coordinates: [finding.point.lon, finding.point.lat],
        },
        properties,
      };
    }),
  };
}

export function downloadFile(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * Names come from third-party data, and a spreadsheet runs a cell starting
 * with one of these characters as a formula, so such text gets a leading quote.
 */
function csvCell(value: string | number): string {
  if (typeof value === "number") return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
