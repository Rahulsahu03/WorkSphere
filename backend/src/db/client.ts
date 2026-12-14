import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Pool, type PoolClient, type QueryResult } from 'pg';
import { newDb } from 'pg-mem';
import { env } from '../config/env';

export interface QueryResultRow {
  [column: string]: unknown;
}

export interface DbQueryable {
  query<T = QueryResultRow>(
    text: string,
    params?: unknown[],
  ): Promise<{ rows: T[]; rowCount: number }>;
}

export interface DbClient extends DbQueryable {
  withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T>;
  ping(): Promise<boolean>;
  close(): Promise<void>;
  readonly mode: 'postgres' | 'pgmem';
}

export function normalizeQueryResult<T = QueryResultRow>(
  res: QueryResult<QueryResultRow> | QueryResult<QueryResultRow>[],
): { rows: T[]; rowCount: number } {
  const result = Array.isArray(res) ? res[res.length - 1] : res;
  const rows = (result?.rows ?? []) as T[];
  return {
    rows,
    rowCount: result?.rowCount ?? rows.length,
  };
}

class PostgresDbClient implements DbClient {
  readonly mode = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
  }

  async query<T = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number }> {
    const res =
      params.length > 0
        ? await this.pool.query(text, params)
        : await this.pool.query(text);
    return normalizeQueryResult<T>(res as QueryResult<QueryResultRow> | QueryResult<QueryResultRow>[]);
  }

  async withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T> {
    const client: PoolClient = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tx: DbQueryable = {
        query: async <R = QueryResultRow>(
          text: string,
          params: unknown[] = [],
        ) => {
          const res =
            params.length > 0
              ? await client.query(text, params)
              : await client.query(text);
          return normalizeQueryResult<R>(res as QueryResult<QueryResultRow> | QueryResult<QueryResultRow>[]);
        },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export class PgMemDbClient implements DbClient {
  readonly mode = 'pgmem' as const;
  private pool: Pool;
  private mutex: Promise<void> = Promise.resolve();

  constructor() {
    const mem = newDb({ autoCreateForeignKeyIndices: true, noAstCoverageCheck: true });
    mem.public.registerFunction({
      name: 'gen_random_uuid',
      implementation: () => randomUUID(),
    });
    const adapter = mem.adapters.createPg();
    this.pool = new adapter.Pool() as unknown as Pool;
  }

  async query<T = QueryResultRow>(
    text: string,
    params: unknown[] = [],
  ): Promise<{ rows: T[]; rowCount: number }> {
    const res = await this.pool.query(text, params);
    return { rows: res.rows as T[], rowCount: res.rowCount ?? res.rows.length };
  }

  async withTransaction<T>(fn: (tx: DbQueryable) => Promise<T>): Promise<T> {
    // Serialize transactions on pg-mem to guarantee atomic isolation across concurrent calls
    let release!: () => void;
    const prev = this.mutex;
    this.mutex = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const tx: DbQueryable = {
        query: async <R = QueryResultRow>(
          text: string,
          params: unknown[] = [],
        ) => {
          const res = await client.query(text, params);
          return { rows: res.rows as R[], rowCount: res.rowCount ?? res.rows.length };
        },
      };
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
      release();
    }
  }

  async ping(): Promise<boolean> {
    try {
      await this.pool.query('SELECT 1');
      return true;
    } catch {
      return false;
    }
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}

export function createDbClient(overrideMode?: 'postgres' | 'pgmem'): DbClient {
  const mode = overrideMode ?? env.DB_MODE;
  if (mode === 'postgres' && env.DATABASE_URL) {
    return new PostgresDbClient(env.DATABASE_URL);
  }
  return new PgMemDbClient();
}

export async function runMigrations(db: DbClient): Promise<string[]> {
  const distMigrationsDir = path.resolve(__dirname, 'migrations');
  const srcMigrationsDir = path.resolve(__dirname, '../../src/db/migrations');
  const migrationsDir = fs.existsSync(distMigrationsDir)
    ? distMigrationsDir
    : srcMigrationsDir;
  const files = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql') && !f.includes('optional'))
    .sort();

  await db.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  const applied: string[] = [];
  for (const file of files) {
    const existing = await db.query<{ version: string }>(
      'SELECT version FROM schema_migrations WHERE version = $1',
      [file],
    );
    if (existing.rowCount > 0) {
      continue;
    }
    const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    await db.withTransaction(async (tx) => {
      await tx.query(sql);
      await tx.query('INSERT INTO schema_migrations (version) VALUES ($1)', [file]);
    });
    applied.push(file);
  }

  return applied;
}
