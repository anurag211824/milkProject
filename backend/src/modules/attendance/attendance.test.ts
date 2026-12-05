import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { addDays, todayInBusinessTz } from "../../kernel/dates.js";
import { api, createEmployee, login, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "supervisor") => `Bearer ${await tokenFor(role)}`;
const mark = async (employee_id: number, attendance_date: string, status = "present") =>
  api().post("/api/v1/attendance").set("Authorization", await auth()).send({ employee_id, attendance_date, status });

describe("attendance", () => {
  it("marks a day once; a second mark for the same day is a conflict", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    const first = await mark(person.id, "2026-11-10", "half_day");
    expect(first.status).toBe(201);
    expect(first.body.data).toMatchObject({ employee_id: person.id, attendance_date: "2026-11-10", status: "half_day" });
    expect((await mark(person.id, "2026-11-10")).status).toBe(409);
  });

  it("refuses future days and days before the person joined", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    expect((await mark(person.id, addDays(todayInBusinessTz(), 1))).status).toBe(422);
    const early = await mark(person.id, "2025-12-31");
    expect(early.status).toBe(422);
    expect(early.body.errors[0].path).toBe("employee_id");
  });

  it("saves a bulk sheet all or nothing", async () => {
    const a = await createEmployee("milker", { withLogin: false });
    const b = await createEmployee("helper", { withLogin: false });
    const bad = await api().post("/api/v1/attendance/bulk").set("Authorization", await auth()).send({
      records: [
        { employee_id: a.id, attendance_date: "2026-11-12", status: "present" },
        { employee_id: b.id, attendance_date: "2025-01-01", status: "present" },
      ],
    });
    expect(bad.status).toBe(422);
    expect(bad.body.errors[0].path).toBe("records.1.employee_id");
    const none = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM employee_attendance WHERE employee_id = $1", [a.id]);
    expect(none?.count).toBe(0);

    const good = await api().post("/api/v1/attendance/bulk").set("Authorization", await auth()).send({
      records: [
        { employee_id: a.id, attendance_date: "2026-11-12", status: "present" },
        { employee_id: b.id, attendance_date: "2026-11-12", status: "leave" },
      ],
    });
    expect(good.status).toBe(201);
    expect(good.body.data).toHaveLength(2);
  });

  it("corrects a mark and records who changed it", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    const id = (await mark(person.id, "2026-11-14", "absent")).body.data.id;
    const fixed = await api().patch(`/api/v1/attendance/${id}`).set("Authorization", await auth()).send({ status: "present", note: "Came late" });
    expect(fixed.body.data).toMatchObject({ status: "present", note: "Came late" });
    const audit = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM audit_logs WHERE action = 'attendance.update' AND entity_id = $1", [String(id)]);
    expect(audit?.count).toBe(1);
  });

  it("lists everyone expected on a day with counts that add up", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    await mark(person.id, "2026-11-15", "absent");
    const sheet = await api().get("/api/v1/attendance/daily-report?date=2026-11-15").set("Authorization", await auth());
    const row = sheet.body.data.people.find((p: { employee_id: number }) => p.employee_id === person.id);
    expect(row.record.status).toBe("absent");
    expect(sheet.body.data.people.some((p: { role: string }) => p.role === "owner")).toBe(false);
    const counts = sheet.body.data.counts;
    expect(counts.present + counts.half_day + counts.leave + counts.absent + counts.not_marked).toBe(sheet.body.data.people.length);

    const absentees = await api().get("/api/v1/attendance/absentees?date=2026-11-15").set("Authorization", await auth());
    expect(absentees.body.data.absent.some((r: { employee_id: number }) => r.employee_id === person.id)).toBe(true);
  });

  it("gives a monthly report per person", async () => {
    const response = await api().get("/api/v1/attendance/monthly-report?month=2026-10").set("Authorization", await auth("accountant"));
    expect(response.status).toBe(200);
    const suresh = response.body.data.employees.find((e: { employee_id: number }) => e.employee_id === 2);
    expect(suresh.present + suresh.half_day + suresh.leave + suresh.absent + suresh.not_marked).toBe(31);
  });

  it("lets staff read their own history, not anyone else's", async () => {
    const person = await createEmployee("milker");
    await mark(person.id, "2026-11-16");
    const session = await login(person.email, person.password);
    const own = await api().get(`/api/v1/attendance/employee/${person.id}`).set("Authorization", `Bearer ${session.token}`);
    expect(own.body.data).toHaveLength(1);
    expect((await api().get("/api/v1/attendance/employee/2").set("Authorization", `Bearer ${session.token}`)).status).toBe(403);
    expect((await api().post("/api/v1/attendance").set("Authorization", `Bearer ${session.token}`).send({})).status).toBe(403);
  });
});
