import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const config = process.env.SQL_HOST
      ? {
          host: process.env.SQL_HOST,
          user: process.env.SQL_USER || process.env.SQL_ADMIN_USER || 'postgres',
          password: process.env.SQL_PASSWORD || process.env.SQL_ADMIN_PASSWORD || 'postgres',
          database: process.env.SQL_DB_NAME || 'cloud_sql_development_database',
        }
      : process.env.DATABASE_URL
      ? {
          connectionString: process.env.DATABASE_URL,
        }
      : {
          host: process.env.PGHOST || process.env.POSTGRES_HOST || 'localhost',
          port: parseInt(process.env.PGPORT || process.env.POSTGRES_PORT || '5432', 10),
          user: process.env.PGUSER || process.env.POSTGRES_USER || 'postgres',
          password: process.env.PGPASSWORD || process.env.POSTGRES_PASSWORD || 'postgres',
          database: process.env.PGDATABASE || process.env.POSTGRES_DB || 'aerospace_inspection',
        };

    global._postgresPool = new Pool({
      ...config,
      max: 5,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 10000,
      keepAlive: true,
      keepAliveInitialDelayMillis: 3000,
      allowExitOnIdle: true,
    });

    global._postgresPool.on('error', (err) => {
      const msg = err?.message || String(err);
      if (
        msg.includes('Connection terminated') ||
        msg.includes('terminating connection') ||
        msg.includes('ECONNRESET') ||
        msg.includes('socket closed')
      ) {
        console.warn('[PostgreSQL] Idle connection closed by server (will auto-reconnect on next query):', msg);
      } else {
        console.error('Unexpected error on idle SQL pool client:', err);
      }
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });

export function isConnectionError(error: any): boolean {
  if (!error) return false;
  const msg = `${error.message || ''} ${error.cause?.message || ''} ${error.code || ''}`.toLowerCase();
  return (
    msg.includes('connection terminated') ||
    msg.includes('terminating connection') ||
    msg.includes('econnreset') ||
    msg.includes('epipe') ||
    msg.includes('connection error') ||
    msg.includes('not queryable') ||
    msg.includes('client has encountered a connection error') ||
    msg.includes('closed') ||
    msg.includes('57p01') ||
    msg.includes('57p02') ||
    msg.includes('57p03')
  );
}

export async function withDbRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      attempt++;
      if (attempt <= maxRetries && isConnectionError(err)) {
        console.warn(`[DB] Transient connection error (attempt ${attempt}/${maxRetries}), retrying...`, err?.message || err);
        await new Promise((resolve) => setTimeout(resolve, 250 * attempt));
        continue;
      }
      throw err;
    }
  }
}

