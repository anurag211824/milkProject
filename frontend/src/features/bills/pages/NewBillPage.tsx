import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, UserRoundSearch } from "lucide-react";
import { useLoaderData, useSearchParams } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Skeleton } from "../../../components/ui/Skeleton";
import { toApiError } from "../../../lib/apiError";
import { CustomerPicker } from "../../customers/components/CustomerPicker";
import { billPreviewQuery } from "../api/bills.queries";
import { BillPreviewPanel } from "../components/BillPreviewPanel";
import type { newBillLoader } from "../routes";
import "./NewBillPage.css";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Make a bill in three steps: choose the customer, check the numbers, create. */
export function NewBillPage() {
  const { customerId } = useLoaderData<typeof newBillLoader>();
  const [searchParams, setSearchParams] = useSearchParams();
  const start = searchParams.get("start") ?? "";
  const end = searchParams.get("end") ?? "";
  const preview = useQuery({
    ...billPreviewQuery(customerId ?? 0, DATE.test(start) ? start : undefined, DATE.test(end) ? end : undefined),
    enabled: customerId !== null,
    retry: false,
  });

  return (
    <div className="new-bill-page">
      <ButtonLink to="/bills" variant="ghost" icon={ArrowLeft} className="new-bill-page__back">Bills</ButtonLink>
      <PageHeader title="Make a bill" description="The dates start the day after the customer's last bill. Check the numbers, then create." />
      <ol className="new-bill-page__steps">
        <li data-done={customerId !== null || undefined} aria-current={customerId === null ? "step" : undefined}>Customer</li>
        <li aria-current={customerId !== null ? "step" : undefined}>Check</li>
        <li>Done</li>
      </ol>
      {customerId === null ? (
        <CustomerPicker onPick={(customer) => setSearchParams({ customer: String(customer.id) })} label="Who is the bill for?" />
      ) : (
        <>
          <Button variant="ghost" icon={UserRoundSearch} className="new-bill-page__change" onClick={() => setSearchParams({})}>
            Choose another customer
          </Button>
          {preview.isPending && <Skeleton rows={4} height={52} label="Calculating the bill" />}
          {preview.isError && <Alert tone="danger" title={toApiError(preview.error).message} />}
          {preview.data && <BillPreviewPanel key={`${preview.data.start_date}-${preview.data.end_date}`} preview={preview.data} />}
        </>
      )}
    </div>
  );
}
