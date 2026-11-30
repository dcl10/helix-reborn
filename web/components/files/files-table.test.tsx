import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FilesTable } from "@/components/files/files-table";
import { Providers } from "@/components/providers";
import { makeRun } from "@/components/runs/test-runs";
import type { Artifact } from "@/lib/eda";

function makeArtifact(overrides: Partial<Artifact> = {}): Artifact {
  return {
    id: "a-1",
    kind: "dataset",
    title: "Dataset: data.csv",
    contentType: "text/csv",
    sizeBytes: 1200,
    sourceType: "dataset",
    sourceId: "ds-1",
    createdAt: "2026-11-27T10:00:00Z",
    fileName: "data.csv",
    ...overrides,
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function stubApi(
  artifacts: Artifact[],
  runs: ReturnType<typeof makeRun>[] = [],
) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockImplementation((url: string) => {
      if (url.includes("/runs")) return Promise.resolve(json(runs));
      return Promise.resolve(json(artifacts));
    }),
  );
}

afterEach(() => vi.unstubAllGlobals());

describe("FilesTable", () => {
  it("shows every artifact with its friendly kind and resolved run source", async () => {
    stubApi(
      [
        makeArtifact(),
        makeArtifact({
          id: "a-2",
          kind: "model",
          title: "model.onnx",
          fileName: "model.onnx",
          contentType: "application/octet-stream",
          sizeBytes: 2 * 1024 * 1024,
          sourceType: "run",
          sourceId: "run-1",
        }),
      ],
      [makeRun({ id: "run-1", pipelineName: "RF baseline" })],
    );

    render(
      <Providers>
        <FilesTable experimentId="exp-1" />
      </Providers>,
    );

    expect(await screen.findByText("Dataset: data.csv")).toBeInTheDocument();
    const modelRow = screen.getByText("model.onnx").closest("tr")!;
    expect(within(modelRow).getByText("Model")).toBeInTheDocument();
    expect(within(modelRow).getByText('Run "RF baseline"')).toBeInTheDocument();
    expect(within(modelRow).getByText("2 MB")).toBeInTheDocument();

    const datasetRow = screen.getByText("Dataset: data.csv").closest("tr")!;
    expect(within(datasetRow).getAllByText("Dataset")).toHaveLength(2);
    expect(within(datasetRow).getByText("1.2 KB")).toBeInTheDocument();
  });

  it("filters by kind group", async () => {
    stubApi([
      makeArtifact(),
      makeArtifact({
        id: "a-2",
        kind: "evaluationPlot",
        title: "confusion_matrix.png",
        fileName: "confusion_matrix.png",
        contentType: "image/png",
        sourceType: "evaluation",
        sourceId: "ev-1",
      }),
    ]);
    const user = userEvent.setup();

    render(
      <Providers>
        <FilesTable experimentId="exp-1" />
      </Providers>,
    );

    await screen.findByText("Dataset: data.csv");
    expect(screen.getByText("confusion_matrix.png")).toBeInTheDocument();

    await user.click(screen.getByRole("combobox", { name: "Kind" }));
    await user.click(await screen.findByRole("option", { name: "Data" }));

    expect(screen.getByText("Dataset: data.csv")).toBeInTheDocument();
    expect(screen.queryByText("confusion_matrix.png")).not.toBeInTheDocument();
  });

  it("filters by title search", async () => {
    stubApi([
      makeArtifact({ title: "Dataset: data.csv" }),
      makeArtifact({
        id: "a-2",
        kind: "modelMetadata",
        title: "metadata.json",
        fileName: "metadata.json",
        sourceType: "run",
        sourceId: "run-1",
      }),
    ]);

    render(
      <Providers>
        <FilesTable experimentId="exp-1" />
      </Providers>,
    );

    await screen.findByText("Dataset: data.csv");

    const user = userEvent.setup();
    await user.type(
      screen.getByRole("textbox", { name: "Search by title" }),
      "meta",
    );

    expect(screen.queryByText("Dataset: data.csv")).not.toBeInTheDocument();
    expect(screen.getByText("metadata.json")).toBeInTheDocument();
  });

  it("links to the archive endpoint for downloading everything", async () => {
    stubApi([makeArtifact()]);

    render(
      <Providers>
        <FilesTable experimentId="exp-1" />
      </Providers>,
    );

    await screen.findByText("Dataset: data.csv");

    expect(
      screen.getByRole("link", { name: /Download everything/ }),
    ).toHaveAttribute("href", "/api/proxy/experiments/exp-1/archive");
  });
});
