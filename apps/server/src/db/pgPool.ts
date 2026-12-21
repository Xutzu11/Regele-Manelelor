import { Pool } from 'pg';

const sharedPools = new Map<string, Pool>();

/**
 * Returns a single shared PostgreSQL Pool per connection string so DailyStore
 * and AdminStore share connections cleanly against Neon / remote Postgres.
 */
export function getSharedPgPool(connectionString: string): Pool {
  const existing = sharedPools.get(connectionString);
  if (existing) return existing;

  const isLocal =
    connectionString.includes('localhost') || connectionString.includes('127.0.0.1');
  const pool = new Pool({
    connectionString,
    max: 6,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 10_000,
    ssl: isLocal ? undefined : { rejectUnauthorized: true },
  });
  pool.on('error', (err) => {
    console.error('[pgPool] Unexpected idle client error:', err.message);
  });
  sharedPools.set(connectionString, pool);
  return pool;
}

export async function closeSharedPgPools(): Promise<void> {
  const pools = Array.from(sharedPools.values());
  sharedPools.clear();
  await Promise.allSettled(pools.map((p) => p.end()));
}
