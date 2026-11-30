"use client";

import { Download } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

import { ArtifactGallery } from "@/components/artifacts/artifact-gallery";
import { useEvaluations } from "@/components/evaluations/use-evaluations";
import { DatasetUpload } from "@/components/experiments/dataset-upload";
import {
  useArtifacts,
  useExperiment,
} from "@/components/experiments/use-experiments";
import { usePipelines } from "@/components/pipelines/use-pipelines";
import { RunStatusBadge } from "@/components/runs/run-status-badge";
import { useRuns } from "@/components/runs/use-runs";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { archiveUrl, type Artifact } from "@/lib/eda";
import { type Evaluation, headlineTestMetric } from "@/lib/evaluations";
import { experimentPath } from "@/lib/experiments";
import type { Pipeline } from "@/lib/pipelines";
import {
  formatMetric,
  headlineMetric,
  type Run,
  type RunStatus,
} from "@/lib/runs";

/**
 * The run with the highest headline cross-validation metric (accuracy for classification, R² for
 * regression), among runs that have one.
 * @param runs - the experiment's runs
 * @returns the best run, or null when none has a headline metric
 */
export function bestRun(runs: Run[]): Run | null {
  let best: { run: Run; value: number } | null = null;
  for (const run of runs) {
    const metric = headlineMetric(run);
    if (metric && (!best || metric.value > best.value)) {
      best = { run, value: metric.value };
    }
  }
  return best?.run ?? null;
}

/** How many of each run status there are. */
function countByStatus(runs: Run[]): Partial<Record<RunStatus, number>> {
  const counts: Partial<Record<RunStatus, number>> = {};
  for (const run of runs) counts[run.status] = (counts[run.status] ?? 0) + 1;
  return counts;
}

/** A card's body while its query is still loading. */
function CardSkeleton() {
  return <Skeleton className="h-16 w-full" />;
}

/** A card's body when its query failed. */
function CardError({ message }: { message: string }) {
  return (
    <p role="alert" className="text-sm text-destructive">
      Couldn&apos;t load: {message}
    </p>
  );
}

/** The Dataset card: the uploaded file's summary, or a call to action to upload one. */
function DatasetCard({ experimentId }: { experimentId: string }) {
  const experiment = useExperiment(experimentId);

  let body: ReactNode;
  if (experiment.isPending) {
    body = <CardSkeleton />;
  } else if (experiment.isError) {
    body = <CardError message={experiment.error.message} />;
  } else if (experiment.data.dataset) {
    const { dataset } = experiment.data;
    body = (
      <dl className="grid grid-cols-3 gap-x-4 gap-y-2 text-sm">
        <div className="col-span-3">
          <dt className="text-muted-foreground">File name</dt>
          <dd className="truncate font-medium">{dataset.fileName}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Rows</dt>
          <dd className="font-medium">{dataset.rowCount}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Columns</dt>
          <dd className="font-medium">{dataset.columns.length}</dd>
        </div>
      </dl>
    );
  } else {
    body = (
      <div className="flex flex-col gap-3">
        <p className="text-muted-foreground">No dataset uploaded yet.</p>
        <DatasetUpload experimentId={experimentId} />
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Dataset</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

/** The Pipelines card: how many there are, and the 3 most recent, linked. */
function PipelinesCard({ experimentId }: { experimentId: string }) {
  const pipelines = usePipelines(experimentId);
  const base = experimentPath(experimentId, "pipelines");

  let body: ReactNode;
  if (pipelines.isPending) {
    body = <CardSkeleton />;
  } else if (pipelines.isError) {
    body = <CardError message={pipelines.error.message} />;
  } else if (pipelines.data.length === 0) {
    body = <p className="text-muted-foreground">No pipelines yet.</p>;
  } else {
    const recent: Pipeline[] = [...pipelines.data]
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      )
      .slice(0, 3);
    body = (
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-muted-foreground">
          {pipelines.data.length} pipeline
          {pipelines.data.length === 1 ? "" : "s"}
        </p>
        <ul className="flex flex-col gap-1">
          {recent.map((pipeline) => (
            <li key={pipeline.id}>
              <Link
                href={`${base}/${pipeline.id}`}
                className="font-medium hover:underline"
              >
                {pipeline.name}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Pipelines</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

/** The Runs card: a count by status, and the best run by headline CV metric, linked. */
function RunsCard({ experimentId }: { experimentId: string }) {
  const runs = useRuns(experimentId);
  const base = experimentPath(experimentId, "runs");

  let body: ReactNode;
  if (runs.isPending) {
    body = <CardSkeleton />;
  } else if (runs.isError) {
    body = <CardError message={runs.error.message} />;
  } else if (runs.data.length === 0) {
    body = <p className="text-muted-foreground">No runs yet.</p>;
  } else {
    const best = bestRun(runs.data);
    const bestMetric = best ? headlineMetric(best) : null;
    const counts = countByStatus(runs.data);
    body = (
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-center gap-3">
          {(Object.entries(counts) as [RunStatus, number][]).map(
            ([status, count]) => (
              <div key={status} className="flex items-center gap-1">
                <span className="font-medium">{count}</span>
                <RunStatusBadge status={status} />
              </div>
            ),
          )}
        </div>
        {best && bestMetric && (
          <div>
            <p className="text-muted-foreground">Best run</p>
            <Link
              href={`${base}/${best.id}`}
              className="font-medium hover:underline"
            >
              {best.pipelineName}
            </Link>{" "}
            <span className="text-muted-foreground">
              {formatMetric(bestMetric.value)} {bestMetric.label}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Runs</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

/** The Evaluations card: the 3 most recent, with their headline test metric. */
function EvaluationsCard({ experimentId }: { experimentId: string }) {
  const evaluations = useEvaluations(experimentId);
  const base = experimentPath(experimentId, "evaluations");

  let body: ReactNode;
  if (evaluations.isPending) {
    body = <CardSkeleton />;
  } else if (evaluations.isError) {
    body = <CardError message={evaluations.error.message} />;
  } else if (evaluations.data.length === 0) {
    body = <p className="text-muted-foreground">No evaluations yet.</p>;
  } else {
    const recent: Evaluation[] = evaluations.data.slice(0, 3);
    body = (
      <ul className="flex flex-col gap-2 text-sm">
        {recent.map((evaluation) => {
          const metric = headlineTestMetric(evaluation);
          return (
            <li key={evaluation.id} className="flex justify-between gap-2">
              <Link
                href={`${base}/${evaluation.id}`}
                className="truncate font-medium hover:underline"
              >
                {evaluation.pipelineName}
              </Link>
              <span className="shrink-0 text-muted-foreground">
                {metric ? `${formatMetric(metric.value)} ${metric.label}` : "—"}
              </span>
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Evaluations</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

/** The 6 newest EDA or evaluation plots, as thumbnails. */
function RecentPlotsCard({ experimentId }: { experimentId: string }) {
  const artifacts = useArtifacts(experimentId);

  let body: ReactNode;
  if (artifacts.isPending) {
    body = <Skeleton className="h-32 w-full" />;
  } else if (artifacts.isError) {
    body = <CardError message={artifacts.error.message} />;
  } else {
    const plots: Artifact[] = artifacts.data
      .filter(
        (artifact) =>
          artifact.kind === "edaPlot" || artifact.kind === "evaluationPlot",
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      )
      .slice(0, 6);
    body =
      plots.length === 0 ? (
        <p className="text-muted-foreground">No plots yet.</p>
      ) : (
        <ArtifactGallery experimentId={experimentId} plots={plots} />
      );
  }

  return (
    <Card className="sm:col-span-2 xl:col-span-3">
      <CardHeader>
        <CardTitle>Recent plots</CardTitle>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}

/**
 * The experiment overview: dashboard cards for the dataset, pipelines, runs, evaluations and recent
 * plots, plus a "Download everything (zip)" link.
 * @param experimentId - the experiment
 * @returns the overview
 */
export function ExperimentOverview({ experimentId }: { experimentId: string }) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <a
          href={archiveUrl(experimentId)}
          className={buttonVariants({ variant: "outline" })}
        >
          <Download />
          Download everything (zip)
        </a>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <DatasetCard experimentId={experimentId} />
        <PipelinesCard experimentId={experimentId} />
        <RunsCard experimentId={experimentId} />
        <EvaluationsCard experimentId={experimentId} />
        <RecentPlotsCard experimentId={experimentId} />
      </div>
    </div>
  );
}
