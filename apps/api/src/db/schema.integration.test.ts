import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { generatePublicKey } from '../shared/ids.js';
import { createTestPrisma, resetDatabase } from '../test/db.js';

const prisma = createTestPrisma();

beforeEach(async () => {
  await resetDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});

function createUser(email = 'agent@example.com') {
  return prisma.user.create({
    data: { email, passwordHash: 'not-a-real-hash', name: 'Test User' },
  });
}

function createWorkspace(name = 'Acme') {
  return prisma.workspace.create({ data: { name, publicKey: generatePublicKey() } });
}

describe('database schema', () => {
  it('stores a user, a workspace and a membership and reads them back', async () => {
    const user = await createUser();
    const workspace = await createWorkspace();
    await prisma.membership.create({
      data: { userId: user.id, workspaceId: workspace.id, role: 'OWNER' },
    });

    const found = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: { memberships: true },
    });

    expect(found.memberships).toHaveLength(1);
    expect(found.memberships[0]?.role).toBe('OWNER');
    expect(found.memberships[0]?.workspaceId).toBe(workspace.id);
  });

  it('generates UUID v7 ids', async () => {
    const user = await createUser();

    // The 15th character of a UUID is its version digit.
    expect(user.id[14]).toBe('7');
  });

  it('rejects a second user with the same email', async () => {
    await createUser('same@example.com');

    await expect(createUser('same@example.com')).rejects.toMatchObject({ code: 'P2002' });
  });

  it('rejects the same user joining the same workspace twice', async () => {
    const user = await createUser();
    const workspace = await createWorkspace();
    const data = { userId: user.id, workspaceId: workspace.id, role: 'AGENT' } as const;
    await prisma.membership.create({ data });

    await expect(prisma.membership.create({ data })).rejects.toMatchObject({ code: 'P2002' });
  });

  it('lets one user belong to two workspaces with different roles', async () => {
    const user = await createUser();
    const first = await createWorkspace('First');
    const second = await createWorkspace('Second');
    await prisma.membership.create({
      data: { userId: user.id, workspaceId: first.id, role: 'OWNER' },
    });
    await prisma.membership.create({
      data: { userId: user.id, workspaceId: second.id, role: 'AGENT' },
    });

    const memberships = await prisma.membership.findMany({ where: { userId: user.id } });

    expect(memberships.map((m) => m.role).sort()).toEqual(['AGENT', 'OWNER']);
  });

  it('rejects a membership that points to a user that does not exist', async () => {
    const workspace = await createWorkspace();

    await expect(
      prisma.membership.create({
        data: {
          userId: '019b0000-0000-7000-8000-000000000000',
          workspaceId: workspace.id,
          role: 'AGENT',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });

  it('deletes memberships but keeps the user when a workspace is deleted', async () => {
    const user = await createUser();
    const workspace = await createWorkspace();
    await prisma.membership.create({
      data: { userId: user.id, workspaceId: workspace.id, role: 'ADMIN' },
    });

    await prisma.workspace.delete({ where: { id: workspace.id } });

    expect(await prisma.membership.count()).toBe(0);
    expect(await prisma.user.count()).toBe(1);
  });
});
