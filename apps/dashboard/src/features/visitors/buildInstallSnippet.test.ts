import { describe, expect, it } from 'vitest';
import { buildInstallSnippet } from './buildInstallSnippet';

describe('buildInstallSnippet', () => {
  it('builds the script tag with the key and the api address', () => {
    const snippet = buildInstallSnippet({
      widgetUrl: 'https://cdn.example.com/engageflow.js',
      apiUrl: 'https://api.example.com',
      publicKey: `ef_${'a'.repeat(32)}`,
    });

    expect(snippet).toContain('src="https://cdn.example.com/engageflow.js"');
    expect(snippet).toContain(`data-key="ef_${'a'.repeat(32)}"`);
    expect(snippet).toContain('data-api="https://api.example.com"');
    expect(snippet.startsWith('<script')).toBe(true);
    expect(snippet.endsWith('></script>')).toBe(true);
  });
});
