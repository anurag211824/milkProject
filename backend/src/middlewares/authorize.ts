import type { RequestHandler } from "express";
import { ApiError } from "../kernel/ApiError.js";
import { accessList, hasAnyPermission, type Access } from "../kernel/permissions.js";

/** Allows the request when the signed-in user has any of the listed permissions. */
export function authorize(access: Access): RequestHandler {
  const required = accessList(access);
  return (req, _res, next) => {
    if (!req.user) throw ApiError.unauthorized();
    if (required !== null && !hasAnyPermission(req.user, required)) throw ApiError.forbidden();
    next();
  };
}
