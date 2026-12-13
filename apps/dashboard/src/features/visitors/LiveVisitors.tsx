import { useAppSelector } from '../../app/hooks';
import { API_URL, WIDGET_URL } from '../../config';
import { useNow } from '../../lib/useNow';
import { useLiveVisitors } from '../../realtime/useLiveVisitors';
import { buildInstallSnippet } from './buildInstallSnippet';
import { LiveVisitorsView } from './LiveVisitorsView';
import { selectVisitors } from './visitorsSlice';

export function LiveVisitors({
  workspaceId,
  publicKey,
}: {
  workspaceId: string;
  publicKey: string;
}) {
  useLiveVisitors(workspaceId);
  const visitors = useAppSelector(selectVisitors);
  const connection = useAppSelector((state) => state.visitors.connection);
  const now = useNow(5000);

  return (
    <LiveVisitorsView
      visitors={visitors}
      connection={connection}
      snippet={buildInstallSnippet({ widgetUrl: WIDGET_URL, apiUrl: API_URL, publicKey })}
      now={now}
    />
  );
}
