import { Suspense } from "react";

import { FilesTable } from "@/components/files/files-table";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The Files tab: every artifact of the experiment, with filters and downloads.
 * @param params - the route params, including the experiment ID
 * @returns the tab content
 */
export default function FilesPage({
  params,
}: PageProps<"/experiments/[id]/files">) {
  return (
    <Suspense fallback={<Skeleton className="h-32 w-full" />}>
      <FilesTableForParams params={params} />
    </Suspense>
  );
}

async function FilesTableForParams({
  params,
}: Pick<PageProps<"/experiments/[id]/files">, "params">) {
  const { id } = await params;
  return <FilesTable experimentId={id} />;
}
