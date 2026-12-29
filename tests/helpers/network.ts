import { afterEach } from 'vitest';

export interface NetworkCall {
  method: string;
  url: URL;
  body: unknown;
}

// plain data becomes a 200 json answer, anything else can be returned as a Response
type Answer = (call: NetworkCall) => unknown;

const refuse: Answer = ({ method, url }) => {
  throw new Error(`Unexpected network call: ${method} ${url}`);
};

let answer = refuse;
let calls: NetworkCall[] = [];

// supabase-js keeps the fetch it finds on import, so fetch is replaced once, before anything else loads.
// queries are still built by the real client and nothing leaves the machine.
globalThis.fetch = async (input, init) => {
  const call: NetworkCall = {
    method: init?.method ?? 'GET',
    url: new URL(input instanceof Request ? input.url : input, 'http://localhost:3000'),
    body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
  };
  calls.push(call);
  const reply = await answer(call);
  return reply instanceof Response ? reply : Response.json(reply ?? null);
};

export const mockNetwork = (next: Answer): NetworkCall[] => {
  answer = next;
  calls = [];
  return calls;
};

export const databaseDown = () => Response.json({ message: 'connection refused at 10.1.2.3' }, { status: 503 });

afterEach(() => {
  answer = refuse;
});
