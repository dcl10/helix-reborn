"use client";

import { Download } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { artifactContentUrl } from "@/lib/eda";
import { formatPreviewValue, type Prediction } from "@/lib/predictions";

/**
 * A prediction's result: the row count with a download button, and a preview table of the first 20 rows (probability
 * columns formatted to 3 decimal places).
 * @param experimentId - the experiment
 * @param prediction - the prediction to show
 * @returns the result
 */
export function PredictionPreview({
  experimentId,
  prediction,
}: {
  experimentId: string;
  prediction: Prediction;
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {prediction.rowCount} row{prediction.rowCount === 1 ? "" : "s"}{" "}
          predicted.
        </p>
        <a
          href={artifactContentUrl(experimentId, prediction.artifactId, true)}
          download
          className={buttonVariants({ variant: "outline" })}
        >
          <Download />
          Download predictions
        </a>
      </div>
      <div className="max-h-96 overflow-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              {prediction.columns.map((column) => (
                <TableHead key={column}>{column}</TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {prediction.preview.map((row, i) => (
              <TableRow key={i}>
                {prediction.columns.map((column) => (
                  <TableCell key={column} className="tabular-nums">
                    {formatPreviewValue(column, row[column] ?? null)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
