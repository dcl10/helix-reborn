import { Suspense } from "react";

import { FreshOnNavigation } from "@/components/fresh-on-navigation";
import { EditPipeline } from "@/components/pipelines/edit-pipeline";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * A saved pipeline, in the pipeline editor.
 * @param params - the route params: the experiment and pipeline IDs
 * @returns the editor
 */
export default function EditPipelinePage({
  params,
}: PageProps<"/experiments/[id]/pipelines/[pipelineId]">) {
  return (
    <FreshOnNavigation>
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <EditPipelineForParams params={params} />
      </Suspense>
    </FreshOnNavigation>
  );
}

async function EditPipelineForParams({
  params,
}: Pick<PageProps<"/experiments/[id]/pipelines/[pipelineId]">, "params">) {
  const { id, pipelineId } = await params;
  return <EditPipeline experimentId={id} pipelineId={pipelineId} />;
}
