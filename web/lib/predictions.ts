import { apiFetch } from "@/lib/api";
import type { Artifact } from "@/lib/eda";
import type { PipelineSpec } from "@/lib/pipelines";

/** The prefix of a classification probability column; formatted to 3 decimal places in the preview. */
export const PROBABILITY_COLUMN_PREFIX = "probability_";

/** Largest CSV upload accepted, checked client-side before the API's own 10 MB limit. */
export const MAX_PREDICTION_BYTES = 10 * 1024 * 1024;

/** The result of predicting on an uploaded CSV (`PredictionResponse`). */
export interface Prediction {
  predictionId: string;
  runId: string;
  rowCount: number;
  artifactId: string;
  columns: string[];
  preview: Record<string, string | number | null>[];
}

/**
 * Predicts with a succeeded run's model on an uploaded CSV. The API answers 400 for an unusable upload (missing
 * columns, bad values; `errors.file`), 409 when the run hasn't succeeded, and 413 when the file is over the API's
 * limit.
 * @param experimentId - the experiment ID
 * @param runId - the run whose model to predict with
 * @param file - the CSV to predict on
 * @returns the prediction
 */
export function predict(
  experimentId: string,
  runId: string,
  file: File,
): Promise<Prediction> {
  const body = new FormData();
  body.append("file", file);

  return apiFetch<Prediction>(
    `/experiments/${encodeURIComponent(experimentId)}/runs/${encodeURIComponent(runId)}/predictions`,
    { method: "POST", body },
  );
}

/**
 * Lists an experiment's past predictions, oldest first.
 * @param experimentId - the experiment ID
 * @returns the prediction artifacts
 */
export function listPredictions(experimentId: string): Promise<Artifact[]> {
  return apiFetch<Artifact[]>(
    `/experiments/${encodeURIComponent(experimentId)}/predictions`,
  );
}

/**
 * Checks an upload client-side before it's sent: must be a `.csv` file no larger than {@link MAX_PREDICTION_BYTES}.
 * @param file - the chosen file
 * @returns an error message, or null when the file is fine to upload
 */
export function validatePredictionFile(file: File): string | null {
  if (!file.name.toLowerCase().endsWith(".csv")) {
    return "Choose a CSV file.";
  }
  if (file.size > MAX_PREDICTION_BYTES) {
    return `That file is larger than the ${MAX_PREDICTION_BYTES / (1024 * 1024)} MB limit.`;
  }
  return null;
}

/**
 * The columns a run's model needs: the ID column (if the pipeline has one), then the feature columns, in order.
 * @param spec - the run's pipeline spec
 * @returns the required column names, in order
 */
export function requiredColumns(spec: PipelineSpec): string[] {
  return [...(spec.id_column ? [spec.id_column] : []), ...spec.feature_columns];
}

/**
 * Builds a header-only template CSV for a run's required columns, as a downloadable object URL. The caller must
 * revoke the URL (e.g. `URL.revokeObjectURL`) once the download has started.
 * @param spec - the run's pipeline spec
 * @returns the object URL
 */
export function templateCsvUrl(spec: PipelineSpec): string {
  const csv = `${requiredColumns(spec).join(",")}\n`;
  return URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
}

/**
 * Formats a preview cell: a probability column's number to 3 decimal places, everything else as-is.
 * @param column - the column name
 * @param value - the cell's value
 * @returns the text to show, or `—` for null
 */
export function formatPreviewValue(
  column: string,
  value: string | number | null,
): string {
  if (value === null) return "—";
  if (
    typeof value === "number" &&
    column.startsWith(PROBABILITY_COLUMN_PREFIX)
  ) {
    return value.toFixed(3);
  }
  return String(value);
}
