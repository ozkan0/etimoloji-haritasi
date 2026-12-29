import type { NetworkCall } from './network';

export type Row = Record<string, unknown>;

const PRIMARY_KEYS: Record<string, string> = { word_cache: 'word', rate_limits: 'key' };

// these shape the answer, every other parameter is a filter
const OPTIONS = new Set(['select', 'order', 'offset', 'limit', 'columns', 'on_conflict']);

// postgrest turns * into %, a backslash makes the next character literal
const likePattern = (pattern: string) => {
  const source = pattern
    .replaceAll('*', '%')
    .replace(/\\(.)|[%_]|[.+?^${}()|[\]]/gu, (match, literal) => {
      if (match === '%') return '.*';
      if (match === '_') return '.';
      return `\\${literal ?? match}`;
    });
  return new RegExp(`^${source}$`, 'is');
};

const split = (text: string): [string, string] => [text.slice(0, text.indexOf('.')), text.slice(text.indexOf('.') + 1)];

const matches = (row: Row, column: string, filter: string): boolean => {
  if (column === 'or') return filter.slice(1, -1).split(',').some((part) => matches(row, ...split(part)));

  const [operator, value] = split(filter);
  const cell = row[column] ?? null;
  if (operator === 'is') return String(cell) === value;
  // like in sql, no comparison with null is ever true
  if (cell === null) return false;

  switch (operator) {
    case 'not': return !matches(row, column, value);
    case 'eq': return String(cell) === value;
    case 'lt': return Number(cell) < Number(value);
    case 'lte': return Number(cell) <= Number(value);
    case 'gt': return Number(cell) > Number(value);
    case 'gte': return Number(cell) >= Number(value);
    case 'ilike': return likePattern(value).test(String(cell));
    case 'imatch': return new RegExp(value, 'iu').test(String(cell));
    default: throw new Error(`Unknown filter: ${column}=${filter}`);
  }
};

// just enough of postgrest for the queries this app sends
export const createDatabase = (tables: Record<string, Row[]>) => ({
  tables,
  answer: ({ method, url, body }: NetworkCall): unknown => {
    const table = url.pathname.replace('/rest/v1/', '');

    // the real one shuffles the rows first
    if (table === 'rpc/get_shuffled_words') {
      const { page_offset, n } = body as { page_offset: number; n: number };
      return tables.words_db.slice(page_offset, page_offset + n);
    }

    const rows = (tables[table] ??= []);
    const found = rows.filter((row) => [...url.searchParams].every(([column, filter]) => OPTIONS.has(column) || matches(row, column, filter)));

    if (method === 'GET' || method === 'HEAD') {
      const offset = Number(url.searchParams.get('offset') ?? 0);
      const limit = Math.min(1000, Number(url.searchParams.get('limit') ?? 1000));
      const page = found.slice(offset, offset + limit);
      const headers = { 'Content-Range': `${offset}-${offset + page.length - 1}/${found.length}` };
      return method === 'HEAD' ? new Response(null, { headers }) : Response.json(page, { headers });
    }
    if (method === 'PATCH') {
      found.forEach((row) => Object.assign(row, body));
    }
    if (method === 'POST') {
      const key = PRIMARY_KEYS[table] ?? 'id';
      for (const row of [body].flat() as Row[]) {
        const existing = rows.find((other) => other[key] !== undefined && other[key] === row[key]);
        if (existing) Object.assign(existing, row);
        else rows.push({ ...row });
      }
    }
    return new Response(null, { status: 204 });
  },
});
