import type { MembersResponse, Role, WorkspaceResponse } from '@engageflow/contracts';
import { AppError } from '../../shared/errors.js';
import type { WorkspaceRepository } from './workspace.repository.js';

export class WorkspaceService {
  constructor(private readonly repo: WorkspaceRepository) {}

  /** The caller's role in the workspace, or null if they are not a member. */
  getMembershipRole(userId: string, workspaceId: string): Promise<Role | null> {
    return this.repo.findMembershipRole(userId, workspaceId);
  }

  async getWorkspace(workspaceId: string, role: Role): Promise<WorkspaceResponse> {
    const workspace = await this.repo.findWorkspace(workspaceId);
    if (!workspace) throw new AppError('NOT_FOUND', 'Workspace not found');
    return {
      id: workspace.id,
      name: workspace.name,
      publicKey: workspace.publicKey,
      role,
      createdAt: workspace.createdAt.toISOString(),
    };
  }

  async listMembers(workspaceId: string): Promise<MembersResponse> {
    return { members: await this.repo.listMembers(workspaceId) };
  }
}
