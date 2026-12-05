import type { Bill, MessageType, Payment } from "@milk/shared";
import { env } from "../../config/env.js";
import { formatDay } from "../../kernel/format.js";
import type { OutgoingMessage } from "../../integrations/whatsapp/provider.js";

const RUPEES = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "Rs. 1,234.50": plain text that every phone and PDF font can show. */
export function rupees(value: number): string {
  return `Rs. ${RUPEES.format(value)}`;
}

const TEMPLATE: Readonly<Record<MessageType, () => string>> = {
  bill: () => env.WHATSAPP_TEMPLATE_BILL,
  reminder: () => env.WHATSAPP_TEMPLATE_REMINDER,
  payment_receipt: () => env.WHATSAPP_TEMPLATE_RECEIPT,
};

function message(type: MessageType, to: string, params: string[], text: string): OutgoingMessage {
  return { to, template: TEMPLATE[type](), language: env.WHATSAPP_TEMPLATE_LANGUAGE, params, text };
}

/** Template params: customer, bill number, period, total, due date. */
export function billMessage(bill: Bill, phone: string): OutgoingMessage {
  const period = `${formatDay(bill.start_date)} to ${formatDay(bill.end_date)}`;
  const params = [bill.customer_name, bill.bill_number, period, rupees(bill.total_charge), formatDay(bill.due_date)];
  const text = `Namaste ${params[0]}, your milk bill ${params[1]} for ${params[2]} is ${params[3]}. Please pay by ${params[4]}. - ${env.BUSINESS_NAME}`;
  return message("bill", phone, params, text);
}

/** Template params: customer, bill number, amount due, due date. */
export function reminderMessage(bill: Bill, phone: string): OutgoingMessage {
  const params = [bill.customer_name, bill.bill_number, rupees(bill.outstanding), formatDay(bill.due_date)];
  const text = `Namaste ${params[0]}, a gentle reminder: ${params[2]} is due on milk bill ${params[1]} (due ${params[3]}). - ${env.BUSINESS_NAME}`;
  return message("reminder", phone, params, text);
}

/** Template params: customer, amount, date, what it was for, balance still due. */
export function receiptMessage(payment: Payment, balance: number, phone: string): OutgoingMessage {
  const params = [payment.customer_name, rupees(payment.amount), formatDay(payment.paid_on), payment.bill_number ?? "advance", rupees(balance)];
  const text = `Namaste ${params[0]}, we received ${params[1]} on ${params[2]} for ${params[3]}. Balance due: ${params[4]}. Thank you! - ${env.BUSINESS_NAME}`;
  return message("payment_receipt", phone, params, text);
}
