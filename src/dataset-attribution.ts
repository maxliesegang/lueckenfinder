import { CUSTOM_DATASET_ATTRIBUTION } from "./custom-dataset";
import { t } from "./i18n";
import type { Dataset } from "./types";

const LEGACY_CUSTOM_ATTRIBUTIONS = new Set([
  "Custom source — verify licence before editing OSM.",
  "Eigene Quelle — Lizenz vor der Bearbeitung von OSM prüfen.",
]);

/** The source credit to show; a custom dataset's placeholder is translated. */
export function datasetAttribution(dataset: Dataset): string {
  if (
    dataset.source === "custom" &&
    (dataset.attribution === CUSTOM_DATASET_ATTRIBUTION ||
      LEGACY_CUSTOM_ATTRIBUTIONS.has(dataset.attribution))
  ) {
    return t("source.customAttribution");
  }
  return dataset.attribution;
}
