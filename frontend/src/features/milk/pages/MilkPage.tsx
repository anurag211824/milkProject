import type { CreateMilkRecordInput, MilkRecord, MilkSheet } from "@milk/shared";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { Beef, Save, SearchX } from "lucide-react";
import { useMemo, useState } from "react";
import { useFetcher, useLoaderData } from "react-router";
import { Alert } from "../../../components/ui/Alert";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { PageHeader } from "../../../components/ui/PageHeader";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { StatStrip } from "../../../components/ui/StatStrip";
import { useToast } from "../../../components/ui/toastContext";
import { formatLitres, formatNames, todayIso } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useClientList } from "../../../lib/useClientList";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import { RegisterToolbar } from "../../daily-entries/components/RegisterToolbar";
import { milkDayQuery, milkSheetQuery } from "../api/milk.api";
import { EditMilkDialog } from "../components/EditMilkDialog";
import { MilkRowItem } from "../components/MilkRowItem";
import { NO_MILK_REASONS, type MilkDraft } from "../components/milkDraft";
import type { milkAction, milkLoader } from "../routes";
import "./MilkPage.css";

type Row = MilkSheet["rows"][number];

/** Milking for one session: each cow's usual litres are filled in; change only what is different. */
export function MilkPage() {
  const loader = useLoaderData<typeof milkLoader>();
  return <MilkBody key={`${loader.date}-${loader.session}`} {...loader} />;
}

function MilkBody({ date, session, seesTotals, canWrite, canFixAny, userId }: {
  date: string; session: "morning" | "evening"; seesTotals: boolean; canWrite: boolean; canFixAny: boolean; userId: number;
}) {
  const { data: sheet } = useSuspenseQuery(milkSheetQuery(date, session));
  const day = useQuery({ ...milkDayQuery(date), enabled: seesTotals });
  const fetcher = useFetcher<typeof milkAction>();
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<number, MilkDraft>>({});
  const [editing, setEditing] = useState<MilkRecord | null>(null);
  useFetcherDone(fetcher.state, fetcher.data, (message) => toast.success(message));

  const draftFor = (row: Row): MilkDraft =>
    drafts[row.cow_id] ?? (row.status === "dry" || row.suggested_qty === 0
      ? { choice: "none", quantity: 0, reason: row.status === "dry" ? "Dry period" : NO_MILK_REASONS[1] }
      : { choice: "milk", quantity: row.suggested_qty, reason: NO_MILK_REASONS[0] });
  const pending = sheet.rows.filter((row) => !row.record);
  const toSave = pending.filter((row) => draftFor(row).choice !== "later");
  const savedLitres = sheet.rows.reduce((total, row) => total + (row.record?.quantity_liters ?? 0), 0);

  const rowErrors = useMemo(() => {
    const errors = new Map<number, string>();
    if (!isFailure(fetcher.data)) return errors;
    for (const [path, message] of Object.entries(fetcher.data.fieldErrors)) {
      const row = toSave[Number(path.split(".")[1])];
      if (row) errors.set(row.cow_id, message);
    }
    return errors;
  }, [fetcher.data, toSave]);

  function saveAll() {
    const records: CreateMilkRecordInput[] = toSave.map((row) => {
      const draft = draftFor(row);
      return draft.choice === "milk" && draft.quantity > 0
        ? { cow_id: row.cow_id, record_date: date, session, quantity_liters: draft.quantity }
        : { cow_id: row.cow_id, record_date: date, session, quantity_liters: 0, no_milk_reason: draft.reason };
    });
    void fetcher.submit({ intent: "save", records }, { method: "post", encType: "application/json" });
  }

  const list = useClientList(sheet.rows, (row) => `${row.cow_name} ${row.breed}`);
  const problemNames = sheet.rows.filter((row) => rowErrors.has(row.cow_id)).map((row) => row.cow_name);
  const canEdit = (record: MilkRecord) => canFixAny || (canWrite && record.recorded_by === userId && date === todayIso());

  return (
    <div className="milk-page">
      <PageHeader title="Milking" description="Each cow's last milk is filled in. Change only what is different, then save." />
      <RegisterToolbar date={date} session={session} />
      <StatStrip
        label="This session"
        stats={[
          { label: "Cows", value: String(sheet.rows.length) },
          { label: "Recorded", value: String(sheet.rows.length - pending.length), tone: "success" },
          { label: "Litres recorded", value: formatLitres(savedLitres), tone: "success" },
          ...(day.data ? [{ label: "Whole day so far", value: formatLitres(day.data.total_litres) }] : []),
        ]}
      />
      {isFailure(fetcher.data) && (
        <Alert tone="danger" title={fetcher.data.message}>
          {problemNames.length > 0 && <>Check {formatNames(problemNames)}. {problemNames.length === 1 ? "That cow is" : "Those cows are"} marked in red.</>}
        </Alert>
      )}
      {sheet.rows.length > 0 && <SearchBox label="Find a cow" placeholder="Cow name or breed" value={list.search} onSearch={list.setSearch} />}
      {sheet.rows.length === 0 ? (
        <EmptyState icon={Beef} title="No cows on the farm">Add cows on the Cows page first.</EmptyState>
      ) : list.matchCount === 0 ? (
        <EmptyState icon={SearchX} title={`No cow matches “${list.search}”`}>Try part of the cow's name or her breed.</EmptyState>
      ) : (
        <ul className="milk-page__rows" id={list.listId}>
          {list.pageRows.map((row, index) => (
            <MilkRowItem
              key={row.cow_id}
              row={row}
              index={index}
              draft={draftFor(row)}
              error={rowErrors.get(row.cow_id)}
              canWrite={canWrite}
              canEdit={row.record !== null && canEdit(row.record)}
              onDraft={(draft) => setDrafts((current) => ({ ...current, [row.cow_id]: draft }))}
              onEdit={() => row.record && setEditing(row.record)}
            />
          ))}
        </ul>
      )}
      <Pagination pagination={list.pagination} onPageChange={list.setPage} />
      {canWrite && toSave.length > 0 && (
        <div className="milk-page__savebar">
          <p><strong>{toSave.length}</strong> cow{toSave.length === 1 ? "" : "s"} to save</p>
          <Button size="lg" icon={Save} loading={fetcher.state !== "idle"} onClick={saveAll}>Save {toSave.length}</Button>
        </div>
      )}
      {editing && <EditMilkDialog record={editing} canDelete={canFixAny} onDone={(message) => { setEditing(null); if (message) toast.success(message); }} />}
    </div>
  );
}
