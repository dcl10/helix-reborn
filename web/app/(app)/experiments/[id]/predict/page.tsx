import { Suspense } from "react";

import { FreshOnNavigation } from "@/components/fresh-on-navigation";
import { PredictTab } from "@/components/predictions/predict-tab";
import { Skeleton } from "@/components/ui/skeleton";

/**
 * The Predict tab: predict on new data with a succeeded run's model.
 * @param params - the route params, including the experiment ID
 * @returns the tab content
 */
export default function PredictPage({
  params,
}: PageProps<"/experiments/[id]/predict">) {
  return (
    <FreshOnNavigation>
      <Suspense fallback={<Skeleton className="h-64 w-full" />}>
        <PredictTabForParams params={params} />
      </Suspense>
    </FreshOnNavigation>
  );
}

async function PredictTabForParams({
  params,
}: Pick<PageProps<"/experiments/[id]/predict">, "params">) {
  const { id } = await params;
  return <PredictTab experimentId={id} />;
}
