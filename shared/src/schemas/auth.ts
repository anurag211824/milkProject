import { z } from "zod";
import { ROLES } from "../enums.js";
import { PERMISSIONS } from "../permissions.js";
import { emailSchema } from "./common.js";

/** New passwords: 8 to 128 characters with at least one letter and one digit. */
export const newPasswordSchema = z
  .string()
  .min(8, "Use at least 8 characters")
  .max(128, "Use at most 128 characters")
  .regex(/[A-Za-z]/, "Add at least one letter")
  .regex(/[0-9]/, "Add at least one number");

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, "Enter your password").max(128),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password").max(128),
    newPassword: newPasswordSchema,
  })
  .strict()
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "The new password must be different from the current one",
    path: ["newPassword"],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(20, "This reset link is not valid").max(200),
    newPassword: newPasswordSchema,
  })
  .strict();
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const userAccessSchema = z
  .object({
    enabled: z.boolean(),
    email: emailSchema.optional(),
    password: newPasswordSchema.optional(),
  })
  .strict();
export type UserAccessInput = z.infer<typeof userAccessSchema>;

export const usersQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    role: z.enum(ROLES).optional(),
    access: z.enum(["enabled", "disabled"]).optional(),
    is_active: z.enum(["true", "false"]).transform((value) => value === "true").optional(),
    sortBy: z.enum(["name", "role", "created_at"]).default("name"),
    order: z.enum(["asc", "desc"]).default("asc"),
  })
  .strict();
export type UsersQuery = z.infer<typeof usersQuerySchema>;

// Response shapes, parsed by the frontend so external data is never cast.
export const authUserSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  email: z.string().nullable(),
  phone: z.string(),
  role: z.enum(ROLES),
  permissions: z.array(z.enum(PERMISSIONS)),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const loginResultSchema = z.object({
  accessToken: z.string(),
  expiresInSeconds: z.number().int(),
  user: authUserSchema,
});
export type LoginResult = z.infer<typeof loginResultSchema>;

export const systemUserSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  phone: z.string(),
  email: z.string().nullable(),
  role: z.enum(ROLES),
  is_active: z.boolean(),
  has_login: z.boolean(),
  can_have_login: z.boolean(),
  joining_date: z.string(),
});
export type SystemUser = z.infer<typeof systemUserSchema>;
