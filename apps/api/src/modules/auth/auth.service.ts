import { randomUUID } from 'node:crypto';
import type {
  AuthResponse,
  LoginRequest,
  MeResponse,
  RegisterRequest,
} from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import type { AuthRepository, UserWithMemberships } from './auth.repository.js';
import type { PasswordHasher } from './password-hasher.js';
import { generateRefreshToken, hashRefreshToken, REFRESH_TOKEN_TTL_MS } from './refresh-token.js';
import type { RefreshTokenRepository } from './refresh-token.repository.js';
import type { TokenService } from './token-service.js';

/** What the routes need after a login: the JSON body and the raw refresh token for the cookie. */
export interface AuthSession {
  auth: AuthResponse;
  refreshToken: string;
}

function toProfile(user: UserWithMemberships): MeResponse {
  return {
    user: { id: user.id, name: user.name, email: user.email },
    memberships: user.memberships.map((m) => ({
      workspaceId: m.workspaceId,
      workspaceName: m.workspace.name,
      role: m.role,
    })),
  };
}

const invalidRefreshToken = () =>
  new AppError('UNAUTHENTICATED', 'Invalid or expired refresh token');

export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly repo: AuthRepository,
    private readonly refreshTokens: RefreshTokenRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterRequest): Promise<AuthSession> {
    const passwordHash = await this.hasher.hash(input.password);
    const user = await this.repo.createUserWithWorkspace({
      name: input.name,
      email: input.email,
      passwordHash,
      workspaceName: input.workspaceName,
    });
    return this.startSession(user, randomUUID());
  }

  async login(input: LoginRequest): Promise<AuthSession> {
    const user = await this.repo.findUserByEmail(input.email);
    // Always do one hash comparison, even for unknown emails, so the response
    // time does not reveal whether the account exists.
    const stored = user?.passwordHash ?? (await this.getDummyHash());
    const passwordOk = await this.hasher.verify(input.password, stored);
    if (!user || !passwordOk) {
      throw new AppError('UNAUTHENTICATED', 'Invalid email or password');
    }
    return this.startSession(user, randomUUID());
  }

  /**
   * Trades a refresh token for a new access token and a new refresh token (rotation).
   * Presenting a token that was already used means it was probably stolen, so the
   * whole family (every token from that login) is revoked.
   */
  async refresh(rawToken: string): Promise<AuthSession> {
    const record = await this.refreshTokens.findByHash(hashRefreshToken(rawToken));
    if (!record) throw invalidRefreshToken();

    const now = new Date();
    if (record.usedAt || record.revokedAt) {
      await this.refreshTokens.revokeFamily(record.familyId, now);
      throw invalidRefreshToken();
    }
    if (record.expiresAt <= now) throw invalidRefreshToken();

    // Only one of two simultaneous requests can win this; the other is treated as reuse.
    if (!(await this.refreshTokens.markUsed(record.id, now))) {
      await this.refreshTokens.revokeFamily(record.familyId, now);
      throw invalidRefreshToken();
    }

    const user = await this.repo.findUserById(record.userId);
    if (!user) {
      await this.refreshTokens.revokeFamily(record.familyId, now);
      throw invalidRefreshToken();
    }
    return this.startSession(user, record.familyId);
  }

  /** Ends the login the token belongs to. Safe to call with an unknown or missing token. */
  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    const record = await this.refreshTokens.findByHash(hashRefreshToken(rawToken));
    if (record) await this.refreshTokens.revokeFamily(record.familyId, new Date());
  }

  async getProfile(userId: string): Promise<MeResponse> {
    const user = await this.repo.findUserById(userId);
    // A valid token for a deleted user must not work.
    if (!user) throw new AppError('UNAUTHENTICATED', 'Invalid or expired access token');
    return toProfile(user);
  }

  private async startSession(user: UserWithMemberships, familyId: string): Promise<AuthSession> {
    const { token, hash } = generateRefreshToken();
    await this.refreshTokens.create({
      userId: user.id,
      familyId,
      tokenHash: hash,
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
    });
    const accessToken = await this.tokens.signAccessToken(user.id);
    return { auth: { ...toProfile(user), accessToken }, refreshToken: token };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('dummy-password-for-timing');
    return this.dummyHash;
  }
}
