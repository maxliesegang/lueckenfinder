import { KernButton } from "@kern-ux-annex/kern-react-kit";
import { type RefObject, useState } from "react";
import type { BucketCounts } from "../check-summaries";
import {
  distanceFrom,
  type Finding,
  type FindingSort,
  type Position,
} from "../findings";
import { useI18n } from "../hooks/use-i18n";
import { formatDistance, t as translate } from "../i18n";
import {
  RESULT_BUCKET_LIST,
  type ResultBucketId,
  type ResultBucketVisibility,
} from "../result-buckets";
import { isMissingTag } from "../tag-matching";
import type { TagGap } from "../types";
import { BucketDot } from "./bucket-dot";

/** Rows rendered at once; a city can have thousands of bicycle racks. */
const PAGE_SIZE = 100;

export interface ListSettings {
  visibility: ResultBucketVisibility;
  search: string;
  tagKey: string | null;
  sort: FindingSort;
  origin: Position | null;
}

interface FindingListProps {
  findings: readonly Finding[];
  counts: BucketCounts;
  settings: ListSettings;
  onSettingsChange: (change: Partial<ListSettings>) => void;
  onSortByDistance: () => void;
  onSelect: (findingId: string) => void;
  /** The row to return to after its detail view was closed. */
  returnRef: RefObject<string | undefined>;
}

export function FindingList({
  findings,
  counts,
  settings,
  onSettingsChange,
  onSortByDistance,
  onSelect,
  returnRef,
}: FindingListProps) {
  const { t, formatNumber } = useI18n();
  const [limit, setLimit] = useState(() =>
    Math.max(
      PAGE_SIZE,
      findings.findIndex((finding) => finding.id === returnRef.current) + 1,
    ),
  );
  const { visibility, search, tagKey, sort, origin } = settings;

  function toggle(id: ResultBucketId) {
    onSettingsChange({ visibility: { ...visibility, [id]: !visibility[id] } });
  }

  function handleSort(value: string) {
    if (value === "distance") onSortByDistance();
    else onSettingsChange({ sort: value as FindingSort });
  }

  return (
    <>
      <fieldset className="bucket-filter">
        <legend className="kern-sr-only">{t("list.filterLegend")}</legend>
        {RESULT_BUCKET_LIST.map(({ id, nameKey, meaningKey }) => (
          <button
            key={id}
            type="button"
            aria-pressed={visibility[id]}
            title={t(meaningKey)}
            onClick={() => toggle(id)}
          >
            <BucketDot bucket={id} />
            <span>{t(nameKey)}</span>
            <strong>{formatNumber(counts[id])}</strong>
          </button>
        ))}
      </fieldset>

      <div className="list-tools">
        <input
          type="search"
          className="field"
          placeholder={t("list.search")}
          aria-label={t("list.search")}
          autoComplete="off"
          value={search}
          onChange={(event) => onSettingsChange({ search: event.target.value })}
        />
        <select
          className="field"
          aria-label={t("list.sort")}
          value={sort}
          onChange={(event) => handleSort(event.target.value)}
        >
          <option value="bucket">{t("list.sort.bucket")}</option>
          <option value="name">{t("list.sort.name")}</option>
          <option value="distance">{t("list.sort.distance")}</option>
        </select>
      </div>

      {tagKey !== null && (
        <p className="active-filter">
          <span>{t("list.tagFilter", { tag: tagKey })}</span>
          <button
            type="button"
            className="link-button"
            onClick={() => onSettingsChange({ tagKey: null })}
          >
            {t("list.clearFilter")}
          </button>
        </p>
      )}

      {findings.length === 0 ? (
        <p className="list-empty">{t("list.empty")}</p>
      ) : (
        <ul className="finding-list">
          {findings.slice(0, limit).map((finding) => (
            <li key={finding.id}>
              <button
                type="button"
                className="finding-list__row"
                id={findingRowId(finding.id)}
                onClick={() => onSelect(finding.id)}
              >
                <BucketDot bucket={finding.bucket} />
                <span className="finding-list__text">
                  <span className="finding-list__title">{findingTitle(finding)}</span>
                  <span className="finding-list__note">{findingNote(finding)}</span>
                </span>
                {origin && sort === "distance" && (
                  <span className="finding-list__distance">
                    {formatDistance(distanceFrom(origin, finding))}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      {findings.length > limit && (
        <div className="list-more">
          <KernButton
            type="button"
            variant="tertiary"
            onClick={() => setLimit((current) => current + PAGE_SIZE)}
          >
            {t("list.more", { count: formatNumber(findings.length - limit) })}
          </KernButton>
        </div>
      )}
    </>
  );
}

export function findingRowId(findingId: string): string {
  return `finding-${findingId}`;
}

export function findingTitle({ title, point }: Finding): string {
  return (
    title ??
    (point.osmRef
      ? translate("finding.unnamedRef", { ref: point.osmRef })
      : translate("finding.unnamed"))
  );
}

/** The one fact that tells this row from the next, per kind of finding. */
function findingNote(finding: Finding): string {
  const { bucket, pair, nearest, place, osm } = finding;
  switch (bucket) {
    case "missingInOsm":
      return nearest
        ? translate("note.nearest", { distance: formatDistance(nearest.distanceM) })
        : translate("note.nothingNear");
    case "needsTagging":
    case "valueConflicts":
      return gapNote(pair?.attributeGaps ?? []);
    case "matched":
      return (
        place ??
        translate("note.apart", { distance: formatDistance(pair?.distanceM ?? 0) })
      );
    case "onlyInOsm":
      return place ?? osm?.osmRef ?? "";
  }
}

/** Missing tags first, then the values the two sources disagree on. */
function gapNote(gaps: readonly TagGap[]): string {
  const missing = gaps.filter(isMissingTag).map((gap) => gap.key);
  return [
    ...(missing.length > 0
      ? [translate("note.missingTags", { tags: missing.join(", ") })]
      : []),
    ...gaps
      .filter((gap) => !isMissingTag(gap))
      .map((gap) =>
        translate("note.conflict", {
          tag: gap.key,
          osm: gap.osmValue ?? "",
          official: gap.expected,
        }),
      ),
  ].join("; ");
}
