import { describe, expect, it } from "vitest";
import { queryOne } from "../../db/query.js";
import { todayInBusinessTz } from "../../kernel/dates.js";
import { api, createEmployee, login, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "manager") => `Bearer ${await tokenFor(role)}`;
let phoneCounter = 0;
const newPhone = () => {
  phoneCounter += 1;
  return `8${String((Date.now() % 10_000_000) * 10 + phoneCounter).padStart(9, "0").slice(-9)}`;
};

describe("staff management", () => {
  it("adds a staff member and lists them; supervisors see basic fields only", async () => {
    const name = `Kiran ${Date.now() % 100000}`;
    const created = await api().post("/api/v1/employees").set("Authorization", await auth())
      .send({ name, phone: newPhone(), role: "milker", joining_date: "2026-03-01", monthly_salary: 9000 });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({ name, role: "milker", is_active: true });

    const full = await api().get(`/api/v1/employees?search=${encodeURIComponent(name)}`).set("Authorization", await auth("accountant"));
    expect(full.body.data[0]).toMatchObject({ name, monthly_salary: 9000, has_login: false });
    const basic = await api().get(`/api/v1/employees?search=${encodeURIComponent(name)}`).set("Authorization", await auth("supervisor"));
    expect(basic.body.data[0].name).toBe(name);
    expect(basic.body.data[0]).not.toHaveProperty("monthly_salary");
    expect((await api().get("/api/v1/employees").set("Authorization", await auth("milker"))).status).toBe(403);
  });

  it("shows this month's attendance rate in the list", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    await api().post("/api/v1/attendance").set("Authorization", await auth("supervisor"))
      .send({ employee_id: person.id, attendance_date: todayInBusinessTz(), status: "present" });
    const listed = await api().get(`/api/v1/employees?search=${encodeURIComponent(person.email)}`).set("Authorization", await auth());
    expect(listed.body.data[0].attendance_rate_month).toBe(100);
  });

  it("only the owner adds or edits managers; accountants cannot add staff", async () => {
    const body = { name: "New Manager", phone: newPhone(), role: "manager", joining_date: "2026-01-01", monthly_salary: 30000 };
    expect((await api().post("/api/v1/employees").set("Authorization", await auth()).send(body)).status).toBe(403);
    expect((await api().post("/api/v1/employees").set("Authorization", await auth("accountant")).send({ ...body, role: "milker" })).status).toBe(403);
    expect((await api().post("/api/v1/employees").set("Authorization", await auth("owner")).send(body)).status).toBe(201);
  });

  it("refuses a phone number someone else already has", async () => {
    const phone = newPhone();
    const body = { name: "First", phone, role: "helper", joining_date: "2026-01-01", monthly_salary: 6000 };
    expect((await api().post("/api/v1/employees").set("Authorization", await auth()).send(body)).status).toBe(201);
    const again = await api().post("/api/v1/employees").set("Authorization", await auth()).send({ ...body, name: "Second" });
    expect(again.status).toBe(409);
    expect(again.body.errors[0].path).toBe("phone");
  });

  it("edits details and audits the change", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    const edited = await api().patch(`/api/v1/employees/${person.id}`).set("Authorization", await auth()).send({ monthly_salary: 11000 });
    expect(edited.status).toBe(200);
    expect(edited.body.data.monthly_salary).toBe(11000);
    const audit = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM audit_logs WHERE action = 'employees.update' AND entity_id = $1", [String(person.id)]);
    expect(audit?.count).toBe(1);
  });

  it("marking someone as left signs them out; rejoining clears the leaving date", async () => {
    const person = await createEmployee("milker");
    await login(person.email, person.password);
    const left = await api().patch(`/api/v1/employees/${person.id}/status`).set("Authorization", await auth()).send({ is_active: false, leaving_date: todayInBusinessTz() });
    expect(left.status).toBe(200);
    expect(left.body.data).toMatchObject({ is_active: false, leaving_date: todayInBusinessTz() });
    expect((await api().post("/api/v1/auth/login").send({ email: person.email, password: person.password })).status).not.toBe(200);
    const tokens = await queryOne<{ count: number }>("SELECT count(*)::int AS count FROM refresh_tokens WHERE employee_id = $1 AND revoked_at IS NULL", [person.id]);
    expect(tokens?.count).toBe(0);

    const back = await api().patch(`/api/v1/employees/${person.id}/status`).set("Authorization", await auth()).send({ is_active: true });
    expect(back.body.data).toMatchObject({ is_active: true, leaving_date: null });
  });

  it("refuses leaving dates before joining and marking yourself as left", async () => {
    const person = await createEmployee("milker", { withLogin: false });
    expect((await api().patch(`/api/v1/employees/${person.id}/status`).set("Authorization", await auth()).send({ is_active: false, leaving_date: "2025-12-31" })).status).toBe(422);
    expect((await api().patch("/api/v1/employees/1/status").set("Authorization", await auth("owner")).send({ is_active: false })).status).toBe(409);
    expect((await api().patch("/api/v1/employees/8/status").set("Authorization", await auth()).send({ is_active: false })).status).toBe(403);
  });

  it("shows a person their own pay, but not someone else's", async () => {
    const person = await createEmployee("milker");
    const session = await login(person.email, person.password);
    expect((await api().get(`/api/v1/employees/${person.id}/payments`).set("Authorization", `Bearer ${session.token}`)).status).toBe(200);
    expect((await api().get("/api/v1/employees/4/payments").set("Authorization", `Bearer ${session.token}`)).status).toBe(403);
    const ravi = await api().get("/api/v1/employees/4/payments").set("Authorization", await auth("accountant"));
    expect(ravi.body.data.some((p: { type: string }) => p.type === "advance")).toBe(true);
  });

  it("lists deliveries done by an employee", async () => {
    const response = await api().get("/api/v1/employees/4/deliveries").set("Authorization", await auth());
    expect(response.status).toBe(200);
    expect(Array.isArray(response.body.data)).toBe(true);
  });
});
