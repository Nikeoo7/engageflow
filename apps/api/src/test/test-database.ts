/**
 * Returns the test database URL, refusing anything that is not clearly a test
 * database. Tests delete all rows, so pointing them at a real database by
 * mistake would be destructive.
 */
export function getTestDatabaseUrl(): string {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    throw new Error('TEST_DATABASE_URL is not set. See docs/development.md for setup.');
  }
  const databaseName = new URL(url).pathname.replace(/^\//, '');
  if (!databaseName.endsWith('_test')) {
    throw new Error(
      `Refusing to run tests against "${databaseName}": the test database name must end with "_test".`,
    );
  }
  return url;
}
