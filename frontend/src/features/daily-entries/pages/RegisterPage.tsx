import type { CreateEntryInput, Entry, RegisterRow } from "@milk/shared";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ClipboardList, Save, SearchX, UserPlus } from "lucide-react";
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
import { formatLitres, formatMoney, formatNames } from "../../../lib/format";
import { isFailure } from "../../../lib/forms";
import { useClientList } from "../../../lib/useClientList";
import { useFetcherDone } from "../../../lib/useFetcherDone";
import { registerQuery } from "../api/entries.queries";
import { AddEntryDialog } from "../components/AddEntryDialog";
import { EditEntryDialog } from "../components/EditEntryDialog";
import { RegisterRowItem, type Draft } from "../components/RegisterRowItem";
import { RegisterToolbar } from "../components/RegisterToolbar";
import type { registerAction, registerLoader } from "../routes";
import "./RegisterPage.css";

/** Morning or evening milk for everyone at once: usual litres are pre-filled, change only the exceptions. */
export function RegisterPage() {
  const { date, session, canWrite } = useLoaderData<typeof registerLoader>();
  return <RegisterBody key={`${date}-${session}`} date={date} session={session} canWrite={canWrite} />;
}

function RegisterBody({ date, session, canWrite }: { date: string; session: "morning" | "evening"; canWrite: boolean }) {
  const { data: register } = useSuspenseQuery(registerQuery(date, session));
  const fetcher = useFetcher<typeof registerAction>();
  const toast = useToast();
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [editing, setEditing] = useState<Entry | null>(null);
  const [adding, setAdding] = useState(false);
  useFetcherDone(fetcher.state, fetcher.data, (message) => toast.success(message));

  const draftFor = (row: RegisterRow): Draft => drafts[row.customer_id] ?? { choice: "took", quantity: row.planned_qty };
  const pending = register.rows.filter((row) => !row.entry);
  const toSave = pending.filter((row) => draftFor(row).choice !== "later");
  const saved = register.rows.filter((row) => row.entry);
  const savedLitres = saved.reduce((total, row) => total + (row.entry?.milk_quantity ?? 0), 0);
  const savedAmount = saved.reduce((total, row) => total + (row.entry?.amount ?? 0), 0);

  // Bulk errors come back as entries.<index>.<field>; show each on its customer's row.
  const rowErrors = useMemo(() => {
    const errors = new Map<number, string>();
    if (!isFailure(fetcher.data)) return errors;
    for (const [path, message] of Object.entries(fetcher.data.fieldErrors)) {
      const index = Number(path.split(".")[1]);
      const row = toSave[index];
      if (row) errors.set(row.customer_id, message);
    }
    return errors;
  }, [fetcher.data, toSave]);

  function saveAll() {
    const entries: CreateEntryInput[] = toSave.map((row) => {
      const draft = draftFor(row);
      return draft.choice === "absent"
        ? { customer_id: row.customer_id, entry_date: date, session, status: "absent" }
        : { customer_id: row.customer_id, entry_date: date, session, status: "present", milk_quantity: draft.quantity };
    });
    void fetcher.submit({ intent: "save", entries }, { method: "post", encType: "application/json" });
  }

  const list = useClientList(register.rows, (row) => `${row.customer_name} ${row.whatsapp_no} ${row.address}`);
  const problemNames = register.rows.filter((row) => rowErrors.has(row.customer_id)).map((row) => row.customer_name);

  return (
    <div className="register-page">
      <PageHeader
        title="Daily register"
        description="Everyone's usual milk is filled in. Change only who was absent or took a different amount, then save."
        actions={canWrite && <Button variant="secondary" icon={UserPlus} onClick={() => setAdding(true)}>Add someone else</Button>}
      />
      <RegisterToolbar date={date} session={session} />
      <StatStrip
        label="This session"
        stats={[
          { label: "Customers", value: String(register.rows.length) },
          { label: "Saved", value: String(saved.length), tone: "success" },
          { label: "Not saved", value: String(pending.length), tone: pending.length > 0 ? "accent" : "default" },
          { label: "Litres saved", value: formatLitres(savedLitres) },
          { label: "Value", value: formatMoney(savedAmount) },
        ]}
      />
      {isFailure(fetcher.data) && rowErrors.size > 0 && (
        <Alert tone="danger" title={fetcher.data.message}>Check {formatNames(problemNames)}. {rowErrors.size === 1 ? "That row is" : "Those rows are"} marked in red.</Alert>
      )}
      {isFailure(fetcher.data) && rowErrors.size === 0 && <Alert tone="danger" title={fetcher.data.message} />}
      {register.rows.length > 0 && <SearchBox label="Find a customer" placeholder="Name, phone or address" value={list.search} onSearch={list.setSearch} />}
      {register.rows.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Nobody is expected this session">Customers with a milk plan for this day appear here.</EmptyState>
      ) : list.matchCount === 0 ? (
        <EmptyState icon={SearchX} title={`Nobody matches “${list.search}”`}>Try part of the name, the phone number or the address.</EmptyState>
      ) : (
        <ul className="register-page__rows" id={list.listId}>
          {list.pageRows.map((row, index) => (
            <RegisterRowItem
              key={row.customer_id}
              row={row}
              index={index}
              draft={draftFor(row)}
              error={rowErrors.get(row.customer_id)}
              canWrite={canWrite}
              onDraft={(draft) => setDrafts((current) => ({ ...current, [row.customer_id]: draft }))}
              onEdit={() => row.entry && setEditing(row.entry)}
            />
          ))}
        </ul>
      )}
      <Pagination pagination={list.pagination} onPageChange={list.setPage} />
      {canWrite && toSave.length > 0 && (
        <div className="register-page__savebar">
          <p>
            <strong>{toSave.length}</strong> to save
            {pending.length > toSave.length && <span> · {pending.length - toSave.length} marked “Not yet”</span>}
          </p>
          <Button size="lg" icon={Save} loading={fetcher.state !== "idle"} onClick={saveAll}>
            Save {toSave.length}
          </Button>
        </div>
      )}
      {editing && <EditEntryDialog entry={editing} onDone={(message) => { setEditing(null); if (message) toast.success(message); }} />}
      {adding && (
        <AddEntryDialog
          date={date}
          session={session}
          exclude={new Set(register.rows.map((row) => row.customer_id))}
          onDone={(message) => { setAdding(false); if (message) toast.success(message); }}
        />
      )}
    </div>
  );
}
