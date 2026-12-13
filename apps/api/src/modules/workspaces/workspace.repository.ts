import type { Role } from '@engageflow/contracts';
import type { PrismaClient } from '../../db/prisma.js';

export interface WorkspaceRecord {
  id: string;
  name: string;
  publicKey: string;
  createdAt: Date;
}

export interface MemberRecord {
  userId: string;
  name: string;
  email: string;
  role: Role;
}

/** The only place in the workspaces module that talks to the database. */
export class WorkspaceRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async findMembershipRole(userId: string, workspaceId: string): Promise<Role | null> {
    const membership = await this.prisma.membership.findUnique({
      where: { userId_workspaceId: { userId, workspaceId } },
      select: { role: true },
    });
    return membership?.role ?? null;
  }

  findWorkspace(workspaceId: string): Promise<WorkspaceRecord | null> {
    return this.prisma.workspace.findUnique({
      where: { id: workspaceId },
      select: { id: true, name: true, publicKey: true, createdAt: true },
    });
  }

  async listMembers(workspaceId: string): Promise<MemberRecord[]> {
    const rows = await this.prisma.membership.findMany({
      where: { workspaceId },
      // Pick fields explicitly so the password hash can never leak into a response.
      select: { role: true, user: { select: { id: true, name: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      userId: row.user.id,
      name: row.user.name,
      email: row.user.email,
      role: row.role,
    }));
  }
}
