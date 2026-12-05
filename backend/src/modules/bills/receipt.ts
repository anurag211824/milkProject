import type { Receipt } from "@milk/shared";
import type { Response } from "express";
import PDFDocument from "pdfkit";
import { env } from "../../config/env.js";
import { queryOne } from "../../db/query.js";
import { ApiError } from "../../kernel/ApiError.js";
import { formatDay } from "../../kernel/format.js";
import { dec, litres, money } from "../../kernel/money.js";
import { rupees } from "../messages/messageText.js";
import * as bills from "./bills.service.js";

/** Everything printed on a bill: business, customer, day-by-day milk, totals and payments. */
export async function receiptData(billId: number): Promise<Receipt> {
  const bill = await bills.get(billId);
  const customer = await queryOne<{ id: number; name: string; address: string; whatsapp_no: string }>(
    "SELECT id, name, address, whatsapp_no FROM customers WHERE id = $1",
    [bill.customer_id],
  );
  if (!customer) throw ApiError.notFound("Customer not found");
  const entries = await bills.entries(billId);
  const days = new Map<string, Receipt["days"][number]>();
  for (const entry of entries) {
    const day = days.get(entry.entry_date) ?? { date: entry.entry_date, morning: null, evening: null, amount: 0, delivered: false };
    day[entry.session] = entry.status === "present" ? entry.milk_quantity : 0;
    day.amount = money(dec(day.amount).plus(entry.amount));
    day.delivered = day.delivered || entry.delivered_at !== null;
    days.set(entry.entry_date, day);
  }
  return {
    business: { name: env.BUSINESS_NAME, address: env.BUSINESS_ADDRESS, phone: env.BUSINESS_PHONE },
    bill,
    customer,
    days: [...days.values()],
    payments: await bills.payments(billId),
  };
}

const COLUMNS = [
  { title: "Date", x: 50, width: 120, align: "left" },
  { title: "Morning (L)", x: 170, width: 80, align: "right" },
  { title: "Evening (L)", x: 255, width: 80, align: "right" },
  { title: "Delivered", x: 340, width: 70, align: "center" },
  { title: "Amount", x: 415, width: 130, align: "right" },
] as const;

/** Absent sessions are stored as 0 litres; say so in words on paper. */
const litre = (value: number | null) => (value === null ? "-" : value === 0 ? "Absent" : String(litres(value)));

/** Streams the bill as an A4 PDF. Rupees are written "Rs." because the built-in PDF fonts have no rupee sign. */
export function writeReceiptPdf(receipt: Receipt, res: Response): void {
  const { bill, customer } = receipt;
  const doc = new PDFDocument({ size: "A4", margin: 50, info: { Title: `Bill ${bill.bill_number}`, Author: receipt.business.name } });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `inline; filename="${bill.bill_number}.pdf"`);
  doc.pipe(res);

  doc.font("Helvetica-Bold").fontSize(20).text(receipt.business.name);
  doc.font("Helvetica").fontSize(9).fillColor("#555555");
  if (receipt.business.address) doc.text(receipt.business.address);
  if (receipt.business.phone) doc.text(`Phone: ${receipt.business.phone}`);
  doc.moveDown();
  doc.fillColor("#000000").font("Helvetica-Bold").fontSize(14).text(`Milk bill ${bill.bill_number}`);
  doc.font("Helvetica").fontSize(10);
  doc.text(`Period: ${formatDay(bill.start_date)} to ${formatDay(bill.end_date)}    Due by: ${formatDay(bill.due_date)}`);
  doc.text(`Customer: ${customer.name}, ${customer.address}    WhatsApp: ${customer.whatsapp_no}`);
  doc.moveDown();

  const header = () => {
    const y = doc.y;
    doc.font("Helvetica-Bold").fontSize(9);
    for (const col of COLUMNS) doc.text(col.title, col.x, y, { width: col.width, align: col.align });
    doc.moveTo(50, doc.y + 2).lineTo(545, doc.y + 2).strokeColor("#999999").stroke();
    doc.moveDown(0.5);
    doc.font("Helvetica").fontSize(9);
  };
  header();
  for (const day of receipt.days) {
    if (doc.y > doc.page.height - 160) {
      doc.addPage();
      header();
    }
    const y = doc.y;
    const cells = [formatDay(day.date), litre(day.morning), litre(day.evening), day.delivered ? "Yes" : "", rupees(day.amount)];
    COLUMNS.forEach((col, index) => doc.text(cells[index] ?? "", col.x, y, { width: col.width, align: col.align }));
    doc.moveDown(0.2);
  }
  doc.moveDown();

  const line = (label: string, value: string, bold = false) => {
    const y = doc.y;
    doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 12 : 10);
    doc.text(label, 300, y, { width: 140 });
    doc.text(value, 440, y, { width: 105, align: "right" });
    doc.moveDown(0.3);
  };
  line(`Milk (${litres(bill.total_milk)} L)`, rupees(bill.milk_charge));
  line("Delivery", rupees(bill.delivery_charge));
  line("Previous balance", rupees(bill.previous_balance));
  line("Total", rupees(bill.total_charge), true);
  line("Paid", rupees(bill.amount_paid));
  line("Balance due", rupees(bill.outstanding), true);
  if (bill.bill_status === "cancelled") line("Status", "CANCELLED", true);

  const paid = receipt.payments.filter((payment) => !payment.is_reversed);
  if (paid.length > 0) {
    doc.moveDown().font("Helvetica-Bold").fontSize(10).text("Payments received", 50);
    doc.font("Helvetica").fontSize(9);
    for (const payment of paid) doc.text(`${formatDay(payment.paid_on)}  ${payment.mode.toUpperCase()}  ${rupees(payment.amount)}`, 50);
  }
  doc.moveDown(2).fontSize(9).fillColor("#555555").text("Thank you for your business.", 50, doc.y, { align: "center", width: 495 });
  doc.end();
}
