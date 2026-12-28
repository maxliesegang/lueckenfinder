import { useCallback, useEffect, useMemo, useRef } from "react";
import { readRequestedCityId } from "./city-selection";
import { AppHeader } from "./components/app-header";
import { DatasetPage } from "./components/dataset-page";
import { HelpPage } from "./components/help-page";
import { OverviewPage } from "./components/overview-page";
import { PageLink } from "./components/page-link";
import { SettingsDialog } from "./components/settings-dialog";
import { SourcesPage } from "./components/sources-page";
import { StatusToast } from "./components/status-toast";
import { decodeShareLink, encodeShareLink } from "./datasets";
import { friendlyError } from "./error-message";
import { CLIPBOARD_UNAVAILABLE } from "./errors";
import { useChecks } from "./hooks/use-checks";
import { useCitySelection } from "./hooks/use-city-selection";
import { useDatasets } from "./hooks/use-datasets";
import { useI18n } from "./hooks/use-i18n";
import { usePackLibrary } from "./hooks/use-pack-library";
import { useRoute } from "./hooks/use-route";
import { useStatus } from "./hooks/use-status";
import { useTheme } from "./hooks/use-theme";
import { buildCatalog, type PackLibrary } from "./packs";
import { parseRoute, type Route } from "./route";
import { SITE } from "./site";
import type { CityPack, Dataset, DatasetDefinition } from "./types";

/** A share link made before datasets had their own page opens the dataset too. */
function initialRoute(): Route {
  const route = parseRoute(window.location.href);
  const shared = route.page === "overview" ? decodeShareLink() : null;
  return shared ? { page: "dataset", datasetId: shared.id, view: "map" } : route;
}

export function App() {
  const { t, language } = useI18n();
  const { themePreference, setThemePreference, theme } = useTheme();
  const {
    datasets: storedDatasets,
    addCustomDataset,
    removeCustomDataset,
  } = useDatasets();
  const { message, notify } = useStatus();
  const { route, navigate } = useRoute(initialRoute);

  const reportError = useCallback(
    (error: unknown) => {
      notify(t("status.error", { message: friendlyError(error) }), 10_000);
    },
    [notify, t],
  );

  const packLibrary = usePackLibrary(reportError);
  const { cities, datasets } = useMemo(
    () => buildCatalog(storedDatasets, packLibrary.activePacks),
    [storedDatasets, packLibrary.activePacks],
  );
  const { selectedCity, cityDatasets, selectCity } = useCitySelection(datasets, cities);
  const checks = useChecks(cities);

  const dataset =
    route.page === "dataset"
      ? datasets.find((entry) => entry.id === route.datasetId)
      : undefined;

  // A link may name a dataset of another city than the one last looked at.
  const datasetCityId = dataset?.cityId;
  useEffect(() => {
    if (datasetCityId) selectCity(datasetCityId);
  }, [datasetCityId, selectCity]);

  useEffect(() => {
    const onPopState = () => {
      const cityId = readRequestedCityId();
      if (cityId) selectCity(cityId);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [selectCity]);

  const pageTitle =
    route.page === "sources" || route.page === "help"
      ? t(`nav.${route.page}`)
      : dataset?.label;
  useEffect(() => {
    document.documentElement.lang = language;
    document.title = pageTitle ? `${pageTitle} – ${SITE.name}` : t("app.title");
  }, [language, pageTitle, t]);

  // A new page starts at its top, for scrolling and for screen readers alike.
  const mainRef = useRef<HTMLElement>(null);
  const pageKey = route.page === "dataset" ? route.datasetId : route.page;
  const shownPage = useRef(pageKey);
  useEffect(() => {
    if (shownPage.current === pageKey) return;
    shownPage.current = pageKey;
    mainRef.current?.scrollTo(0, 0);
    mainRef.current?.focus();
  }, [pageKey]);

  const copyText = useCallback(
    async (text: string, confirmation: string) => {
      try {
        if (!navigator.clipboard) throw new Error(CLIPBOARD_UNAVAILABLE);
        await navigator.clipboard.writeText(text);
        notify(confirmation);
      } catch (error) {
        reportError(error);
      }
    },
    [notify, reportError],
  );

  /** A custom dataset travels inside its link; every other one has an address. */
  function shareDataset(entry: Dataset) {
    if (entry.source === "custom") shareDefinition(entry);
    else void copyText(window.location.href, t("status.shareCopied"));
  }

  function shareDefinition(definition: DatasetDefinition) {
    try {
      void copyText(encodeShareLink(definition), t("status.shareCopied"));
    } catch (error) {
      reportError(error);
    }
  }

  function saveDefinition(definition: DatasetDefinition): boolean {
    try {
      const saved = addCustomDataset(definition);
      navigate({ page: "dataset", datasetId: saved.id, view: "map" });
      return true;
    } catch (error) {
      reportError(error);
      return false;
    }
  }

  function removeDataset(entry: Dataset) {
    if (window.confirm(t("sources.confirmRemove", { label: entry.label }))) {
      removeCustomDataset(entry.id);
    }
  }

  // Adding a city leads to it: that is the place the user just asked for.
  function showAddedPack(pack: CityPack) {
    selectCity(pack.city.id);
    navigate({ page: "overview" });
    notify(t("pack.imported", { city: pack.city.name, count: pack.datasets.length }));
  }

  /** The pack library the UI sees: storage actions plus their status reporting. */
  const reportingPackLibrary: PackLibrary = {
    ...packLibrary,
    importPack: async (url) => {
      try {
        const pack = await packLibrary.importPack(url);
        showAddedPack(pack);
        return pack;
      } catch (error) {
        reportError(error);
        throw error;
      }
    },
    saveSessionPack: () => {
      const pack = packLibrary.sessionPack;
      if (!pack) return;
      try {
        packLibrary.saveSessionPack();
        showAddedPack(pack);
      } catch (error) {
        reportError(error);
      }
    },
    removePack: (cityId) => {
      const pack = packLibrary.activePacks.find((entry) => entry.city.id === cityId);
      packLibrary.removePack(cityId);
      if (pack) notify(t("pack.removed", { city: pack.city.name }));
    },
  };

  return (
    <div id="app">
      <a href="#main" className="skip-link">
        {t("app.skipToContent")}
      </a>
      <AppHeader route={route} navigate={navigate}>
        <SettingsDialog
          themePreference={themePreference}
          onThemePreferenceChange={setThemePreference}
        />
      </AppHeader>

      <main id="main" ref={mainRef} tabIndex={-1}>
        {route.page === "overview" && (
          <OverviewPage
            city={selectedCity}
            cities={cities}
            onSelectCity={selectCity}
            datasets={cityDatasets}
            checks={checks}
            navigate={navigate}
          />
        )}
        {route.page === "dataset" &&
          (dataset ? (
            <DatasetPage
              key={dataset.id}
              dataset={dataset}
              city={selectedCity}
              checks={checks}
              route={route}
              navigate={navigate}
              theme={theme}
              onCopy={(text) => void copyText(text, t("status.tagsCopied"))}
              onShare={shareDataset}
              onError={notify}
            />
          ) : (
            <div className="page page--narrow">
              <h1>{t("dataset.notFound")}</h1>
              <p>{t("dataset.notFoundHint")}</p>
              <PageLink to={{ page: "overview" }} navigate={navigate}>
                {t("dataset.all")}
              </PageLink>
            </div>
          ))}
        {route.page === "sources" && (
          <SourcesPage
            customDatasets={storedDatasets.filter((entry) => entry.source === "custom")}
            onSave={saveDefinition}
            onShare={shareDefinition}
            onRemove={removeDataset}
            packLibrary={reportingPackLibrary}
            navigate={navigate}
          />
        )}
        {route.page === "help" && <HelpPage />}
      </main>
      <StatusToast message={message} />
    </div>
  );
}
