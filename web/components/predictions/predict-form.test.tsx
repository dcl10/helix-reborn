import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PredictForm } from "@/components/predictions/predict-form";
import { Providers } from "@/components/providers";
import { makeRun } from "@/components/runs/test-runs";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function fileInput() {
  return document.querySelector('input[type="file"]') as HTMLInputElement;
}

async function renderForm() {
  render(
    <Providers>
      <PredictForm experimentId="exp-1" onPredicted={vi.fn()} />
    </Providers>,
  );
  await screen.findByRole("combobox", { name: "Run" });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("PredictForm", () => {
  it("says so when there are no succeeded runs", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json([makeRun({ status: "running" })])),
    );
    render(
      <Providers>
        <PredictForm experimentId="exp-1" onPredicted={vi.fn()} />
      </Providers>,
    );

    expect(
      await screen.findByText(/No trained models yet/),
    ).toBeInTheDocument();
  });

  it("lists the required columns once a run is chosen", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        json([
          makeRun({
            status: "succeeded",
            spec: {
              problem_type: "regression",
              target_column: "y",
              feature_columns: ["a", "b"],
              id_column: "row_id",
              split: { test_size: 0.2, random_seed: 42, cv_folds: 5 },
              steps: [],
              model: { step: "random_forest_regressor", params: {} },
              search: null,
            },
          }),
        ]),
      ),
    );
    const user = userEvent.setup();
    await renderForm();

    await user.click(screen.getByRole("combobox", { name: "Run" }));
    await user.click(
      await screen.findByRole("option", { name: /RF baseline/ }),
    );

    expect(screen.getByText("Required columns")).toBeInTheDocument();
    expect(screen.getByText("row_id")).toBeInTheDocument();
    expect(screen.getByText(/a, b/)).toBeInTheDocument();
  });

  it("rejects a file over the 10 MB limit client-side", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(json([makeRun({ status: "succeeded" })])),
    );
    const user = userEvent.setup();
    await renderForm();

    await user.click(screen.getByRole("combobox", { name: "Run" }));
    await user.click(
      await screen.findByRole("option", { name: /RF baseline/ }),
    );

    const file = new File(["x"], "data.csv", { type: "text/csv" });
    Object.defineProperty(file, "size", { value: 11 * 1024 * 1024 });
    await user.upload(fileInput(), file);

    expect(
      await screen.findByText(/larger than the 10 MB limit/),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Predict" })).toBeDisabled();
  });

  it("shows the API's validation errors on a 400", async () => {
    const fetchMock = vi.fn().mockImplementation((_url, init?: RequestInit) => {
      if (init?.method === "POST") {
        return Promise.resolve(
          json(
            {
              title: "One or more validation errors occurred.",
              errors: { file: ["Missing column 'a'."] },
            },
            400,
          ),
        );
      }
      return Promise.resolve(json([makeRun({ status: "succeeded" })]));
    });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    await renderForm();

    await user.click(screen.getByRole("combobox", { name: "Run" }));
    await user.click(
      await screen.findByRole("option", { name: /RF baseline/ }),
    );

    const file = new File(["a,b\n1,2"], "data.csv", { type: "text/csv" });
    await user.upload(fileInput(), file);
    await user.click(screen.getByRole("button", { name: "Predict" }));

    expect(await screen.findByText("Missing column 'a'.")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Predict" })).toBeEnabled(),
    );
  });
});
