"use client";

import { Download, FlaskConical, Upload } from "lucide-react";
import { type ChangeEvent, type DragEvent, useRef, useState } from "react";

import { usePredict } from "@/components/predictions/use-predictions";
import { useRuns } from "@/components/runs/use-runs";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api";
import {
  MAX_PREDICTION_BYTES,
  type Prediction,
  templateCsvUrl,
  validatePredictionFile,
} from "@/lib/predictions";
import type { Run } from "@/lib/runs";
import { cn } from "@/lib/utils";

const MAX_PREDICTION_MB = MAX_PREDICTION_BYTES / (1024 * 1024);
const createdFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/** The required columns box: the run's feature columns and ID column, with a template CSV download. */
function RequiredColumns({ run }: { run: Run }) {
  const downloadTemplate = () => {
    const url = templateCsvUrl(run.spec);
    const link = document.createElement("a");
    link.href = url;
    link.download = "template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col gap-3 rounded-lg border p-4">
      <div>
        <p className="font-medium">Required columns</p>
        <p className="text-sm text-muted-foreground">
          {run.spec.id_column && (
            <>
              <span className="font-medium text-foreground">
                {run.spec.id_column}
              </span>{" "}
              (ID), then{" "}
            </>
          )}
          {run.spec.feature_columns.join(", ")}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={downloadTemplate}
        className="self-start"
        aria-label="Download template CSV"
      >
        <Download />
        Download template CSV
      </Button>
    </div>
  );
}

/**
 * The Predict form: pick a succeeded run, see its required columns with a template CSV download, then upload a CSV
 * (`.csv`, up to 10 MB, checked client-side) to predict with it.
 * @param experimentId - the experiment
 * @param onPredicted - called with the new prediction once the API responds
 * @returns the form
 */
export function PredictForm({
  experimentId,
  onPredicted,
}: {
  experimentId: string;
  onPredicted: (prediction: Prediction) => void;
}) {
  const runs = useRuns(experimentId);
  const predict = usePredict(experimentId);
  const [runId, setRunId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const chooseFile = (candidate: File) => {
    const problem = validatePredictionFile(candidate);
    setFileError(problem);
    setFile(problem ? null : candidate);
  };

  const onInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    const candidate = event.target.files?.[0];
    if (candidate) chooseFile(candidate);
  };

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const candidate = event.dataTransfer.files[0];
    if (candidate) chooseFile(candidate);
  };

  const onSubmit = () => {
    if (!file || !runId) return;
    predict.mutate(
      { runId, file },
      { onSuccess: (prediction) => onPredicted(prediction) },
    );
  };

  if (runs.isPending) {
    return <Skeleton className="h-64 w-full" aria-label="Loading runs" />;
  }

  if (runs.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Couldn&apos;t load the runs: {runs.error.message}
      </p>
    );
  }

  const succeeded = runs.data.filter((run) => run.status === "succeeded");
  if (succeeded.length === 0) {
    return (
      <p className="text-muted-foreground">
        No trained models yet. Train and succeed a run before predicting.
      </p>
    );
  }

  const selectedRun = succeeded.find((run) => run.id === runId);
  const items = succeeded.map((run) => ({
    value: run.id,
    label: `${run.pipelineName} · ${createdFormat.format(new Date(run.createdAt))}`,
  }));

  const apiErrors =
    predict.error instanceof ApiError ? predict.error.errors?.file : undefined;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Model</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <Field>
            <FieldLabel htmlFor="predict-run">Run</FieldLabel>
            <Select
              items={items}
              value={runId || null}
              onValueChange={(value) => setRunId((value as string) ?? "")}
            >
              <SelectTrigger id="predict-run" className="w-full">
                <SelectValue placeholder="Choose a succeeded run" />
              </SelectTrigger>
              <SelectContent>
                {items.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              Only succeeded runs have a model.
            </FieldDescription>
          </Field>
          {selectedRun && <RequiredColumns run={selectedRun} />}
        </CardContent>
      </Card>

      {selectedRun && (
        <Card>
          <CardHeader>
            <CardTitle>Upload</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  inputRef.current?.click();
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDrop}
              className={cn(
                "flex cursor-pointer flex-col items-center gap-2 rounded-lg border border-dashed p-10 text-center transition-colors",
                dragOver && "border-foreground bg-muted/50",
              )}
            >
              <Upload className="size-6 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                Drag a CSV file here, or click to choose one. Up to{" "}
                {MAX_PREDICTION_MB} MB.
              </p>
              {file && <p className="text-sm font-medium">{file.name}</p>}
              <input
                ref={inputRef}
                type="file"
                accept=".csv"
                className="sr-only"
                onChange={onInputChange}
              />
            </div>
            {fileError && (
              <p role="alert" className="text-sm text-destructive">
                {fileError}
              </p>
            )}

            {predict.isError && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>
                  {apiErrors && apiErrors.length > 0 ? (
                    <ul className="list-disc pl-4">
                      {apiErrors.map((error) => (
                        <li key={error}>{error}</li>
                      ))}
                    </ul>
                  ) : (
                    predict.error.message
                  )}
                </AlertDescription>
              </Alert>
            )}

            <Button
              type="button"
              onClick={onSubmit}
              disabled={!file || predict.isPending}
              className="self-start"
            >
              <FlaskConical />
              {predict.isPending ? "Predicting…" : "Predict"}
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
