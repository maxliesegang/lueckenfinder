import { datasetAttribution } from "../dataset-attribution";
import { useI18n } from "../hooks/use-i18n";
import type { Dataset } from "../types";

export function DatasetSourceInfo({ dataset }: { dataset: Dataset }) {
  const { t } = useI18n();
  return (
    <p className="attribution">
      {datasetAttribution(dataset)}
      {dataset.sourceUrl && (
        <>
          {" "}
          <a href={dataset.sourceUrl} target="_blank" rel="noreferrer">
            {t("dataset.sourceLink")}
          </a>
        </>
      )}
    </p>
  );
}
