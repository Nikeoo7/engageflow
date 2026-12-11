import type { Prisma } from '../../../generated/prisma/client.js';
import type { PrismaClient } from '../../db/prisma.js';
import { isUniqueViolation } from '../../db/errors.js';
import { AppError } from '../../shared/errors.js';
import { generatePublicKey } from '../../shared/ids.js';

const withMemberships = {
  memberships: { include: { workspace: true }, orderBy: { createdAt: 'asc' } },
} satisfies Prisma.UserInclude;

export type UserWithMemberships = Prisma.UserGetPayload<{ include: typeof withMemberships }>;

/** The only place in the auth module that talks to the database. */
export class AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  /** Creates the user, their workspace and the OWNER membership in one atomic write. */
  async createUserWithWorkspace(input: {
    name: string;
    email: string;
    passwordHash: string;
    workspaceName: string;
  }): Promise<UserWithMemberships> {
    try {
      return await this.prisma.user.create({
        data: {
          name: input.name,
          email: input.email,
          passwordHash: input.passwordHash,
          memberships: {
            create: {
              role: 'OWNER',
              workspace: {
                create: { name: input.workspaceName, publicKey: generatePublicKey() },
              },
            },
          },
        },
        include: withMemberships,
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        throw new AppError('CONFLICT', 'An account with this email already exists');
      }
      throw err;
    }
  }

  findUserByEmail(email: string): Promise<UserWithMemberships | null> {
    return this.prisma.user.findUnique({ where: { email }, include: withMemberships });
  }

  findUserById(id: string): Promise<UserWithMemberships | null> {
    return this.prisma.user.findUnique({ where: { id }, include: withMemberships });
  }
}
