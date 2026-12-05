import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { env } from "../../config/env.js";
import { queryOne } from "../../db/query.js";
import { api, createBillableCustomer, generateBill, tokenFor } from "../../../test/helpers.js";

const auth = async (role: Parameters<typeof tokenFor>[0] = "accountant") => `Bearer ${await tokenFor(role)}`;
const settle = () => new Promise((resolve) => setTimeout(resolve, 50));

function signed(body: object) {
  const raw = JSON.stringify(body);
  const signature = `sha256=${createHmac("sha256", env.WHATSAPP_APP_SECRET).update(raw).digest("hex")}`;
  return { raw, signature };
}

function statusPayload(id: string, status: string) {
  return { object: "whatsapp_business_account", entry: [{ id: "x", changes: [{ field: "messages", value: { statuses: [{ id, status, timestamp: "1" }] } }] }] };
}

describe("WhatsApp messages", () => {
  it("sends a bill: pending, then sent, then delivered by the mock provider", async () => {
    const response = await api().post("/api/v1/messages/bills/2/send").set("Authorization", await auth());
    expect(response.status).toBe(201);
    expect(response.body.data).toMatchObject({ type: "bill", status: "sent", phone: "9876543211", bill_number: "MILK-2026-11-002" });
    await settle();
    const after = await api().get(`/api/v1/messages/${response.body.data.id}`).set("Authorization", await auth());
    expect(after.body.data.status).toBe("delivered");
  });

  it("allows one reminder per bill in the cooldown period (409 on the second)", async () => {
    const customer = await createBillableCustomer(["2026-10-01"]);
    const billId = await generateBill(customer.id, "2026-10-01", "2026-10-01");
    expect((await api().post(`/api/v1/messages/bills/${billId}/remind`).set("Authorization", await auth())).status).toBe(201);
    expect((await api().post(`/api/v1/messages/bills/${billId}/remind`).set("Authorization", await auth())).status).toBe(409);
    expect((await api().post("/api/v1/messages/bills/2/remind").set("Authorization", await auth())).status).toBe(409);
  });

  it("verifies the webhook subscription with the verify token", async () => {
    const good = await api().get(`/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${env.WHATSAPP_VERIFY_TOKEN}&hub.challenge=abc123`);
    expect(good.status).toBe(200);
    expect(good.text).toBe("abc123");
    expect((await api().get("/api/v1/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=x")).status).toBe(403);
  });

  it("applies signed status callbacks; replays and out-of-order updates are harmless", async () => {
    const sent = await api().post("/api/v1/messages/bills/2/send").set("Authorization", await auth());
    const providerId: string = sent.body.data.provider_message_id;
    const read = signed(statusPayload(providerId, "read"));
    const post = (raw: string, signature: string) =>
      api().post("/api/v1/webhooks/whatsapp").set("Content-Type", "application/json").set("X-Hub-Signature-256", signature).send(raw);

    expect((await post(read.raw, "sha256=bad")).status).toBe(401);
    const first = await post(read.raw, read.signature);
    expect(first.body.data).toEqual({ received: 1, changed: 1 });
    const replay = await post(read.raw, read.signature);
    expect(replay.status).toBe(200);
    expect(replay.body.data).toEqual({ received: 1, changed: 0 });
    const late = signed(statusPayload(providerId, "delivered"));
    expect((await post(late.raw, late.signature)).body.data.changed).toBe(0);
    await settle();
    const row = await queryOne<{ status: string }>("SELECT status FROM message_logs WHERE provider_message_id = $1", [providerId]);
    expect(row?.status).toBe("read");
  });

  it("sends payment receipts and retries failed messages", async () => {
    const receipt = await api().post("/api/v1/messages/payments/2/receipt").set("Authorization", await auth());
    expect(receipt.body.data).toMatchObject({ type: "payment_receipt", payment_id: 2, status: "sent" });
    const id: number = receipt.body.data.id;
    expect((await api().post(`/api/v1/messages/${id}/retry`).set("Authorization", await auth())).status).toBe(409);
    await queryOne("UPDATE message_logs SET status = 'failed', error_message = 'test' WHERE id = $1", [id]);
    const retried = await api().post(`/api/v1/messages/${id}/retry`).set("Authorization", await auth());
    expect(retried.body.data).toMatchObject({ status: "sent", error_message: null });
    const list = await api().get("/api/v1/messages?type=payment_receipt").set("Authorization", await auth());
    expect(list.body.data.length).toBeGreaterThanOrEqual(1);
    expect((await api().get("/api/v1/messages").set("Authorization", await auth("supervisor"))).status).toBe(403);
  });
});
