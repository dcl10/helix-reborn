import { Suspense } from "react";

import { ExperimentOverview } from "@/components/experiments/experiment-overview";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The experiment's overview: dashboard cards for its dataset, pipelines, runs, evaluations and recent
 * plots.
 * @param params - the route params, including the experiment ID
 * @returns the tab content
 */
export default function ExperimentPage({
  params,
}: PageProps<"/experiments/[id]">) {
  return (
    <Suspense fallback={<Skeleton className="h-32 w-full" />}>
      <ExperimentOverviewForParams params={params} />
    </Suspense>
  );
}

async function ExperimentOverviewForParams({
  params,
}: Pick<PageProps<"/experiments/[id]">, "params">) {
  const { id } = await params;
  return <ExperimentOverview experimentId={id} />;
}
