import { KernButton, KernLoader } from "@kern-ux-annex/kern-react-kit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { type BucketCounts, countBuckets, officialCount } from "../check-summaries";
import type { ComparisonStage } from "../comparison";
import { datasetMatchRadiusM } from "../constraints";
import { datasetAttribution } from "../dataset-attribution";
import { shortDatasetLabel } from "../datasets";
import { overpassTurboLink } from "../editors";
import { friendlyError } from "../error-message";
import { downloadFile, findingsToCsv, findingsToGeoJson } from "../export";
import { filterFindings, sortFindings } from "../findings";
import { freshnessLines } from "../freshness";
import type { Checks } from "../hooks/use-checks";
import { useI18n } from "../hooks/use-i18n";
import type { Navigation } from "../hooks/use-route";
import { formatNumber as formatCount, t as translate } from "../i18n";
import { cityViewState } from "../map";
import { initialResultBucketVisibility } from "../result-buckets";
import type { DatasetView, Route } from "../route";
import type { ResolvedTheme } from "../theme";
import type { CityDefinition, Dataset } from "../types";
import { AnalysisView } from "./analysis-view";
import { CoverageBar } from "./coverage-bar";
import { FindingDetail } from "./finding-detail";
import {
  FindingList,
  findingRowId,
  findingTitle,
  type ListSettings,
} from "./finding-list";
import { MapView } from "./map-view";
import { PageLink } from "./page-link";
import "./dataset-page.css";
import "./analysis-view.css";

interface DatasetPageProps {
  dataset: Dataset;
  city: CityDefinition | undefined;
  checks: Checks;
  route: Extract<Route, { page: "dataset" }>;
  navigate: Navigation["navigate"];
  theme: ResolvedTheme;
  onCopy: (text: string) => void;
  onShare: (dataset: Dataset) => void;
  onError: (message: string) => void;
}

/** One dataset: its findings as a list beside a map, or their analysis. */
export function DatasetPage({
  dataset,
  city,
  checks,
  route,
  navigate,
  theme,
  onCopy,
  onShare,
  onError,
}: DatasetPageProps) {
  const { t, language, translateMessage } = useI18n();
  const check = checks.checks[dataset.id];
  const { run } = checks;
  const { view, findingId } = route;
  const outcome = check?.outcome;
  const allFindings = check?.findings;
  const matchRadiusM = check?.matchRadiusM ?? datasetMatchRadiusM(dataset);
  const running = check?.running ?? false;

  // Opening a dataset is the request to compare it. A failed comparison waits
  // for the retry button instead of hammering the servers.
  const needsRun = !running && !outcome && check?.error === undefined;
  useEffect(() => {
    if (needsRun) run(dataset);
  }, [needsRun, run, dataset]);

  const counts = useMemo(
    () => (outcome ? countBuckets(outcome.result) : undefined),
    [outcome],
  );
  const [chosen, setChosen] = useState<Partial<ListSettings>>({});
  const settings = useMemo<ListSettings>(
    () => ({
      visibility: initialResultBucketVisibility(dataset, counts),
      search: "",
      tagKey: null,
      sort: "bucket",
      origin: null,
      ...chosen,
    }),
    [chosen, counts, dataset],
  );
  const changeSettings = useCallback(
    (change: Partial<ListSettings>) =>
      setChosen((current) => ({ ...current, ...change })),
    [],
  );

  const findings = useMemo(
    () =>
      sortFindings(
        filterFindings(allFindings ?? [], settings),
        settings.sort,
        language,
        settings.origin,
      ),
    [allFindings, settings, language],
  );
  const selected = useMemo(
    () => allFindings?.find((finding) => finding.id === findingId),
    [allFindings, findingId],
  );
  const selectedIndex = selected ? findings.indexOf(selected) : -1;
  // A linked finding is drawn even when the filter would hide it.
  const mapFindings = useMemo(
    () => (selected && selectedIndex < 0 ? [...findings, selected] : findings),
    [findings, selected, selectedIndex],
  );

  const [mapExpanded, setMapExpanded] = useState(false);
  const lastSelectedId = useRef<string | undefined>(undefined);
  if (selected) lastSelectedId.current = selected.id;

  const goTo = useCallback(
    (
      change: { view?: DatasetView; findingId?: string },
      options?: { replace?: boolean },
    ) =>
      navigate(
        { page: "dataset", datasetId: dataset.id, view: "map", ...change },
        options,
      ),
    [navigate, dataset.id],
  );

  // Stepping between findings replaces the entry, so "back" leads to the list.
  const select = useCallback(
    (id: string) => goTo({ findingId: id }, { replace: findingId !== undefined }),
    [goTo, findingId],
  );
  const close = useCallback(() => {
    goTo({});
    const id = lastSelectedId.current;
    if (id === undefined) return;
    // The list is back in the document after the next render.
    requestAnimationFrame(() => document.getElementById(findingRowId(id))?.focus());
  }, [goTo]);
  const step = useCallback(
    (offset: 1 | -1) => {
      const next = findings[selectedIndex + offset];
      if (selectedIndex >= 0 && next) select(next.id);
    },
    [findings, selectedIndex, select],
  );

  useEffect(() => {
    if (!selected || view !== "map") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (
        event.target instanceof Element &&
        event.target.closest("input, select, textarea, dialog")
      ) {
        return;
      }
      if (event.key === "j") step(1);
      else if (event.key === "k") step(-1);
      else if (event.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selected, view, step, close]);

  function sortByDistance() {
    if (!navigator.geolocation) {
      onError(t("error.location"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) =>
        changeSettings({
          sort: "distance",
          origin: { lon: coords.longitude, lat: coords.latitude },
        }),
      () => onError(t("error.location")),
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 30_000 },
    );
  }

  function handleMapSelect(id: string | null) {
    if (id === null) {
      if (findingId !== undefined) goTo({});
      return;
    }
    setMapExpanded(false);
    select(id);
  }

  function exportFindings(format: "csv" | "geojson") {
    const attribution = `${datasetAttribution(dataset)}; © OpenStreetMap contributors (ODbL)`;
    const name = `lueckenfinder-${dataset.id}`;
    if (format === "csv") {
      // The byte order mark is what makes spreadsheets read umlauts correctly.
      const csv = `\uFEFF${findingsToCsv(findings, dataset, attribution)}`;
      downloadFile(`${name}.csv`, "text/csv;charset=utf-8", csv);
    } else {
      const geojson = findingsToGeoJson(findings, dataset, attribution);
      downloadFile(
        `${name}.geojson`,
        "application/geo+json",
        JSON.stringify(geojson, null, 2),
      );
    }
  }

  const tab = (id: DatasetView, label: string) => (
    <PageLink
      to={{ page: "dataset", datasetId: dataset.id, view: id }}
      navigate={navigate}
      aria-current={view === id ? "page" : undefined}
    >
      {label}
    </PageLink>
  );

  return (
    <div
      className="workspace"
      data-view={view}
      data-map-expanded={mapExpanded || undefined}
    >
      <header className="workspace__head">
        <PageLink
          to={{ page: "overview" }}
          navigate={navigate}
          className="workspace__back"
        >
          ← {t("dataset.all")}
        </PageLink>
        <h1>{shortDatasetLabel(dataset, city)}</h1>
        {counts && <CoverageSummary counts={counts} />}
        <nav className="tabs" aria-label={t("dataset.views")}>
          {tab("map", t("dataset.viewMap"))}
          {tab("analysis", t("dataset.viewAnalysis"))}
        </nav>
      </header>

      <div className="workspace__panel">
        {running && <Progress stage={check?.stage} />}
        {check?.error !== undefined && (
          <div className="notice notice--error" role="alert">
            <p>{friendlyError(check.error)}</p>
            <KernButton
              type="button"
              variant="secondary"
              onClick={() => run(dataset, { matchRadiusM })}
            >
              {t("actions.retry")}
            </KernButton>
          </div>
        )}
        {outcome?.warnings.map((warning) => (
          <p key={warning} className="notice">
            {translateMessage(warning)}
          </p>
        ))}

        {selected ? (
          <FindingDetail
            finding={selected}
            dataset={dataset}
            index={selectedIndex < 0 ? undefined : selectedIndex}
            total={findings.length}
            onStep={step}
            onClose={close}
            onCopy={onCopy}
          />
        ) : (
          counts && (
            <FindingList
              findings={findings}
              counts={counts}
              settings={settings}
              onSettingsChange={changeSettings}
              onSortByDistance={sortByDistance}
              onSelect={select}
              returnRef={lastSelectedId}
            />
          )
        )}

        {outcome && (
          <footer className="workspace__freshness">
            {freshnessLines(outcome.freshness).map((line) => (
              <p key={line}>{line}</p>
            ))}
            <button
              type="button"
              className="link-button"
              disabled={running}
              onClick={() => run(dataset, { matchRadiusM, refreshOsm: true })}
            >
              {t("freshness.refetchOsm")}
            </button>
          </footer>
        )}
      </div>

      {/* The map stays mounted behind the analysis and keeps its position. */}
      <div className="workspace__map" hidden={view !== "map"}>
        <MapView
          city={city}
          allFindings={allFindings}
          findings={mapFindings}
          selected={selected}
          onSelect={handleMapSelect}
          describe={(id) => {
            const finding = allFindings?.find((entry) => entry.id === id);
            return finding ? findingTitle(finding) : null;
          }}
          theme={theme}
        />
        {outcome && (
          <p className="map-key">
            <span>
              <i className="map-key__official" /> {t("map.officialPosition")}
            </span>
            <span>
              <i className="map-key__osm" /> {t("map.osmPosition")}
            </span>
          </p>
        )}
        <button
          type="button"
          className="map-expand"
          aria-pressed={mapExpanded}
          onClick={() => setMapExpanded((value) => !value)}
        >
          {t(mapExpanded ? "map.showList" : "map.enlarge")}
        </button>
      </div>

      {view === "analysis" && (
        <div className="workspace__analysis">
          {outcome ? (
            <AnalysisView
              dataset={dataset}
              outcome={outcome}
              matchRadiusM={matchRadiusM}
              running={running}
              onMatchRadiusChange={(radius) => run(dataset, { matchRadiusM: radius })}
              onShowTag={(tagKey) => {
                changeSettings({
                  tagKey,
                  visibility: {
                    ...settings.visibility,
                    needsTagging: true,
                    valueConflicts: true,
                  },
                });
                goTo({});
              }}
              exportCount={findings.length}
              onExport={exportFindings}
              onShare={() => onShare(dataset)}
              overpassTurboUrl={overpassTurboLink(dataset, cityViewState(city))}
            />
          ) : (
            running && <Progress stage={check?.stage} />
          )}
        </div>
      )}
    </div>
  );
}

function CoverageSummary({ counts }: { counts: BucketCounts }) {
  const { t, formatNumber } = useI18n();
  const total = officialCount(counts);
  return (
    <div className="coverage-summary">
      <p>
        {t("dataset.coverage", {
          found: formatNumber(total - counts.missingInOsm),
          total: formatNumber(total),
        })}
      </p>
      <CoverageBar counts={counts} />
    </div>
  );
}

function Progress({ stage }: { stage: ComparisonStage | undefined }) {
  return (
    <div className="progress" role="status">
      <span className="progress__loader" aria-hidden="true">
        <KernLoader />
      </span>
      {stageLabel(stage)}
    </div>
  );
}

function stageLabel(stage: ComparisonStage | undefined): string {
  switch (stage?.type) {
    case "osm":
      return translate("status.queryingOsm", {
        count: formatCount(stage.officialCount),
      });
    case "broad-match":
      return translate("status.checkingPartial");
    case "conflate":
      return translate("status.comparing");
    default:
      return translate("status.loadingOfficial");
  }
}
