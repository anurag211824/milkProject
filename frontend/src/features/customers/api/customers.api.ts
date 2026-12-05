import {
  billSchema, customerCalendarSchema, customerSchema, entrySchema, ledgerSchema, paymentSchema, planSchema,
  type Bill, type CreateCustomerInput, type CreatePlanInput, type Customer, type CustomerCalendar, type Entry,
  type Ledger, type Pagination, type Payment, type Plan, type UpdateCustomerInput,
} from "@milk/shared";
import { apiGet, apiList, apiSend } from "../../../lib/axios";

export interface CustomerListParams {
  search?: string | undefined;
  status: "active" | "inactive" | "all";
  delivery?: "home_delivery" | "pickup" | undefined;
  page: number;
}

type Paged<T> = Promise<{ rows: T[]; pagination: Pagination }>;

export function fetchCustomers(params: CustomerListParams): Paged<Customer> {
  return apiList("/customers", customerSchema, {
    search: params.search,
    delivery: params.delivery,
    is_active: params.status === "all" ? undefined : String(params.status === "active"),
    page: params.page,
    limit: 25,
    sortBy: "name",
  });
}

export const fetchCustomer = (id: number): Promise<Customer> => apiGet(`/customers/${id}`, customerSchema);
export const createCustomer = (input: CreateCustomerInput): Promise<Customer> => apiSend("post", "/customers", input, customerSchema);
export const updateCustomer = (id: number, input: UpdateCustomerInput): Promise<Customer> =>
  apiSend("patch", `/customers/${id}`, input, customerSchema);
export const setCustomerStatus = (id: number, isActive: boolean): Promise<Customer> =>
  apiSend("patch", `/customers/${id}/status`, { is_active: isActive }, customerSchema);

export const fetchCustomerCalendar = (id: number): Promise<CustomerCalendar> =>
  apiGet(`/daily-entries/customer/${id}/calendar`, customerCalendarSchema);

export const fetchCustomerPlans = (id: number): Paged<Plan> => apiList(`/customers/${id}/plans`, planSchema, { limit: 100 });
export const createPlan = (input: CreatePlanInput): Promise<Plan> => apiSend("post", "/customer-plans", input, planSchema);
export const closePlan = (id: number, endDate: string): Promise<Plan> =>
  apiSend("patch", `/customer-plans/${id}/close`, { end_date: endDate }, planSchema);

export const fetchCustomerEntries = (id: number, page: number): Paged<Entry> =>
  apiList(`/customers/${id}/entries`, entrySchema, { page, limit: 31 });
export const fetchCustomerBills = (id: number, page: number): Paged<Bill> =>
  apiList(`/customers/${id}/bills`, billSchema, { page, limit: 20 });
export const fetchCustomerPayments = (id: number, page: number): Paged<Payment> =>
  apiList(`/customers/${id}/payments`, paymentSchema, { page, limit: 20 });
export const fetchLedger = (id: number): Promise<Ledger> => apiGet(`/customers/${id}/ledger`, ledgerSchema);
