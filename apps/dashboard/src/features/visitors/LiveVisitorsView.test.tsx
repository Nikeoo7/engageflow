import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { makeVisitor } from '../../test/visitors';
import { LiveVisitorsView } from './LiveVisitorsView';

const NOW = new Date('2026-12-12T10:00:30.000Z').getTime();
const SNIPPET = '<script data-key="ef_test"></script>';

describe('LiveVisitorsView', () => {
  it('shows the install snippet when nobody is on the site', () => {
    render(<LiveVisitorsView visitors={[]} connection="live" snippet={SNIPPET} now={NOW} />);

    expect(screen.getByText('No one is on your site right now')).toBeInTheDocument();
    expect(screen.getByLabelText('Tracking snippet')).toHaveTextContent(SNIPPET);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });

  it('lists each visitor with their page, time on page, status and source', () => {
    render(
      <LiveVisitorsView
        visitors={[
          makeVisitor({
            currentPath: '/pricing',
            currentPathSince: '2026-12-12T10:00:00.000Z',
            userAgent:
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            referrer: 'https://www.google.com/',
          }),
          makeVisitor({
            sessionId: '00000000-0000-4000-8000-00000000000b',
            visitorId: '00000000-0000-4000-8000-0000000000ff',
            currentPath: null,
            currentPathSince: null,
            idle: true,
          }),
        ]}
        connection="live"
        snippet={SNIPPET}
        now={NOW}
      />,
    );

    const rows = screen.getAllByRole('row');
    expect(rows).toHaveLength(3); // header + 2 visitors
    const first = within(rows[1] as HTMLElement);
    expect(first.getByText('/pricing')).toBeInTheDocument();
    expect(first.getByText('30s')).toBeInTheDocument();
    expect(first.getByText('Active')).toBeInTheDocument();
    expect(first.getByText('Chrome on macOS')).toBeInTheDocument();
    expect(first.getByText('google.com')).toBeInTheDocument();
    const second = within(rows[2] as HTMLElement);
    expect(second.getByText('Idle')).toBeInTheDocument();
    expect(second.getByText('Direct')).toBeInTheDocument();
    expect(screen.getByText('Install on your website')).toBeInTheDocument();
  });

  it('shows the visitor count', () => {
    render(
      <LiveVisitorsView visitors={[makeVisitor()]} connection="live" snippet={SNIPPET} now={NOW} />,
    );

    expect(screen.getByRole('heading', { name: 'Live visitors' })).toBeInTheDocument();
    expect(screen.getByText('1')).toBeInTheDocument();
  });

  it.each([
    ['connecting', 'Connecting…'],
    ['live', 'Live'],
    ['offline', 'Connection lost. Reconnecting…'],
    ['error', 'Could not load visitors. Reload the page to try again.'],
  ] as const)('tells the person when the connection is %s', (connection, text) => {
    render(<LiveVisitorsView visitors={[]} connection={connection} snippet={SNIPPET} now={NOW} />);

    // Not getByRole('status'): the install snippet has its own status region for "Copied".
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});
