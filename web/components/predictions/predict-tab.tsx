"use client";

import { useState } from "react";

import { PredictForm } from "@/components/predictions/predict-form";
import { PredictionPreview } from "@/components/predictions/prediction-preview";
import { PredictionsHistory } from "@/components/predictions/predictions-history";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { Prediction } from "@/lib/predictions";

/**
 * The Predict tab: upload new data against a succeeded run's model, preview and download the predictions, and see
 * past predictions.
 * @param experimentId - the experiment
 * @returns the tab content
 */
export function PredictTab({ experimentId }: { experimentId: string }) {
  const [prediction, setPrediction] = useState<Prediction | null>(null);

  return (
    <div className="flex flex-col gap-6">
      <PredictForm experimentId={experimentId} onPredicted={setPrediction} />
      {prediction && (
        <Card>
          <CardHeader>
            <CardTitle>Result</CardTitle>
          </CardHeader>
          <CardContent>
            <PredictionPreview
              experimentId={experimentId}
              prediction={prediction}
            />
          </CardContent>
        </Card>
      )}
      <PredictionsHistory experimentId={experimentId} />
    </div>
  );
}
