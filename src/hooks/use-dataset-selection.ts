import { useCallback, useEffect, useMemo, useState } from "react";
import { datasetMatchRadiusM } from "../constraints";
import type { Dataset } from "../types";

export interface DatasetSelection {
  selectedDataset: Dataset | undefined;
  selectedDatasetId: string | undefined;
  matchRadius: number;
  setMatchRadius: (matchRadius: number) => void;
  selectDataset: (datasetId: string) => void;
  selectDatasetEntry: (dataset: Dataset) => void;
  selectFirstAvailableDataset: (excludedDatasetId?: string) => void;
}

/**
 * Keeps the selected dataset in sync with the currently available catalog and
 * owns the match radius. Selecting a dataset resets dependent UI and applies
 * the dataset's own radius: what suits sparse recycling containers pairs dense
 * bike racks with their neighbours. The user may still change it afterwards.
 */
export function useDatasetSelection(
  datasets: readonly Dataset[],
  resetSelectionState: () => void,
): DatasetSelection {
  const [selectedDatasetId, setSelectedDatasetId] = useState<string | undefined>(
    () => datasets[0]?.id,
  );
  const [matchRadius, setMatchRadius] = useState<number>(() =>
    datasetMatchRadiusM(datasets[0]),
  );

  const selectedDataset = useMemo(
    () => datasets.find((dataset) => dataset.id === selectedDatasetId),
    [datasets, selectedDatasetId],
  );

  const applySelection = useCallback(
    (dataset: Dataset | undefined) => {
      resetSelectionState();
      setSelectedDatasetId(dataset?.id);
      setMatchRadius(datasetMatchRadiusM(dataset));
    },
    [resetSelectionState],
  );

  const selectDataset = useCallback(
    (datasetId: string) => {
      applySelection(datasets.find((dataset) => dataset.id === datasetId));
    },
    [applySelection, datasets],
  );

  const selectFirstAvailableDataset = useCallback(
    (excludedDatasetId?: string) => {
      applySelection(datasets.find((dataset) => dataset.id !== excludedDatasetId));
    },
    [applySelection, datasets],
  );

  useEffect(() => {
    if (selectedDatasetId !== undefined && selectedDataset === undefined) {
      selectFirstAvailableDataset();
    }
  }, [selectFirstAvailableDataset, selectedDataset, selectedDatasetId]);

  return {
    selectedDataset,
    selectedDatasetId,
    matchRadius,
    setMatchRadius,
    selectDataset,
    selectDatasetEntry: applySelection,
    selectFirstAvailableDataset,
  };
}
