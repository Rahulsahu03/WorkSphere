import { describe, expect, it } from 'vitest';
import type { QueryResult } from 'pg';
import { normalizeQueryResult } from '../src/db/client';

describe('Postgres Query Result Normalization', () => {
  it('handles a standard single QueryResult object', () => {
    const single = {
      rows: [{ id: 'org-acme' }],
      rowCount: 1,
    } as unknown as QueryResult;

    expect(normalizeQueryResult<{ id: string }>(single)).toEqual({
      rows: [{ id: 'org-acme' }],
      rowCount: 1,
    });
  });

  it('handles an array of QueryResult objects returned by multi-statement DDL migrations', () => {
    const multi = [
      { rows: [], rowCount: null },
      { rows: [], rowCount: null },
    ] as unknown as QueryResult[];

    expect(normalizeQueryResult(multi)).toEqual({
      rows: [],
      rowCount: 0,
    });
  });

  it('handles an empty array safely without throwing undefined.length', () => {
    const empty = [] as unknown as QueryResult[];

    expect(normalizeQueryResult(empty)).toEqual({
      rows: [],
      rowCount: 0,
    });
  });
});
