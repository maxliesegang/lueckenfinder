import { KernButton } from "@kern-ux-annex/kern-react-kit";
import { type FormEvent, type ReactNode, useMemo, useState } from "react";
import {
  additionalOsmTags,
  distanceBins,
  districtCounts,
  type FieldUsage,
  medianDistance,
  officialFields,
  resultPairs,
  tagAgreement,
} from "../analysis";
import { countBuckets, officialCount } from "../check-summaries";
import type { ComparisonOutcome } from "../comparison";
import {
  isValidMatchRadiusM,
  MAX_MATCH_RADIUS_M,
  MIN_MATCH_RADIUS_M,
} from "../constraints";
import { fieldLabel } from "../detail-fields";
import { useI18n } from "../hooks/use-i18n";
import { formatDistance } from "../i18n";
import type { Dataset } from "../types";
import { DatasetSourceInfo } from "./dataset-source-info";

interface AnalysisViewProps {
  dataset: Dataset;
  outcome: ComparisonOutcome;
  matchRadiusM: number;
  running: boolean;
  onMatchRadiusChange: (matchRadiusM: number) => void;
  /** Show the findings whose tag is missing or differs. */
  onShowTag: (tagKey: string) => void;
  exportCount: number;
  onExport: (format: "csv" | "geojson") => void;
  onShare: () => void;
  overpassTurboUrl: string;
}

const FIELD_LIMIT = 12;

export function AnalysisView({
  dataset,
  outcome,
  matchRadiusM,
  running,
  onMatchRadiusChange,
  onShowTag,
  exportCount,
  onExport,
  onShare,
  overpassTurboUrl,
}: AnalysisViewProps) {
  const { t, formatNumber } = useI18n();
  const { result } = outcome;
  const stats = useMemo(() => {
    const pairs = resultPairs(result);
    return {
      pairs,
      tags: tagAgreement(result, dataset),
      bins: distanceBins(pairs, matchRadiusM),
      median: medianDistance(pairs),
      osmTags: additionalOsmTags(result, dataset),
      fields: officialFields(result, dataset),
      districts: districtCounts(result),
      officialTotal: officialCount(countBuckets(result)),
    };
  }, [result, dataset, matchRadiusM]);
  const pairCount = stats.pairs.length;

  return (
    <div className="analysis">
      {pairCount > 0 && (
        <>
          <Section title={t("analysis.tags")} intro={t("analysis.tagsIntro")}>
            <ul className="chart-legend">
              {(["same", "missing", "differs"] as const).map((state) => (
                <li key={state}>
                  <span data-state={state} aria-hidden="true" />
                  {t(`analysis.${state}`)}
                </li>
              ))}
            </ul>
            <table className="stat-table">
              <thead>
                <tr>
                  <th scope="col">{t("detail.tag")}</th>
                  <th scope="col">
                    <span className="kern-sr-only">{t("analysis.share")}</span>
                  </th>
                  <th scope="col">{t("analysis.same")}</th>
                  <th scope="col">{t("analysis.missing")}</th>
                  <th scope="col">{t("analysis.differs")}</th>
                </tr>
              </thead>
              <tbody>
                {stats.tags.map((tag) => (
                  <tr key={tag.key}>
                    <th scope="row">
                      {tag.missing + tag.differs > 0 ? (
                        <button
                          type="button"
                          className="link-button"
                          title={t("analysis.showTag")}
                          onClick={() => onShowTag(tag.key)}
                        >
                          {tag.key}
                        </button>
                      ) : (
                        tag.key
                      )}
                      {fieldLabel(tag.key) && <small>{fieldLabel(tag.key)}</small>}
                    </th>
                    <td className="stat-table__bar">
                      <span className="agreement-bar" aria-hidden="true">
                        {(["same", "missing", "differs"] as const).map(
                          (state) =>
                            tag[state] > 0 && (
                              <span
                                key={state}
                                data-state={state}
                                title={`${t(`analysis.${state}`)}: ${formatNumber(tag[state])}`}
                                style={{ flexGrow: tag[state] }}
                              />
                            ),
                        )}
                      </span>
                    </td>
                    <td>{formatNumber(tag.same)}</td>
                    <td>{formatNumber(tag.missing)}</td>
                    <td>{formatNumber(tag.differs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>

          <Section
            title={t("analysis.distance")}
            intro={t("analysis.distanceIntro", {
              median: formatDistance(stats.median ?? 0),
            })}
          >
            <BarList
              total={Math.max(...stats.bins.map((bin) => bin.count))}
              rows={stats.bins.map((bin) => ({
                key: String(bin.to),
                label: t("analysis.bin", {
                  from: formatNumber(bin.from),
                  to: formatNumber(bin.to),
                }),
                value: bin.count,
                text: formatNumber(bin.count),
              }))}
            />
          </Section>
        </>
      )}

      <Section title={t("radius.label")} intro={t("radius.hint")}>
        <RadiusForm
          key={matchRadiusM}
          matchRadiusM={matchRadiusM}
          disabled={running}
          onSubmit={onMatchRadiusChange}
        />
      </Section>

      {stats.districts.length > 0 && (
        <Section title={t("analysis.districts")} intro={t("analysis.districtsIntro")}>
          <BarList
            total={Math.max(1, ...stats.districts.map((entry) => entry.missing))}
            rows={stats.districts.map((entry) => ({
              key: entry.name,
              label: entry.name,
              value: entry.missing,
              text: t("overview.ofTotal", {
                count: formatNumber(entry.missing),
                total: formatNumber(entry.total),
              }),
            }))}
          />
        </Section>
      )}

      <div className="analysis__columns">
        <Section
          title={t("analysis.officialFields")}
          intro={t("analysis.officialFieldsIntro")}
        >
          <UsageList usage={stats.fields} total={stats.officialTotal} />
        </Section>
        {pairCount > 0 && (
          <Section title={t("analysis.osmTags")} intro={t("analysis.osmTagsIntro")}>
            <UsageList usage={stats.osmTags} total={pairCount} />
          </Section>
        )}
      </div>

      <Section title={t("export.title")} intro={t("export.intro")}>
        <div className="button-row">
          <KernButton
            type="button"
            variant="secondary"
            icon="download"
            iconPosition="left"
            disabled={exportCount === 0}
            onClick={() => onExport("csv")}
          >
            {t("export.csv", { count: formatNumber(exportCount) })}
          </KernButton>
          <KernButton
            type="button"
            variant="secondary"
            icon="download"
            iconPosition="left"
            disabled={exportCount === 0}
            onClick={() => onExport("geojson")}
          >
            {t("export.geojson", { count: formatNumber(exportCount) })}
          </KernButton>
        </div>
      </Section>

      <Section title={t("source.title")}>
        <DatasetSourceInfo dataset={dataset} />
        <ul className="link-list">
          <li>
            <a href={dataset.geojsonUrl} target="_blank" rel="noopener noreferrer">
              {t("source.geojson")}
            </a>
          </li>
          <li>
            <a href={overpassTurboUrl} target="_blank" rel="noopener noreferrer">
              {t("source.overpassTurbo")}
            </a>
          </li>
          <li>
            <button type="button" className="link-button" onClick={onShare}>
              {t("source.copyLink")}
            </button>
          </li>
        </ul>
      </Section>
    </div>
  );
}

function Section({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: ReactNode;
}) {
  return (
    <section className="analysis__section">
      <h2>{title}</h2>
      {intro && <p>{intro}</p>}
      {children}
    </section>
  );
}

interface BarRow {
  key: string;
  label: ReactNode;
  value: number;
  text: string;
}

function BarList({ rows, total }: { rows: readonly BarRow[]; total: number }) {
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.key}>
          <span className="bar-list__label">{row.label}</span>
          <span className="bar-list__track" aria-hidden="true">
            <span style={{ width: `${total > 0 ? (row.value / total) * 100 : 0}%` }} />
          </span>
          <span className="bar-list__value">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

function UsageList({ usage, total }: { usage: readonly FieldUsage[]; total: number }) {
  const { t, formatNumber } = useI18n();
  const [showAll, setShowAll] = useState(false);
  if (usage.length === 0) return <p>{t("analysis.noFields")}</p>;
  return (
    <>
      <BarList
        total={total}
        rows={(showAll ? usage : usage.slice(0, FIELD_LIMIT)).map((field) => ({
          key: field.key,
          label: (
            <>
              <code>{field.key}</code>
              {field.tags.length > 0 && <small>→ {field.tags.join(", ")}</small>}
            </>
          ),
          value: field.filled,
          text: `${formatNumber(Math.round((field.filled / total) * 100))} %`,
        }))}
      />
      {usage.length > FIELD_LIMIT && !showAll && (
        <button type="button" className="link-button" onClick={() => setShowAll(true)}>
          {t("analysis.showAll", { count: usage.length })}
        </button>
      )}
    </>
  );
}

function RadiusForm({
  matchRadiusM,
  disabled,
  onSubmit,
}: {
  matchRadiusM: number;
  disabled: boolean;
  onSubmit: (matchRadiusM: number) => void;
}) {
  const { t } = useI18n();
  const [radius, setRadius] = useState(matchRadiusM);

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isValidMatchRadiusM(radius)) onSubmit(radius);
  }

  return (
    <form className="radius-form" onSubmit={handleSubmit}>
      <input
        type="number"
        className="kern-form-input__input"
        aria-label={t("radius.label")}
        required
        min={MIN_MATCH_RADIUS_M}
        max={MAX_MATCH_RADIUS_M}
        value={Number.isNaN(radius) ? "" : radius}
        onChange={(event) => setRadius(event.target.valueAsNumber)}
      />
      <span>m</span>
      <KernButton
        type="submit"
        variant="secondary"
        disabled={disabled || radius === matchRadiusM}
      >
        {t("radius.apply")}
      </KernButton>
    </form>
  );
}
