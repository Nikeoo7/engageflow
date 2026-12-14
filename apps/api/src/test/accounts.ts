import type { Express } from 'express';
import request from 'supertest';
import { authResponseSchema, type Role } from '@engageflow/contracts';
import type { PrismaClient } from '../db/prisma.js';

/** Helpers that create real users through the real API, for tests that need people with roles. */
export function createAccounts(app: Express, prisma: PrismaClient) {
  /** Registers a user who owns a brand-new workspace. */
  async function signUp(name: string) {
    const res = await request(app)
      .post('/auth/register')
      .send({
        name,
        email: `${name.toLowerCase()}@example.com`,
        password: 'correct horse battery',
        workspaceName: `${name} Inc`,
      });
    const body = authResponseSchema.parse(res.body);
    return {
      token: body.accessToken,
      userId: body.user.id,
      workspaceId: body.memberships[0]?.workspaceId as string,
    };
  }

  /** Invitations are not built yet, so tests add members straight into the database. */
  async function addMember(name: string, workspaceId: string, role: Role) {
    const user = await signUp(name);
    await prisma.membership.create({ data: { userId: user.userId, workspaceId, role } });
    return user;
  }

  return { signUp, addMember };
}
