import { useSyncExternalStore } from 'react';

type Query = Record<string, string>;

const listeners = new Set<() => void>();

const replace = async (url: string | { query?: Query }) => {
  await new Promise((resolve) => setTimeout(resolve));
  update({ query: typeof url === 'string' ? {} : url.query ?? {} });
  return true;
};

let router = { isReady: false, query: {} as Query, replace };

const update = (changes: Partial<typeof router>) => {
  router = { ...router, ...changes };
  listeners.forEach((notify) => notify());
};

const subscribe = (notify: () => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};

// behaves like next/router on a static page: the query arrives after the first render,
// changes are asynchronous and every change creates a new router object
export const useRouter = () => useSyncExternalStore(subscribe, () => router);

export const visit = (query: Query) => {
  router = { isReady: false, query: {}, replace };
  setTimeout(() => update({ isReady: true, query }));
};

export const currentQuery = () => router.query;
