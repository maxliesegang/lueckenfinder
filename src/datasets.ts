import {
  decodeSharePayload,
  decodeStoragePayload,
  encodeSharePayload,
  encodeStoragePayload,
  storedDatasetEntries,
} from "./dataset-codec";
import { parseDatasetDefinition } from "./dataset-definition";
import { DATASET_INVALID } from "./errors";
import { PRESET_DATASET_IDS, PRESET_DATASETS } from "./presets";
import { replaceStoredPayload, type StoredList } from "./stored-list";
import type { Dataset, DatasetDefinition } from "./types";
import { isRecord } from "./validation";

const STORAGE_KEY = "lueckenfinder:datasets";

// ---- Custom datasets (the ONLY thing we persist) --------------------------

function readStoredDatasets(): StoredList<Dataset> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(STORAGE_KEY);
  } catch {
    // Treated like empty storage.
  }
  if (!raw) return { items: [], unreadable: [] };

  const { items, unreadable } = decodeStoragePayload(raw);
  const isReserved = ({ id }: DatasetDefinition) => PRESET_DATASET_IDS.has(id);
  return {
    items: items
      .filter((definition) => !isReserved(definition))
      .map((definition) => ({ ...definition, source: "custom" })),
    unreadable: [...unreadable, ...items.filter(isReserved)],
  };
}

function saveCustomDatasets(datasets: Dataset[], unreadable: unknown[]): void {
  replaceStoredPayload(
    STORAGE_KEY,
    encodeStoragePayload(datasets, unreadable),
    storedDatasetEntries,
  );
}

/**
 * Validate a would-be custom dataset: it must be well-formed and must not
 * reuse a shipped preset ID, so runtime additions can never shadow curated,
 * reviewed data.
 */
function parseCustomDefinition(input: DatasetDefinition): DatasetDefinition {
  const definition = parseDatasetDefinition(input);
  if (!definition) throw new TypeError(DATASET_INVALID);
  if (PRESET_DATASET_IDS.has(definition.id)) {
    throw new Error(`Dataset ID "${definition.id}" is reserved by a preset`);
  }
  return definition;
}

export function addCustomDataset(definitionInput: DatasetDefinition): Dataset {
  const definition = parseCustomDefinition(definitionInput);
  const customDataset: Dataset = { ...definition, source: "custom" };
  const { items, unreadable } = readStoredDatasets();
  // Saving under an ID supersedes an entry of that ID that could not be read.
  saveCustomDatasets(
    [...items.filter((dataset) => dataset.id !== customDataset.id), customDataset],
    unreadable.filter((entry) => !(isRecord(entry) && entry.id === customDataset.id)),
  );
  return customDataset;
}

export function removeCustomDataset(datasetId: string): void {
  const { items, unreadable } = readStoredDatasets();
  saveCustomDatasets(
    items.filter((dataset) => dataset.id !== datasetId),
    unreadable,
  );
}

// ---- Shareable links (no persistence required) ----------------------------
// A custom dataset can be encoded into the URL hash so it can be bookmarked or
// shared without being "saved" anywhere. #d=<base64url(json)>

export function encodeShareLink(definitionInput: DatasetDefinition): string {
  const definition = parseCustomDefinition(definitionInput);
  const url = new URL(window.location.href);
  url.hash = `d=${encodeSharePayload(definition)}`;
  return url.toString();
}

export function decodeShareLink(): Dataset | null {
  const match = /[#&]d=([^&]+)/.exec(window.location.hash);
  if (!match) return null;
  const definition = decodeSharePayload(match[1]);
  if (!definition || PRESET_DATASET_IDS.has(definition.id)) return null;
  return { ...definition, source: "custom" };
}

// ---- Combined view --------------------------------------------------------

export function allDatasets(): Dataset[] {
  const sharedDataset = decodeShareLink();
  const customDatasets = readStoredDatasets().items;
  const sharedDatasets =
    sharedDataset && !customDatasets.some((dataset) => dataset.id === sharedDataset.id)
      ? [sharedDataset]
      : [];
  return [...PRESET_DATASETS, ...customDatasets, ...sharedDatasets];
}

export function filterAndSortDatasets(
  datasets: Dataset[],
  searchQuery: string,
  locale: string,
): Dataset[] {
  const needle = searchQuery.trim().toLocaleLowerCase(locale);
  return [...datasets]
    .filter(
      (dataset) =>
        needle.length === 0 || dataset.label.toLocaleLowerCase(locale).includes(needle),
    )
    .sort((a, b) => a.label.localeCompare(b.label, locale));
}

/**
 * A dataset's name without the city it is listed under: "Spielplätze Karlsruhe"
 * is just "Spielplätze" on Karlsruhe's own page.
 */
export function shortDatasetLabel(
  dataset: Pick<Dataset, "label" | "cityId">,
  city: { id: string; name: string } | undefined,
): string {
  const { label } = dataset;
  if (!city || dataset.cityId !== city.id || !label.endsWith(` ${city.name}`)) {
    return label;
  }
  return label.slice(0, -city.name.length).trim() || label;
}
