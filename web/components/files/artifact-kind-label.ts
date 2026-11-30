import type { ArtifactKind } from "@/lib/eda";

/** A friendly label for each {@link ArtifactKind}, for the Files table. */
export const ARTIFACT_KIND_LABELS: Record<ArtifactKind, string> = {
  dataset: "Dataset",
  edaPlot: "EDA plot",
  edaTable: "EDA table",
  model: "Model",
  modelMetadata: "Model metadata",
  split: "Train/test split",
  cvMetrics: "Cross-validation metrics",
  metrics: "Metrics",
  evaluationPlot: "Evaluation plot",
  evaluationTable: "Evaluation table",
  predictions: "Predictions",
};

/** A group of kinds, for the Files tab's filter. */
export interface ArtifactKindGroup {
  label: string;
  kinds: ArtifactKind[];
}

/** The Files tab's filter groups, in display order, covering every {@link ArtifactKind}. */
export const ARTIFACT_KIND_GROUPS: ArtifactKindGroup[] = [
  { label: "Data", kinds: ["dataset"] },
  { label: "EDA", kinds: ["edaPlot", "edaTable"] },
  { label: "Models", kinds: ["model", "modelMetadata", "split", "cvMetrics"] },
  {
    label: "Evaluations",
    kinds: ["metrics", "evaluationPlot", "evaluationTable"],
  },
  { label: "Predictions", kinds: ["predictions"] },
];

/**
 * The filter group a kind belongs to.
 * @param kind - the artifact kind
 * @returns the group's label
 */
export function artifactKindGroup(kind: ArtifactKind): string {
  return (
    ARTIFACT_KIND_GROUPS.find((group) => group.kinds.includes(kind))?.label ??
    "Other"
  );
}
