import type { LiveVisitor } from '@engageflow/contracts';
import { describeDevice, formatDuration, referrerHost } from '../../lib/format';
import { InstallSnippet } from './InstallSnippet';
import type { ConnectionStatus } from './visitorsSlice';
import styles from './LiveVisitors.module.css';

const CONNECTION_LABELS: Record<ConnectionStatus, string> = {
  connecting: 'Connecting…',
  live: 'Live',
  offline: 'Connection lost. Reconnecting…',
  error: 'Could not load visitors. Reload the page to try again.',
};

interface Props {
  visitors: LiveVisitor[];
  connection: ConnectionStatus;
  snippet: string;
  /** Milliseconds since 1970, passed in so tests can fix the time. */
  now: number;
}

/** Only shows what it is given. The container (LiveVisitors) supplies the live data. */
export function LiveVisitorsView({ visitors, connection, snippet, now }: Props) {
  return (
    <section aria-labelledby="visitors-title">
      <div className={styles.heading}>
        <h2 id="visitors-title">Live visitors</h2>
        <span className={styles.count}>{visitors.length}</span>
        <p role="status" className={connection === 'live' ? styles.statusLive : styles.statusOther}>
          {CONNECTION_LABELS[connection]}
        </p>
      </div>

      {visitors.length > 0 ? (
        <>
          <table className={styles.table}>
            <thead>
              <tr>
                <th scope="col">Visitor</th>
                <th scope="col">Page</th>
                <th scope="col">On page</th>
                <th scope="col">Status</th>
                <th scope="col">Device</th>
                <th scope="col">From</th>
              </tr>
            </thead>
            <tbody>
              {visitors.map((visitor) => (
                <tr key={visitor.sessionId}>
                  <td>Visitor {visitor.visitorId.slice(-4)}</td>
                  <td className={styles.path}>{visitor.currentPath ?? '—'}</td>
                  <td>
                    {visitor.currentPathSince
                      ? formatDuration(now - new Date(visitor.currentPathSince).getTime())
                      : '—'}
                  </td>
                  <td>
                    <span className={visitor.idle ? styles.idle : styles.active}>
                      {visitor.idle ? 'Idle' : 'Active'}
                    </span>
                  </td>
                  <td>{describeDevice(visitor.userAgent)}</td>
                  <td>{referrerHost(visitor.referrer) ?? 'Direct'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className={styles.install}>
            <summary>Install on your website</summary>
            <InstallSnippet snippet={snippet} />
          </details>
        </>
      ) : (
        <div className={styles.empty}>
          <h3>No one is on your site right now</h3>
          <p>
            Add this snippet to your website, just before the closing &lt;/body&gt; tag. Visitors
            appear here within a second of opening a page.
          </p>
          <InstallSnippet snippet={snippet} />
        </div>
      )}
    </section>
  );
}
