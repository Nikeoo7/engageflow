import { describe, expect, it } from 'vitest';
import { describeClick, type ClickTarget } from './click.js';

function element(
  tagName: string,
  text: string | null,
  attrs: Record<string, string> = {},
): ClickTarget {
  return { tagName, textContent: text, getAttribute: (name) => attrs[name] ?? null };
}

describe('describeClick', () => {
  it('uses the visible text of a button, tidied up', () => {
    expect(describeClick(element('BUTTON', '  Book   a \n demo '))).toEqual({
      tag: 'button',
      label: 'Book a demo',
    });
  });

  it('prefers data-ef-label, then aria-label, over the visible text', () => {
    expect(describeClick(element('A', 'Click here', { 'aria-label': 'Pricing' }))?.label).toBe(
      'Pricing',
    );
    expect(
      describeClick(element('A', 'x', { 'aria-label': 'Pricing', 'data-ef-label': 'Nav pricing' }))
        ?.label,
    ).toBe('Nav pricing');
  });

  it('cuts long text', () => {
    expect(describeClick(element('a', 'x'.repeat(500)))?.label).toHaveLength(80);
  });

  it('omits the label when there is no text', () => {
    expect(describeClick(element('button', '   '))).toEqual({ tag: 'button' });
  });

  it('describes a submit input by its caption and never reads other inputs', () => {
    expect(describeClick(element('input', null, { type: 'submit', value: 'Send' }))).toEqual({
      tag: 'input',
      label: 'Send',
    });
    expect(describeClick(element('input', null, { type: 'text', value: 'secret' }))).toBeNull();
    expect(
      describeClick(element('input', null, { type: 'password', value: 'hunter2' })),
    ).toBeNull();
  });
});
