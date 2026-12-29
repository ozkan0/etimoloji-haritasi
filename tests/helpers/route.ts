import type { NextApiHandler, NextApiRequest, NextApiResponse } from 'next';
import { Readable } from 'stream';

interface RouteRequest {
  method?: string;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
}

// runs an api route without a server. the body is given both parsed and as a stream, routes use one or the other.
// header names are in lower case
export const callRoute = async (handler: NextApiHandler, { method = 'GET', query = {}, headers = {}, body }: RouteRequest = {}) => {
  const raw = body === undefined ? [] : [Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))];
  const request = Object.assign(Readable.from(raw), { method, query, headers, body, socket: { remoteAddress: '10.0.0.1' } });

  const result: { status: number; body: unknown; headers: Record<string, unknown> } = { status: 200, body: undefined, headers: {} };
  const response = {
    setHeader: (name: string, value: unknown) => {
      result.headers[name.toLowerCase()] = value;
      return response;
    },
    status: (code: number) => {
      result.status = code;
      return response;
    },
    json: (data: unknown) => {
      result.body = data;
    },
    end: () => {},
  };

  await handler(request as unknown as NextApiRequest, response as unknown as NextApiResponse);
  return result;
};
