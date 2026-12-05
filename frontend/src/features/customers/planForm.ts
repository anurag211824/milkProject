import { numberValue, textValue } from "../../lib/forms";

/** Reads the shared plan fields (named plan.*) from a form into an object for the plan schemas. */
export function planFromForm(form: FormData) {
  const home = form.get("plan.delivery") === "home_delivery";
  return {
    morning_qty: numberValue(form, "plan.morning_qty") ?? 0,
    evening_qty: numberValue(form, "plan.evening_qty") ?? 0,
    price_agreed: numberValue(form, "plan.price_agreed"),
    is_home_delivery: home,
    delivery_charge_per_day: home ? (numberValue(form, "plan.delivery_charge_per_day") ?? 0) : 0,
    model: textValue(form, "plan.model") ?? "monthly",
    start_date: textValue(form, "plan.start_date"),
  };
}

/** Plan field errors come back as "plan.x" (new customer) or "x" (new plan); show them on the same inputs. */
export function planErrors(fieldErrors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, message] of Object.entries(fieldErrors)) {
    const name = key.startsWith("plan.") ? key.slice(5) : key;
    out[name] = message;
  }
  return out;
}
