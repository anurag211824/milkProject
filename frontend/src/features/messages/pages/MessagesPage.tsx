import { useSuspenseQuery } from "@tanstack/react-query";
import { useLoaderData, useSearchParams } from "react-router";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SegmentedControl } from "../../../components/ui/SegmentedControl";
import { messageParamsFrom, messagesQuery } from "../api/messages.api";
import { MessagesTable } from "../components/MessagesTable";
import type { messagesLoader } from "../routes";
import "./MessagesPage.css";

/** Every bill, reminder and receipt sent on WhatsApp, with live status. */
export function MessagesPage() {
  const { canRetry } = useLoaderData<typeof messagesLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const params = messageParamsFrom(searchParams);
  const { data } = useSuspenseQuery(messagesQuery(params));

  const set = (name: string, value: string | undefined) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    if (name !== "page") next.delete("page");
    setSearchParams(next, { replace: true, preventScrollReset: true });
  };

  return (
    <div className="messages-page">
      <PageHeader title="WhatsApp messages" description="Bills, reminders and receipts sent to customers. Failed ones can be sent again." />
      <div className="messages-page__filters">
        <SegmentedControl
          label="Status"
          value={params.status === "failed" ? "failed" : "all"}
          options={[{ value: "all", label: "All" }, { value: "failed", label: "Failed only" }]}
          onChange={(value) => set("status", value === "failed" ? "failed" : undefined)}
        />
        <SegmentedControl
          label="Type"
          value={params.type ?? "any"}
          options={[{ value: "any", label: "Any" }, { value: "bill", label: "Bills" }, { value: "reminder", label: "Reminders" }, { value: "payment_receipt", label: "Receipts" }]}
          onChange={(value) => set("type", value === "any" ? undefined : value)}
        />
      </div>
      <MessagesTable rows={data.rows} canRetry={canRetry} />
      <Pagination pagination={data.pagination} onPageChange={(page) => set("page", String(page))} />
    </div>
  );
}
