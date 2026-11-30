import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  bestRun,
  ExperimentOverview,
} from "@/components/experiments/experiment-overview";
import { Providers } from "@/components/providers";
import { makeRun, resultFor } from "@/components/runs/test-runs";
import type { Artifact } from "@/lib/eda";
import type { Experiment } from "@/lib/experiments";
import type { Pipeline } from "@/lib/pipelines";
import type { Run } from "@/lib/runs";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeExperiment(overrides: Partial<Experiment> = {}): Experiment {
  return {
    id: "exp-1",
    name: "Exp 1",
    description: null,
    ownerSub: "user-1",
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
    dataset: null,
    ...overrides,
  };
}

function makePipeline(overrides: Partial<Pipeline> = {}): Pipeline {
  return {
    id: "p-1",
    name: "RF baseline",
    spec: {
      problem_type: "regression",
      target_column: "y",
      feature_columns: ["a"],
      id_column: null,
      split: { test_size: 0.2, random_seed: 42, cv_folds: 5 },
      steps: [],
      model: { step: "random_forest_regressor", params: {} },
      search: null,
    },
    createdAt: "2026-11-01T10:00:00Z",
    updatedAt: "2026-11-01T10:00:00Z",
    ...overrides,
  };
}

function makeArtifact(overrides: Partial<Artifact> = {}): Artifact {
  return {
    id: "a-1",
    kind: "edaPlot",
    title: "target_distribution.png",
    contentType: "image/png",
    sizeBytes: 100,
    sourceType: "eda",
    sourceId: null,
    createdAt: "2026-11-01T10:00:00Z",
    fileName: "target_distribution.png",
    ...overrides,
  };
}

interface Stubs {
  experiment?: Experiment;
  pipelines?: Pipeline[];
  runs?: Run[];
  evaluations?: unknown[];
  artifacts?: Artifact[];
}

function stubApi({
  experiment = makeExperiment(),
  pipelines = [],
  runs = [],
  evaluations = [],
  artifacts = [],
}: Stubs) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) => {
      if (url.includes("/pipelines")) return Promise.resolve(json(pipelines));
      if (url.includes("/runs")) return Promise.resolve(json(runs));
      if (url.includes("/evaluations"))
        return Promise.resolve(json(evaluations));
      if (url.includes("/artifacts")) return Promise.resolve(json(artifacts));
      return Promise.resolve(json(experiment));
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("ExperimentOverview", () => {
  it("handles an empty experiment: no dataset, no runs", async () => {
    stubApi({});

    render(
      <Providers>
        <ExperimentOverview experimentId="exp-1" />
      </Providers>,
    );

    expect(
      await screen.findByText("No dataset uploaded yet."),
    ).toBeInTheDocument();
    expect(screen.getByText("No pipelines yet.")).toBeInTheDocument();
    expect(screen.getByText("No runs yet.")).toBeInTheDocument();
    expect(screen.getByText("No evaluations yet.")).toBeInTheDocument();
    expect(screen.getByText("No plots yet.")).toBeInTheDocument();
  });

  it("shows the dataset's summary when there is one", async () => {
    stubApi({
      experiment: makeExperiment({
        dataset: {
          id: "ds-1",
          fileName: "data.csv",
          sizeBytes: 100,
          rowCount: 42,
          createdAt: "2026-11-01T10:00:00Z",
          columns: [],
        },
      }),
    });

    render(
      <Providers>
        <ExperimentOverview experimentId="exp-1" />
      </Providers>,
    );

    expect(await screen.findByText("data.csv")).toBeInTheDocument();
    expect(screen.getByText("42")).toBeInTheDocument();
  });

  it("links the archive download to the archive endpoint", async () => {
    stubApi({});

    render(
      <Providers>
        <ExperimentOverview experimentId="exp-1" />
      </Providers>,
    );

    expect(
      await screen.findByRole("link", { name: /Download everything/ }),
    ).toHaveAttribute("href", "/api/proxy/experiments/exp-1/archive");
  });

  it("shows the newest plots in the Recent plots card", async () => {
    stubApi({
      artifacts: [
        makeArtifact({ id: "a-1", title: "old.png", createdAt: "2026-11-01T10:00:00Z" }),
        makeArtifact({ id: "a-2", title: "new.png", createdAt: "2026-11-02T10:00:00Z" }),
        makeArtifact({
          id: "a-3",
          title: "dataset.csv",
          kind: "dataset",
          contentType: "text/csv",
        }),
      ],
    });

    render(
      <Providers>
        <ExperimentOverview experimentId="exp-1" />
      </Providers>,
    );

    expect(await screen.findByAltText("new.png")).toBeInTheDocument();
    expect(screen.getByAltText("old.png")).toBeInTheDocument();
    expect(screen.queryByAltText("dataset.csv")).not.toBeInTheDocument();
  });
});

describe("bestRun", () => {
  it("picks the run with the highest accuracy for classification", () => {
    const low = makeRun({
      id: "run-low",
      status: "succeeded",
      spec: {
        ...makeRun().spec,
        problem_type: "classification",
      },
      result: resultFor("classification"),
    });
    const high = makeRun({
      id: "run-high",
      status: "succeeded",
      spec: {
        ...makeRun().spec,
        problem_type: "classification",
      },
      result: {
        ...resultFor("classification"),
        cv_metrics: { accuracy: { mean: 0.99, std: 0.01 } },
      },
    });

    expect(bestRun([low, high])?.id).toBe("run-high");
  });

  it("picks the run with the highest r2 for regression", () => {
    const low = makeRun({
      id: "run-low",
      status: "succeeded",
      result: resultFor("regression"),
    });
    const high = makeRun({
      id: "run-high",
      status: "succeeded",
      result: {
        ...resultFor("regression"),
        cv_metrics: { r2: { mean: 0.99, std: 0.01 } },
      },
    });

    expect(bestRun([low, high])?.id).toBe("run-high");
  });

  it("returns null when no run has a headline metric", () => {
    expect(bestRun([makeRun({ status: "queued" })])).toBeNull();
  });
});
