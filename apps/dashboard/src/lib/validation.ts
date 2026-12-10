/** The part of a Zod schema we need. Keeps the dashboard from depending on Zod directly. */
interface SchemaLike<T> {
  safeParse(
    input: unknown,
  ): { success: true; data: T } | { success: false; error: { issues: { path: PropertyKey[] }[] } };
}

export type FormResult<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string> };

/**
 * Validates form input with a shared contract schema, so the browser and the API
 * apply exactly the same rules. `messages` holds friendly text per field name.
 */
export function validateForm<T>(
  schema: SchemaLike<T>,
  input: unknown,
  messages: Record<string, string>,
): FormResult<T> {
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data };

  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? '');
    errors[field] ??= messages[field] ?? 'Check this field';
  }
  return { ok: false, errors };
}
