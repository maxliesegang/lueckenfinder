import { KernButton } from "@kern-ux-annex/kern-react-kit";
import { type ReactNode, useEffect, useRef } from "react";
import { type DetailField, detailFields, fieldLabel } from "../detail-fields";
import {
  idEditLink,
  josmAddNodeLink,
  josmZoomLink,
  osmObjectLink,
  routeLink,
} from "../editors";
import type { Finding } from "../findings";
import { useI18n } from "../hooks/use-i18n";
import { formatDistance, type TranslationKey } from "../i18n";
import { isExhaustiveSource, RESULT_BUCKETS } from "../result-buckets";
import { expectedTags } from "../tag-matching";
import type { Dataset, DatasetPoint, NearestOsmCandidate, PointMatch } from "../types";
import { BucketDot } from "./bucket-dot";
import { findingTitle } from "./finding-list";

interface FindingDetailProps {
  finding: Finding;
  dataset: Dataset;
  /** Position in the filtered list, or undefined when it is filtered out. */
  index: number | undefined;
  total: number;
  onStep: (offset: 1 | -1) => void;
  onClose: () => void;
  onCopy: (text: string) => void;
}

export function FindingDetail({
  finding,
  dataset,
  index,
  total,
  onStep,
  onClose,
  onCopy,
}: FindingDetailProps) {
  const { t, formatNumber } = useI18n();
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { bucket, official, osm, pair, nearest, place } = finding;
  const { nameKey, todoKey } = RESULT_BUCKETS[bucket];
  const expectedOnlyInOsm = bucket === "onlyInOsm" && !isExhaustiveSource(dataset);

  // Moves screen readers and the scroll position to the finding just opened.
  // biome-ignore lint/correctness/useExhaustiveDependencies: Runs per finding.
  useEffect(() => headingRef.current?.focus(), [finding.id]);

  return (
    <article className="detail" aria-labelledby="finding-heading">
      <div className="detail__toolbar">
        <KernButton
          type="button"
          variant="tertiary"
          icon="arrow-back"
          iconPosition="left"
          onClick={onClose}
        >
          {t("detail.back")}
        </KernButton>
        {index !== undefined && (
          <span className="detail__position">
            {t("detail.position", {
              index: formatNumber(index + 1),
              total: formatNumber(total),
            })}
          </span>
        )}
        <KernButton
          type="button"
          variant="tertiary"
          icon="chevron-left"
          label=""
          alt={t("detail.previous")}
          disabled={index === undefined || index === 0}
          onClick={() => onStep(-1)}
        />
        <KernButton
          type="button"
          variant="tertiary"
          icon="chevron-right"
          label=""
          alt={t("detail.next")}
          disabled={index === undefined || index >= total - 1}
          onClick={() => onStep(1)}
        />
      </div>

      <header className="detail__header">
        <p className="detail__bucket">
          <BucketDot bucket={bucket} />
          {t(nameKey)}
        </p>
        <h2 id="finding-heading" ref={headingRef} tabIndex={-1}>
          {findingTitle(finding)}
        </h2>
        {place && <p className="detail__place">{place}</p>}
        <p>{t(expectedOnlyInOsm ? "bucket.onlyInOsm.partialTodo" : todoKey)}</p>
      </header>

      {pair && <PairDistance pair={pair} />}
      {pair && <TagComparison pair={pair} dataset={dataset} />}
      {bucket === "missingInOsm" && official && (
        <SuggestedTags official={official} dataset={dataset} onCopy={onCopy} />
      )}

      <Actions finding={finding} dataset={dataset} />

      {bucket === "missingInOsm" && <Nearest nearest={nearest ?? null} />}

      {official && <Fields point={official} label={t("detail.officialFields")} />}
      {osm && <Fields point={osm} label={t("detail.osmFields")} open={!pair} />}
    </article>
  );
}

function ExternalLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/**
 * Distances to an OSM area are measured to its outline, so 0 means the point
 * lies inside it — said in words, since the area's marker sits at its centre.
 */
function PairDistance({ pair }: { pair: PointMatch }) {
  const { t } = useI18n();
  const inside = pair.distanceM === 0 && pair.osm.bounds !== undefined;
  return (
    <p className={pair.distant ? "notice" : "detail__distance"}>
      {inside
        ? t("detail.insideArea")
        : t("detail.distance", { distance: formatDistance(pair.distanceM) })}
      {pair.distant && ` ${t("detail.distant")}`}
    </p>
  );
}

function TagName({ tag }: { tag: string }) {
  const label = fieldLabel(tag);
  return (
    <>
      {label && <span className="tag-label">{label}</span>}
      <code>{tag}</code>
    </>
  );
}

/**
 * Every expected tag with both sides next to each other. A missing tag is a
 * suggestion; a differing value is a disagreement in which neither side is
 * marked as the right one.
 */
function TagComparison({ pair, dataset }: { pair: PointMatch; dataset: Dataset }) {
  const { t } = useI18n();
  const gaps = new Map(pair.attributeGaps.map((gap) => [gap.key, gap]));
  const rows = Object.entries(expectedTags(pair.official, dataset))
    .map(([key, expected]) => {
      const gap = gaps.get(key);
      const state = !gap ? "same" : gap.osmValue === undefined ? "missing" : "differs";
      return { key, expected, state, osm: gap ? gap.osmValue : pair.osm.props[key] };
    })
    .sort((a, b) => Number(a.state === "same") - Number(b.state === "same"));
  if (rows.length === 0) return null;
  return (
    <table className="tag-table">
      <caption className="kern-sr-only">{t("detail.comparison")}</caption>
      <thead>
        <tr>
          <th scope="col">{t("detail.tag")}</th>
          <th scope="col">{t("detail.official")}</th>
          <th scope="col">OSM</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ key, expected, state, osm }) => (
          <tr key={key} data-state={state}>
            <th scope="row">
              <TagName tag={key} />
            </th>
            <td>{expected}</td>
            <td>{state === "missing" ? t("detail.absent") : String(osm ?? "")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** What a new object would carry, going by the official record. */
function SuggestedTags({
  official,
  dataset,
  onCopy,
}: {
  official: DatasetPoint;
  dataset: Dataset;
  onCopy: (text: string) => void;
}) {
  const { t } = useI18n();
  const tags = Object.entries(expectedTags(official, dataset)).map(
    ([key, value]) => `${key}=${value}`,
  );
  if (tags.length === 0) return null;
  return (
    <section className="suggested-tags">
      <div className="suggested-tags__head">
        <h3>{t("detail.suggestedTags")}</h3>
        <button
          type="button"
          className="link-button"
          onClick={() => onCopy(tags.join("\n"))}
        >
          {t("detail.copyTags")}
        </button>
      </div>
      <pre>{tags.join("\n")}</pre>
    </section>
  );
}

function Actions({ finding, dataset }: { finding: Finding; dataset: Dataset }) {
  const { t } = useI18n();
  const { official, osm, point } = finding;
  const osmLink = osm && osmObjectLink(osm);
  const isMatch = finding.bucket === "matched";
  const edit = (
    <ExternalLink
      href={idEditLink(osm ?? point)}
      className={isMatch ? undefined : "kern-btn kern-btn--primary"}
    >
      {isMatch ? (
        t(osm ? "detail.editId" : "detail.addId")
      ) : (
        <span className="kern-label">{t(osm ? "detail.editId" : "detail.addId")}</span>
      )}
    </ExternalLink>
  );
  return (
    <div className="detail__actions">
      {edit}
      {osmLink && <ExternalLink href={osmLink}>{t("detail.viewOsm")}</ExternalLink>}
      <ExternalLink href={routeLink(point)}>{t("detail.route")}</ExternalLink>
      {/* Remote control answers without a page, so these stay in the same tab. */}
      {official && !osm ? (
        <a href={josmAddNodeLink(official, dataset)}>{t("detail.josmAdd")}</a>
      ) : (
        <a href={josmZoomLink(osm ?? point)}>{t("detail.josmZoom")}</a>
      )}
    </div>
  );
}

const NEAREST_REASON_KEYS = {
  claimed: "nearest.claimed",
  beyondRadius: "nearest.beyondRadius",
  criteria: "nearest.criteria",
} as const satisfies Record<NearestOsmCandidate["reason"], TranslationKey>;

/**
 * The closest object the OSM queries returned, so the mapper can tell a record
 * that is truly absent from one that is placed or tagged a little differently.
 */
function Nearest({ nearest }: { nearest: NearestOsmCandidate | null }) {
  const { t } = useI18n();
  if (!nearest) return <p className="detail__muted">{t("nearest.none")}</p>;
  const link = osmObjectLink(nearest.osm);
  return (
    <section className="nearest">
      <h3>{t("nearest.title", { distance: formatDistance(nearest.distanceM) })}</h3>
      <p>{t(NEAREST_REASON_KEYS[nearest.reason])}</p>
      <p className="nearest__links">
        {link && <ExternalLink href={link}>{t("detail.viewOsm")}</ExternalLink>}
        <ExternalLink href={idEditLink(nearest.osm)}>{t("detail.editId")}</ExternalLink>
      </p>
      <Fields point={nearest.osm} label={t("nearest.fields")} />
    </section>
  );
}

function Fields({
  point,
  label,
  open = false,
}: {
  point: DatasetPoint;
  label: string;
  open?: boolean;
}) {
  const { t, formatNumber } = useI18n();
  const fields: DetailField[] = [
    ...detailFields(point),
    {
      key: "",
      label: t("field.coordinates"),
      value: `${point.lat.toFixed(5)}, ${point.lon.toFixed(5)}`,
    },
  ];
  return (
    <details className="fields" open={open}>
      <summary>
        {label} <span>{formatNumber(fields.length)}</span>
      </summary>
      <dl>
        {fields.map((field) => (
          <div key={field.key} title={field.key || undefined}>
            <dt>{field.label}</dt>
            <dd>
              {field.href ? (
                <ExternalLink href={field.href}>{field.value}</ExternalLink>
              ) : (
                field.value
              )}
            </dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
