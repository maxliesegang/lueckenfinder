import { KernButton } from "@kern-ux-annex/kern-react-kit";
import { useI18n } from "../hooks/use-i18n";
import type { Navigation } from "../hooks/use-route";
import type { PackLibrary } from "../packs";
import type { Dataset, DatasetDefinition } from "../types";
import { CityPackForm } from "./city-pack-form";
import { DatasetSourceForm } from "./dataset-source-form";
import { PageLink } from "./page-link";

interface SourcesPageProps {
  customDatasets: readonly Dataset[];
  onSave: (definition: DatasetDefinition) => boolean;
  onShare: (definition: DatasetDefinition) => void;
  onRemove: (dataset: Dataset) => void;
  packLibrary: PackLibrary;
  navigate: Navigation["navigate"];
}

/** Everything the user can bring along: whole cities and single datasets. */
export function SourcesPage({
  customDatasets,
  onSave,
  onShare,
  onRemove,
  packLibrary,
  navigate,
}: SourcesPageProps) {
  const { t } = useI18n();
  return (
    <div className="page page--narrow">
      <h1>{t("nav.sources")}</h1>
      <p className="page__lead">{t("sources.lead")}</p>

      {customDatasets.length > 0 && (
        <section className="card">
          <h2>{t("sources.saved")}</h2>
          <ul className="source-list">
            {customDatasets.map((dataset) => (
              <li key={dataset.id}>
                <PageLink
                  to={{ page: "dataset", datasetId: dataset.id, view: "map" }}
                  navigate={navigate}
                >
                  {dataset.label}
                </PageLink>
                <span className="button-row">
                  <KernButton
                    type="button"
                    variant="tertiary"
                    onClick={() => onShare(dataset)}
                  >
                    {t("actions.copyShareLink")}
                  </KernButton>
                  <KernButton
                    type="button"
                    variant="tertiary"
                    alt={`${t("actions.remove")}: ${dataset.label}`}
                    onClick={() => onRemove(dataset)}
                  >
                    {t("actions.remove")}
                  </KernButton>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <DatasetSourceForm onSaveDefinition={onSave} onShareDefinition={onShare} />
      </section>
      <section className="card">
        <CityPackForm packLibrary={packLibrary} />
      </section>
    </div>
  );
}
