/** The tag a site owner pastes into their website. See docs/widget.md. */
export function buildInstallSnippet(input: {
  widgetUrl: string;
  apiUrl: string;
  publicKey: string;
}): string {
  return [
    '<script',
    '  async',
    `  src="${input.widgetUrl}"`,
    `  data-key="${input.publicKey}"`,
    `  data-api="${input.apiUrl}"`,
    '></script>',
  ].join('\n');
}
