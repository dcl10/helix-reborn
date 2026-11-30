"use client";

import { Download } from "lucide-react";
import { useMemo, useState } from "react";

import { useArtifacts } from "@/components/experiments/use-experiments";
import {
  ARTIFACT_KIND_GROUPS,
  ARTIFACT_KIND_LABELS,
} from "@/components/files/artifact-kind-label";
import { useRuns } from "@/components/runs/use-runs";
import { buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { archiveUrl, type Artifact, artifactContentUrl } from "@/lib/eda";

const createdFormat = new Intl.DateTimeFormat(undefined, {
  dateStyle: "medium",
  timeStyle: "short",
});

const sizeFormat = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
});

/**
 * Formats a byte count as a human-readable size.
 * @param bytes - the size in bytes
 * @returns the formatted size, e.g. "1.2 MB"
 */
function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${sizeFormat.format(kb)} KB`;
  return `${sizeFormat.format(kb / 1024)} MB`;
}

/**
 * The friendly source of an artifact: Dataset, EDA, a run's pipeline name, Evaluation or Prediction.
 * @param artifact - the artifact
 * @param pipelineNameByRunId - run IDs to their pipeline name, to resolve a run source
 * @returns the source's label
 */
function sourceLabel(
  artifact: Artifact,
  pipelineNameByRunId: Map<string, string>,
): string {
  switch (artifact.sourceType) {
    case "dataset":
      return "Dataset";
    case "eda":
      return "EDA";
    case "run": {
      const name = artifact.sourceId
        ? pipelineNameByRunId.get(artifact.sourceId)
        : undefined;
      return name ? `Run "${name}"` : "Run";
    }
    case "evaluation":
      return "Evaluation";
    case "prediction":
      return "Prediction";
    default:
      return "—";
  }
}

/** All groups' kinds, for the "All" filter. */
const ALL_KINDS = ARTIFACT_KIND_GROUPS.flatMap((group) => group.kinds);

/** An image preview dialog for an artifact. */
function PreviewDialog({
  experimentId,
  artifact,
}: {
  experimentId: string;
  artifact: Artifact;
}) {
  const src = artifactContentUrl(experimentId, artifact.id);
  return (
    <Dialog>
      <DialogTrigger
        render={
          <button type="button" className="font-medium hover:underline" />
        }
      >
        {artifact.title}
      </DialogTrigger>
      <DialogContent className="sm:max-w-5xl">
        <DialogHeader>
          <DialogTitle>{artifact.title}</DialogTitle>
        </DialogHeader>
        {/* eslint-disable-next-line @next/next/no-img-element -- served by the authenticated API proxy, which next/image's optimiser can't call */}
        <img
          src={src}
          alt={artifact.title}
          className="max-h-[75vh] w-full rounded-md bg-white object-contain"
        />
      </DialogContent>
    </Dialog>
  );
}

/**
 * The Files tab: every artifact of the experiment, with a kind-group filter, a title search, and per-file and
 * "Download everything" downloads. Images open in a preview dialog instead of linking out.
 * @param experimentId - the experiment
 * @returns the table
 */
export function FilesTable({ experimentId }: { experimentId: string }) {
  const artifacts = useArtifacts(experimentId);
  const runs = useRuns(experimentId);
  const [group, setGroup] = useState("all");
  const [search, setSearch] = useState("");

  const pipelineNameByRunId = useMemo(
    () => new Map((runs.data ?? []).map((run) => [run.id, run.pipelineName])),
    [runs.data],
  );

  const groupKinds = useMemo(() => {
    if (group === "all") return ALL_KINDS;
    return (
      ARTIFACT_KIND_GROUPS.find((candidate) => candidate.label === group)
        ?.kinds ?? ALL_KINDS
    );
  }, [group]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (artifacts.data ?? []).filter(
      (artifact) =>
        groupKinds.includes(artifact.kind) &&
        (query === "" || artifact.title.toLowerCase().includes(query)),
    );
  }, [artifacts.data, groupKinds, search]);

  if (artifacts.isPending) {
    return <Skeleton className="h-32 w-full" aria-label="Loading files" />;
  }

  if (artifacts.isError) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Couldn&apos;t load the files: {artifacts.error.message}
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Select
          items={[
            { value: "all", label: "All" },
            ...ARTIFACT_KIND_GROUPS.map((candidate) => ({
              value: candidate.label,
              label: candidate.label,
            })),
          ]}
          value={group}
          onValueChange={(value) => setGroup(value as string)}
        >
          <SelectTrigger aria-label="Kind">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All</SelectItem>
            {ARTIFACT_KIND_GROUPS.map((candidate) => (
              <SelectItem key={candidate.label} value={candidate.label}>
                {candidate.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by title"
          aria-label="Search by title"
          className="max-w-xs"
        />
        <a
          href={archiveUrl(experimentId)}
          className={buttonVariants({ variant: "outline" })}
        >
          <Download />
          Download everything (zip)
        </a>
      </div>

      {filtered.length === 0 ? (
        <p className="text-muted-foreground">No files match.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Kind</TableHead>
                <TableHead>Source</TableHead>
                <TableHead className="text-right">Size</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>
                  <span className="sr-only">Download</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((artifact) => (
                <TableRow key={artifact.id}>
                  <TableCell className="font-medium">
                    {artifact.contentType.startsWith("image/") ? (
                      <PreviewDialog
                        experimentId={experimentId}
                        artifact={artifact}
                      />
                    ) : (
                      artifact.title
                    )}
                  </TableCell>
                  <TableCell>{ARTIFACT_KIND_LABELS[artifact.kind]}</TableCell>
                  <TableCell>
                    {sourceLabel(artifact, pipelineNameByRunId)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatSize(artifact.sizeBytes)}
                  </TableCell>
                  <TableCell>
                    {createdFormat.format(new Date(artifact.createdAt))}
                  </TableCell>
                  <TableCell>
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
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
