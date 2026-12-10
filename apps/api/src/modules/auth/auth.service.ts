import type {
  AuthResponse,
  LoginRequest,
  MeResponse,
  RegisterRequest,
} from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import type { AuthRepository, UserWithMemberships } from './auth.repository.js';
import type { PasswordHasher } from './password-hasher.js';
import type { TokenService } from './token-service.js';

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

export class AuthService {
  private dummyHash?: Promise<string>;

  constructor(
    private readonly repo: AuthRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterRequest): Promise<AuthResponse> {
    const passwordHash = await this.hasher.hash(input.password);
    const user = await this.repo.createUserWithWorkspace({
      name: input.name,
      email: input.email,
      passwordHash,
      workspaceName: input.workspaceName,
    });
    return { ...toProfile(user), accessToken: await this.tokens.signAccessToken(user.id) };
  }

  async login(input: LoginRequest): Promise<AuthResponse> {
    const user = await this.repo.findUserByEmail(input.email);
    // Always do one hash comparison, even for unknown emails, so the response
    // time does not reveal whether the account exists.
    const stored = user?.passwordHash ?? (await this.getDummyHash());
    const passwordOk = await this.hasher.verify(input.password, stored);
    if (!user || !passwordOk) {
      throw new AppError('UNAUTHENTICATED', 'Invalid email or password');
    }
    return { ...toProfile(user), accessToken: await this.tokens.signAccessToken(user.id) };
  }

  async getProfile(userId: string): Promise<MeResponse> {
    const user = await this.repo.findUserById(userId);
    // A valid token for a deleted user must not work.
    if (!user) throw new AppError('UNAUTHENTICATED', 'Invalid or expired access token');
    return toProfile(user);
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash('dummy-password-for-timing');
    return this.dummyHash;
  }
}
