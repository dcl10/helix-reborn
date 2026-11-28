"use client";

import { Download } from "lucide-react";

import { usePredictions } from "@/components/predictions/use-predictions";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { artifactContentUrl } from "@/lib/eda";

const createdFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

/**
 * A list of the experiment's past predictions: title, when it was made, and a download link.
 * @param experimentId - the experiment
 * @returns the history
 */
export function PredictionsHistory({ experimentId }: { experimentId: string }) {
  const predictions = usePredictions(experimentId);

  return (
    <Card>
      <CardHeader>
        <CardTitle>History</CardTitle>
      </CardHeader>
      <CardContent>
        {predictions.isPending ? (
          <Skeleton className="h-16 w-full" aria-label="Loading predictions" />
        ) : predictions.isError ? (
          <p role="alert" className="text-sm text-destructive">
            Couldn&apos;t load past predictions: {predictions.error.message}
          </p>
        ) : predictions.data.length === 0 ? (
          <p className="text-muted-foreground">No predictions yet.</p>
        ) : (
          <ul className="flex flex-col gap-2 text-sm">
            {predictions.data.map((artifact) => (
              <li
                key={artifact.id}
                className="flex items-center justify-between gap-2"
              >
                <span>
                  {artifact.title}{" "}
                  <span className="text-muted-foreground">
                    ({createdFormat.format(new Date(artifact.createdAt))})
                  </span>
                </span>
                <a
                  href={artifactContentUrl(experimentId, artifact.id, true)}
                  download={artifact.fileName}
                  className={buttonVariants({
                    variant: "ghost",
                    size: "icon-sm",
                  })}
                  aria-label={`Download ${artifact.title}`}
                >
                  <Download />
                </a>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
