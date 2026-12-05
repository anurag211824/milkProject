import type { Delivery } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { completeDelivery, confirmPickup } from "./deliveries.api";
import { deliveryKeys } from "./deliveries.queries";

/**
 * One-tap "Delivered" / "Collected". The card turns done at once (optimistic) and is
 * put back if the server says no, with the reason in a toast.
 */
export function useDeliveryMutations(listKey: readonly unknown[]) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const markDone = (entryId: number) => (rows: Delivery[] | undefined) =>
    rows?.map((row) => (row.id === entryId ? { ...row, state: "done" as const } : row));

  const options = {
    onMutate: async ({ entryId }: { entryId: number }) => {
      await queryClient.cancelQueries({ queryKey: listKey });
      const previous = queryClient.getQueryData<Delivery[]>(listKey);
      queryClient.setQueryData<Delivery[]>(listKey, markDone(entryId));
      return { previous };
    },
    onError: (error: Error, _vars: unknown, context: { previous: Delivery[] | undefined } | undefined) => {
      queryClient.setQueryData(listKey, context?.previous);
      toast.error(toApiError(error).message);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: deliveryKeys.all }),
  };

  const deliver = useMutation({
    mutationFn: ({ entryId, deliveredBy }: { entryId: number; deliveredBy?: number | undefined }) => completeDelivery(entryId, deliveredBy),
    ...options,
  });
  const collect = useMutation({ mutationFn: ({ entryId }: { entryId: number }) => confirmPickup(entryId), ...options });
  return { deliver, collect };
}
