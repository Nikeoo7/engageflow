import { z } from 'zod';

export const roleSchema = z.enum(['OWNER', 'ADMIN', 'AGENT']);
export type Role = z.infer<typeof roleSchema>;

/** Emails are compared case-insensitively, so we store and compare them lower-cased. */
const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email());

export const registerRequestSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: emailSchema,
  // Not trimmed: spaces are legitimate password characters. The maximum stops
  // someone from making the server hash a huge string.
  password: z.string().min(12).max(128),
  workspaceName: z.string().trim().min(1).max(100),
});
export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});
export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const authUserSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  email: z.string(),
});
export type AuthUser = z.infer<typeof authUserSchema>;

export const membershipSchema = z.object({
  workspaceId: z.uuid(),
  workspaceName: z.string(),
  role: roleSchema,
});
export type Membership = z.infer<typeof membershipSchema>;

/** Response of GET /auth/me. */
export const meResponseSchema = z.object({
  user: authUserSchema,
  memberships: z.array(membershipSchema),
});
export type MeResponse = z.infer<typeof meResponseSchema>;

/** Response of register and login: the profile plus a short-lived access token. */
export const authResponseSchema = meResponseSchema.extend({
  accessToken: z.string().min(1),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;
