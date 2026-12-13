import { z } from 'zod';
import { roleSchema } from './auth.js';
import { publicKeySchema } from './tracking.js';

/** Response of GET /workspaces/:workspaceId. `role` is the caller's own role in it. */
export const workspaceResponseSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  /** The key the tracking widget uses. Public by design, so every member may see it. */
  publicKey: publicKeySchema,
  role: roleSchema,
  createdAt: z.iso.datetime(),
});
export type WorkspaceResponse = z.infer<typeof workspaceResponseSchema>;

export const memberSchema = z.object({
  userId: z.uuid(),
  name: z.string(),
  email: z.string(),
  role: roleSchema,
});
export type Member = z.infer<typeof memberSchema>;

/** Response of GET /workspaces/:workspaceId/members. */
export const membersResponseSchema = z.object({
  members: z.array(memberSchema),
});
export type MembersResponse = z.infer<typeof membersResponseSchema>;
