import { useState } from 'react';
import { Button } from '../../components/Button';
import styles from './LiveVisitors.module.css';

export function InstallSnippet({ snippet }: { snippet: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(snippet);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard access can be blocked. The text is selectable, so people can copy it by hand.
    }
  }

  return (
    <div className={styles.snippet}>
      <pre tabIndex={0} aria-label="Tracking snippet">
        <code>{snippet}</code>
      </pre>
      <div className={styles.snippetActions}>
        <Button variant="quiet" onClick={() => void copy()}>
          Copy snippet
        </Button>
        <span role="status">{copied ? 'Copied' : ''}</span>
      </div>
    </div>
  );
}
