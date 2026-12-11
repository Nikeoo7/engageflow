import { PRESENCE_TIMEOUT_MS, type LiveVisitorsResponse } from '@engageflow/contracts';
import type { TrackingRepository } from './tracking.repository.js';

/**
 * The snapshot a dashboard loads before it starts listening to live updates.
 * A visit counts as live if it has not ended and was seen recently, so visits whose end
 * timer was lost in a server restart stop showing up on their own.
 */
export class LiveVisitorsService {
  constructor(
    private readonly repo: TrackingRepository,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async list(workspaceId: string): Promise<LiveVisitorsResponse> {
    const activeSince = new Date(this.now().getTime() - PRESENCE_TIMEOUT_MS);
    return { visitors: await this.repo.listLiveSessions({ workspaceId, activeSince }) };
  }
}
