import type { Prediction } from "@/lib/predictions";

/**
 * A prediction for tests.
 * @param overrides - fields to change
 * @returns the prediction
 */
export function makePrediction(
  overrides: Partial<Prediction> = {},
): Prediction {
  return {
    predictionId: "pr-1",
    runId: "run-1",
    rowCount: 2,
    artifactId: "art-1",
    columns: ["a", "probability_1"],
    preview: [
      { a: 1, probability_1: 0.123456 },
      { a: 2, probability_1: 0.654321 },
    ],
    ...overrides,
  };
}
