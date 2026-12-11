/** The few things the widget reads from a clicked element (a real `Element` fits). */
export interface ClickTarget {
  tagName: string;
  textContent: string | null;
  getAttribute(name: string): string | null;
}

/** Elements worth reporting. A click anywhere else is not a decision the visitor made. */
export const INTERACTIVE_SELECTOR =
  'a, button, [role="button"], input[type="submit"], input[type="button"]';

const MAX_LABEL_LENGTH = 80;

function tidy(text: string | null | undefined): string | undefined {
  const cleaned = text?.replace(/\s+/g, ' ').trim().slice(0, MAX_LABEL_LENGTH);
  return cleaned ? cleaned : undefined;
}

/**
 * Describes a click without ever reading what the visitor typed.
 * - Form fields are skipped. Only submit/button inputs are described, by their own caption.
 * - A site owner can set `data-ef-label` to choose the label, or `data-ef-ignore` on an
 *   element (handled by the caller) to skip it.
 */
export function describeClick(target: ClickTarget): { tag: string; label?: string } | null {
  const tag = target.tagName.toLowerCase().slice(0, 30);

  let label: string | undefined;
  if (tag === 'input') {
    const type = target.getAttribute('type')?.toLowerCase();
    if (type !== 'submit' && type !== 'button') return null;
    label = tidy(target.getAttribute('data-ef-label') ?? target.getAttribute('value'));
  } else {
    label = tidy(
      target.getAttribute('data-ef-label') ??
        target.getAttribute('aria-label') ??
        target.textContent,
    );
  }

  return label ? { tag, label } : { tag };
}
