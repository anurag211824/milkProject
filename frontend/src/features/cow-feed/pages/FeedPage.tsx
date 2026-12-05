import type { FeedRecord } from "@milk/shared";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useLoaderData, useSearchParams } from "react-router";
import { Button } from "../../../components/ui/Button";
import { ConfirmDialog } from "../../../components/ui/ConfirmDialog";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { formatDate, formatMoney, formatNumber } from "../../../lib/format";
import { deleteFeed, feedCostQuery, feedKeys, feedListQuery } from "../api/feed.api";
import { AddFeedDialog } from "../components/AddFeedDialog";
import { FeedTable } from "../components/FeedTable";
import type { feedLoader } from "../routes";
import "./FeedPage.css";

/** What the herd ate and what it cost this month. */
export function FeedPage() {
  const { page, canWrite } = useLoaderData<typeof feedLoader>();
  const { data: cost } = useSuspenseQuery(feedCostQuery());
  const { data } = useSuspenseQuery(feedListQuery(page));
  const [searchParams, setSearchParams] = useSearchParams();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<FeedRecord | null>(null);
  const toast = useToast();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: (record: FeedRecord) => deleteFeed(record.id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: feedKeys.all });
      setRemoving(null);
      toast.success("Feed record removed");
    },
    onError: (error) => toast.error(toApiError(error).message),
  });
  const top = cost.by_type[0];

  return (
    <div className="feed-page">
      <PageHeader title="Feed" description="Fodder and concentrate given to the herd." actions={canWrite && <Button icon={Plus} onClick={() => setAdding(true)}>Add feed</Button>} />
      <StatStrip
        label="This month"
        stats={[
          { label: "Feed cost this month", value: formatMoney(cost.total_cost), tone: "accent" },
          { label: "Total given", value: `${formatNumber(cost.total_kg)} kg` },
          { label: "Biggest cost", value: top ? `${top.feed_type}` : "–" },
        ]}
      />
      <FeedTable rows={data.rows} onDelete={canWrite ? setRemoving : undefined} />
      <Pagination
        pagination={data.pagination}
        onPageChange={(next) => {
          const params = new URLSearchParams(searchParams);
          params.set("page", String(next));
          setSearchParams(params);
        }}
      />
      {adding && <AddFeedDialog onDone={(message) => { setAdding(false); if (message) toast.success(message); }} />}
      {removing && (
        <ConfirmDialog
          open
          title="Remove this feed record?"
          confirmLabel="Remove"
          busy={remove.isPending}
          onCancel={() => setRemoving(null)}
          onConfirm={() => remove.mutate(removing)}
        >
          <p>{removing.feed_type}, {formatNumber(removing.quantity_kg)} kg on {formatDate(removing.feed_date)}.</p>
        </ConfirmDialog>
      )}
    </div>
  );
}
