import { useEffect, useState } from 'react';

export type Route = { page: 'list' } | { page: 'sheet'; id: string };

export function parseHash(hash: string): Route {
  const m = /^#\/c\/([\w-]+)$/.exec(hash);
  return m ? { page: 'sheet', id: m[1]! } : { page: 'list' };
}

export const sheetHref = (id: string) => `#/c/${id}`;

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
