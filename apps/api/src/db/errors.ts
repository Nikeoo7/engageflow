/** True when PostgreSQL rejected a write because of a unique constraint (Prisma code P2002). */
export function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 'P2002';
}
