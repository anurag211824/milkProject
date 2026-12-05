import { feedCostSummarySchema, feedRecordSchema, type CreateFeedRecordInput, type FeedCostSummary, type FeedRecord, type Pagination } from "@milk/shared";
import { queryOptions } from "@tanstack/react-query";
import { apiGet, apiList, apiSend, http } from "../../../lib/axios";

export const fetchFeed = (page: number): Promise<{ rows: FeedRecord[]; pagination: Pagination }> =>
  apiList("/cow-feed-records", feedRecordSchema, { page, limit: 25 });
export const fetchFeedCost = (): Promise<FeedCostSummary> => apiGet("/cow-feed-records/cost-summary", feedCostSummarySchema);
export const createFeed = (input: CreateFeedRecordInput): Promise<FeedRecord> => apiSend("post", "/cow-feed-records", input, feedRecordSchema);

/** DELETE answers 204 with no body. */
export async function deleteFeed(id: number): Promise<void> {
  await http.delete(`/cow-feed-records/${id}`);
}

export const feedKeys = {
  all: ["feed"] as const,
  list: (page: number) => ["feed", "list", page] as const,
  cost: ["feed", "cost"] as const,
};

export const feedListQuery = (page: number) => queryOptions({ queryKey: feedKeys.list(page), queryFn: () => fetchFeed(page) });
export const feedCostQuery = () => queryOptions({ queryKey: feedKeys.cost, queryFn: fetchFeedCost });
