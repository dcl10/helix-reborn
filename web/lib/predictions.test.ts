import { afterEach, describe, expect, it, vi } from "vitest";

import type { PipelineSpec } from "@/lib/pipelines";
import {
  formatPreviewValue,
  listPredictions,
  MAX_PREDICTION_BYTES,
  predict,
  requiredColumns,
  templateCsvUrl,
  validatePredictionFile,
} from "@/lib/predictions";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function spec(overrides: Partial<PipelineSpec> = {}): PipelineSpec {
  return {
    problem_type: "regression",
    target_column: "y",
    feature_columns: ["a", "b"],
    id_column: null,
    split: { test_size: 0.2, random_seed: 42, cv_folds: 5 },
    steps: [],
    model: { step: "random_forest_regressor", params: {} },
    search: null,
    ...overrides,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("requiredColumns", () => {
  it("lists the feature columns in order when there's no ID column", () => {
    expect(requiredColumns(spec())).toEqual(["a", "b"]);
  });

  it("puts the ID column first when the pipeline has one", () => {
    expect(requiredColumns(spec({ id_column: "row_id" }))).toEqual([
      "row_id",
      "a",
      "b",
    ]);
  });
});

describe("templateCsvUrl", () => {
  it("builds a header-only CSV with the ID column then the features, in order", async () => {
    const url = templateCsvUrl(spec({ id_column: "row_id" }));
    const response = await fetch(url);
    expect(await response.text()).toBe("row_id,a,b\n");
  });
});

describe("validatePredictionFile", () => {
  it("rejects a non-CSV file", () => {
    const file = new File(["x"], "data.txt", { type: "text/plain" });
    expect(validatePredictionFile(file)).toBe("Choose a CSV file.");
  });

  it("rejects a file over the 10 MB limit", () => {
    const file = new File(["x"], "data.csv", { type: "text/csv" });
    Object.defineProperty(file, "size", { value: MAX_PREDICTION_BYTES + 1 });
    expect(validatePredictionFile(file)).toBe(
      "That file is larger than the 10 MB limit.",
    );
  });

  it("accepts a CSV file within the limit", () => {
    const file = new File(["a,b\n1,2"], "data.csv", { type: "text/csv" });
    expect(validatePredictionFile(file)).toBeNull();
  });
});

describe("formatPreviewValue", () => {
  it("formats a probability column's number to 3 decimal places", () => {
    expect(formatPreviewValue("probability_1", 0.123456)).toBe("0.123");
  });

  it("leaves a non-probability column's number as-is", () => {
    expect(formatPreviewValue("a", 1.23456)).toBe("1.23456");
  });

  it("renders a string value as-is", () => {
    expect(formatPreviewValue("label", "cat")).toBe("cat");
  });

  it("renders null as an em dash", () => {
    expect(formatPreviewValue("a", null)).toBe("—");
  });
});

describe("predict", () => {
  it("sends the file as FormData to the run's predictions endpoint", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          predictionId: "pr-1",
          runId: "run-1",
          rowCount: 1,
          artifactId: "art-1",
          columns: ["a"],
          preview: [{ a: 1 }],
        },
        201,
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    const file = new File(["a\n1"], "data.csv", { type: "text/csv" });
    await predict("exp-1", "run-1", file);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/proxy/experiments/exp-1/runs/run-1/predictions");
    expect(init.method).toBe("POST");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.body as FormData).get("file")).toBe(file);
  });
});

describe("listPredictions", () => {
  it("gets the experiment's past predictions", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse([], 200));
    vi.stubGlobal("fetch", fetchMock);

    await listPredictions("exp-1");

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/proxy/experiments/exp-1/predictions",
      expect.anything(),
    );
  });
});
