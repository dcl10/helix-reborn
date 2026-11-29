"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { experimentQueryKey } from "@/components/experiments/use-experiments";
import { retryUnlessClientError } from "@/lib/api";
import { listPredictions, predict } from "@/lib/predictions";

/**
 * Builds the query key for an experiment's past predictions.
 * @param experimentId - the experiment ID
 * @returns the query key
 */
export function predictionsQueryKey(experimentId: string) {
  return [...experimentQueryKey(experimentId), "predictions"] as const;
}

/**
 * An experiment's past predictions, oldest first.
 * @param experimentId - the experiment ID
 * @returns the query
 */
export function usePredictions(experimentId: string) {
  return useQuery({
    queryKey: predictionsQueryKey(experimentId),
    queryFn: () => listPredictions(experimentId),
    retry: retryUnlessClientError,
  });
}

/**
 * Predicts on an uploaded CSV with a run's model, refreshing the predictions history. Never retried: a 400, 409 or
 * 413 won't change on retry, and a retried success would predict twice.
 * @param experimentId - the experiment ID
 * @returns the mutation
 */
export function usePredict(experimentId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ runId, file }: { runId: string; file: File }) =>
      predict(experimentId, runId, file),
    retry: false,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: predictionsQueryKey(experimentId),
        exact: true,
      }),
  });
}
