import { ROLE_LABELS, type AttendanceDay, type AttendanceStatus } from "@milk/shared";
import { CheckCheck, SearchX, UsersRound } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../../components/ui/Button";
import { EmptyState } from "../../../components/ui/EmptyState";
import { Pagination } from "../../../components/ui/Pagination";
import { SearchBox } from "../../../components/ui/SearchBox";
import { useClientList } from "../../../lib/useClientList";
import { useAttendanceMarks } from "../api/useAttendanceMarks";
import "./AttendanceSheet.css";

const CHOICES: readonly { status: AttendanceStatus; short: string; label: string }[] = [
  { status: "present", short: "P", label: "Present" },
  { status: "half_day", short: "½", label: "Half day" },
  { status: "leave", short: "L", label: "Leave" },
  { status: "absent", short: "A", label: "Absent" },
];

/** One row per person with four big buttons. The chosen one stays lit. */
export function AttendanceSheet({ sheet, canWrite }: { sheet: AttendanceDay; canWrite: boolean }) {
  const { markOne, markRestPresent } = useAttendanceMarks(sheet.date);
  const [busy, setBusy] = useState<ReadonlySet<number>>(new Set());
  const unmarked = sheet.people.filter((person) => !person.record);
  const list = useClientList(sheet.people, (person) => `${person.employee_name} ${ROLE_LABELS[person.role]}`);

  function mark(person: AttendanceDay["people"][number], status: AttendanceStatus) {
    if (person.record?.status === status) return;
    setBusy((current) => new Set(current).add(person.employee_id));
    markOne.mutate(
      { person, status },
      {
        onSettled: () =>
          setBusy((current) => {
            const next = new Set(current);
            next.delete(person.employee_id);
            return next;
          }),
      },
    );
  }

  if (sheet.people.length === 0) return <EmptyState icon={UsersRound} title="Nobody was working here on this day" />;
  return (
    <div className="attendance-sheet">
      {canWrite && unmarked.length > 0 && (
        <div className="attendance-sheet__bulk">
          <p>
            <strong className="num">{unmarked.length}</strong> {unmarked.length === 1 ? "person is" : "people are"} not marked yet.
          </p>
          <Button icon={CheckCheck} loading={markRestPresent.isPending} onClick={() => markRestPresent.mutate(unmarked)}>
            {unmarked.length === sheet.people.length ? "Mark everyone present" : "Mark everyone else present"}
          </Button>
        </div>
      )}
      {sheet.people.length > 10 && <SearchBox label="Find a person" placeholder="Name or job" value={list.search} onSearch={list.setSearch} />}
      {list.matchCount === 0 && <EmptyState icon={SearchX} title={`Nobody matches “${list.search}”`} />}
      <ul className="attendance-sheet__list" id={list.listId}>
        {list.pageRows.map((person) => {
          const current = person.record?.status;
          const rowBusy = busy.has(person.employee_id) || (markRestPresent.isPending && !person.record?.id);
          return (
            <li key={person.employee_id} className="attendance-sheet__row" data-status={current ?? "none"}>
              <Link to={`/staff/${person.employee_id}`} className="attendance-sheet__who">
                <strong>{person.employee_name}</strong>
                <span>{ROLE_LABELS[person.role]}</span>
              </Link>
              <div className="attendance-sheet__choices" role="group" aria-label={`Attendance for ${person.employee_name}`}>
                {CHOICES.map((choice) => (
                  <button
                    key={choice.status}
                    type="button"
                    className="attendance-sheet__choice"
                    data-choice={choice.status}
                    aria-pressed={current === choice.status}
                    disabled={!canWrite || rowBusy}
                    title={choice.label}
                    onClick={() => mark(person, choice.status)}
                  >
                    <span className="attendance-sheet__short" aria-hidden="true">{choice.short}</span>
                    <span className="attendance-sheet__label">{choice.label}</span>
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
      <Pagination pagination={list.pagination} onPageChange={list.setPage} />
    </div>
  );
}
