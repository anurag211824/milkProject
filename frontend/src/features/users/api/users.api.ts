import { systemUserSchema, type Pagination, type SystemUser, type UserAccessInput } from "@milk/shared";
import { apiList, apiSend } from "../../../lib/axios";

export interface UsersListParams {
  search?: string | undefined;
  access?: "enabled" | "disabled" | undefined;
  page: number;
}

export function fetchUsers(params: UsersListParams): Promise<{ rows: SystemUser[]; pagination: Pagination }> {
  return apiList("/users", systemUserSchema, { ...params, limit: 20, sortBy: "name" });
}

export function updateUserAccess(id: number, input: UserAccessInput): Promise<SystemUser> {
  return apiSend("patch", `/users/${id}/access`, input, systemUserSchema);
}
