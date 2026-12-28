import { KernButton, KernSelect } from "@kern-ux-annex/kern-react-kit";
import { useMemo, useState } from "react";
import { type BucketCounts, type CheckSummary, coverage } from "../check-summaries";
import { datasetBadgeKey } from "../dataset-badges";
import { shortDatasetLabel } from "../datasets";
import { friendlyError } from "../error-message";
import type { Checks } from "../hooks/use-checks";
import { useI18n } from "../hooks/use-i18n";
import type { Navigation } from "../hooks/use-route";
import { formatDate, type TranslationKey } from "../i18n";
import { RESULT_BUCKETS, type ResultBucketId } from "../result-buckets";
import type { CityDefinition, Dataset } from "../types";
import { BucketDot } from "./bucket-dot";
import { CoverageBar } from "./coverage-bar";
import { PageLink } from "./page-link";
import "./overview-page.css";

interface OverviewPageProps {
  city: CityDefinition | undefined;
  cities: readonly CityDefinition[];
  onSelectCity: (cityId: string) => void;
  datasets: readonly Dataset[];
  checks: Checks;
  navigate: Navigation["navigate"];
}

const COUNT_COLUMNS = [
  "missingInOsm",
  "needsTagging",
  "valueConflicts",
] as const satisfies readonly ResultBucketId[];

/** Age from which remembered counts are shown with their date. */
const DAY_MS = 24 * 60 * 60 * 1_000;

type SortKey = "name" | "coverage" | (typeof COUNT_COLUMNS)[number];

interface OverviewRow {
  dataset: Dataset;
  label: string;
  summary: CheckSummary | undefined;
}

export function OverviewPage({
  city,
  cities,
  onSelectCity,
  datasets,
  checks,
  navigate,
}: OverviewPageProps) {
  const { t, language, formatNumber } = useI18n();
  const [sort, setSort] = useState<SortKey>("name");
  const { summaries, remaining } = checks;

  const rows = useMemo(() => {
    const collator = new Intl.Collator(language, { numeric: true });
    return datasets
      .map((dataset) => ({
        dataset,
        label: shortDatasetLabel(dataset, city),
        summary: summaries[dataset.id],
      }))
      .sort(
        (a, b) =>
          sortValue(a, sort) - sortValue(b, sort) || collator.compare(a.label, b.label),
      );
  }, [datasets, city, summaries, language, sort]);

  const checked = rows.flatMap(({ summary }) => summary ?? []);
  const unchecked = rows.flatMap(({ dataset, summary }) => (summary ? [] : dataset));
  const allChecked = checked.length > 0 && unchecked.length === 0;
  const total = (id: ResultBucketId) =>
    formatNumber(checked.reduce((sum, { counts }) => sum + counts[id], 0));

  const sortableHeader = (key: SortKey, labelKey: TranslationKey) => (
    <th scope="col" aria-sort={sort === key ? "other" : undefined}>
      <button type="button" className="sort-button" onClick={() => setSort(key)}>
        {t(labelKey)}
        {sort === key && <span aria-hidden="true">↓</span>}
      </button>
    </th>
  );

  return (
    <div className="page overview">
      <div className="overview__head">
        <div>
          <h1>{city ? t("overview.title", { city: city.name }) : t("nav.overview")}</h1>
          <p className="page__lead">{t("overview.lead")}</p>
        </div>
        {cities.length > 1 && (
          <KernSelect
            id="city-select"
            label={t("city.label")}
            required
            value={city?.id ?? ""}
            onChange={(event) => onSelectCity(event.target.value)}
          >
            {cities.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {entry.name}
              </option>
            ))}
          </KernSelect>
        )}
      </div>

      <div className="overview__actions">
        {remaining > 0 ? (
          <>
            <KernButton type="button" variant="secondary" onClick={checks.cancelAll}>
              {t("overview.stop")}
            </KernButton>
            <p role="status">{t("overview.remaining", { count: remaining })}</p>
          </>
        ) : (
          <>
            <KernButton
              type="button"
              variant={allChecked ? "secondary" : "primary"}
              disabled={datasets.length === 0}
              onClick={() =>
                allChecked ? checks.runAll(datasets, true) : checks.runAll(unchecked)
              }
            >
              {allChecked
                ? t("overview.recheckAll")
                : checked.length > 0
                  ? t("overview.checkRest", { count: unchecked.length })
                  : t("overview.checkAll")}
            </KernButton>
            {checked.length === 0 && <p>{t("overview.checkAllHint")}</p>}
          </>
        )}
      </div>

      {checked.length > 0 && (
        <dl className="overview__totals">
          {COUNT_COLUMNS.map((id) => (
            <div key={id}>
              <dt>
                <BucketDot bucket={id} />
                {t(RESULT_BUCKETS[id].nameKey)}
              </dt>
              <dd>{total(id)}</dd>
            </div>
          ))}
          <div>
            <dt>{t("overview.checkedDatasets")}</dt>
            <dd>
              {t("overview.ofTotal", { count: checked.length, total: datasets.length })}
            </dd>
          </div>
        </dl>
      )}

      <table className="dataset-table">
        <caption className="kern-sr-only">{t("overview.tableCaption")}</caption>
        <thead>
          <tr>
            {sortableHeader("name", "dataset.heading")}
            {sortableHeader("coverage", "overview.coverage")}
            {sortableHeader("missingInOsm", "bucket.missing.name")}
            {sortableHeader("needsTagging", "bucket.needsTagging.name")}
            {sortableHeader("valueConflicts", "bucket.valueConflicts.name")}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ dataset, label, summary }) => (
            <tr key={dataset.id}>
              <th scope="row">
                <PageLink
                  to={{ page: "dataset", datasetId: dataset.id, view: "map" }}
                  navigate={navigate}
                  className="dataset-table__link"
                >
                  {label}
                </PageLink>
                <DatasetBadge dataset={dataset} />
                <RowStatus checks={checks} dataset={dataset} summary={summary} />
              </th>
              {summary ? (
                <SummaryCells counts={summary.counts} />
              ) : (
                <td colSpan={4} className="dataset-table__empty" />
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DatasetBadge({ dataset }: { dataset: Dataset }) {
  const { t } = useI18n();
  const badgeKey = datasetBadgeKey(dataset.source);
  return badgeKey ? <span className="dataset-badge">{t(badgeKey)}</span> : null;
}

function RowStatus({
  checks,
  dataset,
  summary,
}: {
  checks: Checks;
  dataset: Dataset;
  summary: CheckSummary | undefined;
}) {
  const { t } = useI18n();
  const check = checks.checks[dataset.id];
  if (check?.running) {
    return <span className="dataset-table__status">{t("overview.checking")}</span>;
  }
  if (check?.error !== undefined) {
    return (
      <span className="dataset-table__status dataset-table__status--error">
        {friendlyError(check.error)}
      </span>
    );
  }
  // Counts from an earlier visit are worth a date; today's are just current.
  if (summary && Date.now() - Date.parse(summary.checkedAt) < DAY_MS) return null;
  return (
    <span className="dataset-table__status">
      {summary
        ? t("overview.checkedAt", { date: formatDate(summary.checkedAt) })
        : t("overview.unchecked")}
    </span>
  );
}

function SummaryCells({ counts }: { counts: BucketCounts }) {
  const { t, formatNumber } = useI18n();
  const share = coverage(counts);
  return (
    <>
      <td className="dataset-table__coverage">
        <span className="dataset-table__share">
          {formatNumber(Math.floor(share * 100))} %
        </span>
        <CoverageBar counts={counts} />
      </td>
      {COUNT_COLUMNS.map((id) => (
        <td
          key={id}
          className="dataset-table__count"
          data-label={t(RESULT_BUCKETS[id].nameKey)}
          data-zero={counts[id] === 0 || undefined}
        >
          {formatNumber(counts[id])}
        </td>
      ))}
    </>
  );
}

/** Ascending sort value: the datasets with the most to do come first. */
function sortValue({ summary }: OverviewRow, sort: SortKey): number {
  if (sort === "name") return 0;
  if (!summary) return Number.POSITIVE_INFINITY;
  if (sort === "coverage") return coverage(summary.counts);
  return -summary.counts[sort];
}
