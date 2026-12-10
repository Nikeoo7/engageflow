import { skipToken } from '@reduxjs/toolkit/query/react';
import type { Role } from '@engageflow/contracts';
import { useGetMembersQuery, useGetWorkspaceQuery, useLogoutMutation } from '../../api/api';
import { useAppSelector } from '../../app/hooks';
import { Button } from '../../components/Button';
import { getErrorMessage } from '../../lib/errors';
import styles from './DashboardPage.module.css';

const ROLE_LABELS: Record<Role, string> = { OWNER: 'Owner', ADMIN: 'Admin', AGENT: 'Agent' };

export function DashboardPage() {
  const user = useAppSelector((state) => state.auth.user);
  // One workspace per account for now. A workspace switcher comes later.
  const membership = useAppSelector((state) => state.auth.memberships[0]);
  const [logout, { isLoading: isLoggingOut }] = useLogoutMutation();

  const workspaceId = membership?.workspaceId;
  // Hiding the team list is only a convenience. The API enforces this rule itself.
  const canSeeTeam = membership?.role === 'OWNER' || membership?.role === 'ADMIN';

  const workspace = useGetWorkspaceQuery(workspaceId ?? skipToken);
  const members = useGetMembersQuery(workspaceId && canSeeTeam ? workspaceId : skipToken);

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <p className={styles.brand}>EngageFlow</p>
        <div className={styles.account}>
          <span>{user?.name}</span>
          <Button variant="quiet" onClick={() => void logout()} disabled={isLoggingOut}>
            Log out
          </Button>
        </div>
      </header>

      <main className={styles.main}>
        <section className={styles.workspace} aria-labelledby="workspace-title">
          {workspace.isError ? (
            <p role="alert" className={styles.alert}>
              {getErrorMessage(workspace.error)}
            </p>
          ) : (
            <>
              <h1 id="workspace-title">
                {workspace.data?.name ?? membership?.workspaceName ?? '…'}
              </h1>
              {workspace.data ? (
                <p className={styles.meta}>
                  <span className={styles.role}>{ROLE_LABELS[workspace.data.role]}</span>
                  Created {new Date(workspace.data.createdAt).toLocaleDateString()}
                </p>
              ) : null}
            </>
          )}
        </section>

        <section className={styles.empty} aria-labelledby="visitors-title">
          <h2 id="visitors-title">
            <span className={styles.dot} aria-hidden="true" />
            Live visitors
          </h2>
          <p>No visitors yet. They will appear here once tracking is set up on your website.</p>
        </section>

        {canSeeTeam ? (
          <section aria-labelledby="team-title">
            <h2 id="team-title">Team</h2>
            {members.isError ? (
              <p role="alert" className={styles.alert}>
                {getErrorMessage(members.error)}
              </p>
            ) : (
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                  </tr>
                </thead>
                <tbody>
                  {members.data?.members.map((member) => (
                    <tr key={member.userId}>
                      <td>{member.name}</td>
                      <td>{member.email}</td>
                      <td>{ROLE_LABELS[member.role]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        ) : null}
      </main>
    </div>
  );
}
