import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { PredictionPreview } from "@/components/predictions/prediction-preview";
import { makePrediction } from "@/components/predictions/test-predictions";

describe("PredictionPreview", () => {
  it("shows the row count and a download link to the artifact", () => {
    render(
      <PredictionPreview
        experimentId="exp-1"
        prediction={makePrediction({ rowCount: 2 })}
      />,
    );

    expect(screen.getByText("2 rows predicted.")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Download predictions/ }),
    ).toHaveAttribute(
      "href",
      "/api/proxy/experiments/exp-1/artifacts/art-1/content?download=true",
    );
  });

  it("formats probability columns to 3 decimal places and leaves others as-is", () => {
    render(
      <PredictionPreview experimentId="exp-1" prediction={makePrediction()} />,
    );

    expect(screen.getByText("0.123")).toBeInTheDocument();
    expect(screen.getByText("0.654")).toBeInTheDocument();
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText("2")).toBeInTheDocument();
  });
});
