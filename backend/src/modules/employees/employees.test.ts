import { describe, expect, it } from "vitest";
import { api, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0]) => `Bearer ${await tokenFor(role)}`;

describe("staff profiles and attendance history", () => {
  it("shows full details to the owner and basic details to a supervisor", async () => {
    const full = await api().get("/api/v1/employees/4").set("Authorization", await auth("owner"));
    expect(full.body.data).toMatchObject({ id: 4, name: "Ravi Kumar", monthly_salary: 12000, has_login: true });
    const basic = await api().get("/api/v1/employees/4").set("Authorization", await auth("supervisor"));
    expect(basic.body.data).toEqual({ id: 4, name: "Ravi Kumar", phone: "9810000004", role: "delivery_boy", is_active: true });
  });

  it("lets everyone see their own profile and attendance, but not other people's", async () => {
    const milker = await auth("milker");
    expect((await api().get("/api/v1/employees/5").set("Authorization", milker)).body.data.monthly_salary).toBe(11000);
    expect((await api().get("/api/v1/employees/5/attendance").set("Authorization", milker)).status).toBe(200);
    expect((await api().get("/api/v1/employees/4").set("Authorization", milker)).status).toBe(403);
    expect((await api().get("/api/v1/employees/4/attendance").set("Authorization", milker)).status).toBe(403);
  });

  it("returns months of attendance for the activity grid, with totals and month breakdown", async () => {
    const response = await api()
      .get("/api/v1/employees/4/attendance?startDate=2026-06-01&endDate=2026-11-30")
      .set("Authorization", await auth("manager"));
    expect(response.status).toBe(200);
    const { days, totals, months } = response.body.data;
    expect(days.length).toBeGreaterThan(150);
    expect(days.find((d: { date: string }) => d.date === "2026-11-24")).toMatchObject({ status: "half_day" });
    expect(totals.present + totals.half_day + totals.leave + totals.absent).toBe(totals.marked_days);
    expect(months.map((m: { month: string }) => m.month)).toEqual(["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11"]);
    expect(totals.attendance_rate).toBeGreaterThan(80);
  });

  it("lists active delivery people for the 'who delivered' picker", async () => {
    const response = await api().get("/api/v1/employees/role/delivery_boy").set("Authorization", await auth("supervisor"));
    expect(response.body.data[0]).toMatchObject({ id: 4, name: "Ravi Kumar" });
    expect((await api().get("/api/v1/employees/role/delivery_boy").set("Authorization", await auth("milker"))).status).toBe(403);
  });
});
