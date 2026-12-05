import type { AttendanceDay, AttendanceRecord, AttendanceStatus } from "@milk/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "../../../components/ui/toastContext";
import { toApiError } from "../../../lib/apiError";
import { staffKeys } from "../../staff/api/staff.queries";
import { attendanceKeys, changeAttendance, markAttendance, markMany } from "./attendance.api";

type Person = AttendanceDay["people"][number];

/** Puts marks on people in the cached sheet and recounts the totals. */
function withMarks(sheet: AttendanceDay, marks: ReadonlyMap<number, AttendanceStatus | AttendanceRecord>): AttendanceDay {
  const people = sheet.people.map((person): Person => {
    const mark = marks.get(person.employee_id);
    if (mark === undefined) return person;
    if (typeof mark !== "string") return { ...person, record: mark };
    const record: AttendanceRecord = person.record
      ? { ...person.record, status: mark }
      : { id: 0, employee_id: person.employee_id, employee_name: person.employee_name, role: person.role, attendance_date: sheet.date, status: mark, note: null };
    return { ...person, record };
  });
  const counts = { present: 0, half_day: 0, leave: 0, absent: 0, not_marked: 0 };
  for (const person of people) {
    if (person.record) counts[person.record.status] += 1;
    else counts.not_marked += 1;
  }
  return { ...sheet, people, counts };
}

/**
 * One tap marks a person; "everyone else present" marks the rest. The sheet changes at once
 * (optimistic) and goes back if the server refuses, with the reason in a toast.
 */
export function useAttendanceMarks(date: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const key = attendanceKeys.day(date);

  async function optimistic(marks: ReadonlyMap<number, AttendanceStatus>) {
    await queryClient.cancelQueries({ queryKey: key });
    const previous = queryClient.getQueryData<AttendanceDay>(key);
    if (previous) queryClient.setQueryData<AttendanceDay>(key, withMarks(previous, marks));
    return { previous };
  }

  function saved(records: readonly AttendanceRecord[]) {
    const sheet = queryClient.getQueryData<AttendanceDay>(key);
    if (sheet) queryClient.setQueryData<AttendanceDay>(key, withMarks(sheet, new Map(records.map((r) => [r.employee_id, r]))));
  }

  const shared = {
    onError: (error: Error, _vars: unknown, context: { previous: AttendanceDay | undefined } | undefined) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error(toApiError(error).message);
    },
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
        queryClient.invalidateQueries({ queryKey: staffKeys.all }),
      ]);
    },
  };

  const markOne = useMutation({
    mutationFn: ({ person, status }: { person: Person; status: AttendanceStatus }) =>
      person.record && person.record.id > 0
        ? changeAttendance(person.record.id, status)
        : markAttendance({ employee_id: person.employee_id, attendance_date: date, status }),
    onMutate: ({ person, status }) => optimistic(new Map([[person.employee_id, status]])),
    onSuccess: (record) => saved([record]),
    ...shared,
  });

  const markRestPresent = useMutation({
    mutationFn: (people: readonly Person[]) =>
      markMany(people.map((person) => ({ employee_id: person.employee_id, attendance_date: date, status: "present" as const }))),
    onMutate: (people) => optimistic(new Map(people.map((person) => [person.employee_id, "present" as const]))),
    onSuccess: (records) => {
      saved(records);
      toast.success(`${records.length} marked present`);
    },
    ...shared,
  });

  return { markOne, markRestPresent };
}
