import { useEffect, useState } from 'react';

export const ROUTES = {
  home: '/',
  expenses: '/gastos',
  analysis: '/analisis',
  more: '/mas',
  incomes: '/mas/ingresos',
  cards: '/mas/tarjetas',
  transfers: '/mas/transferencias',
  receivables: '/mas/por-cobrar',
  budgets: '/mas/presupuestos',
  recurring: '/mas/recurrentes',
  vocabulary: '/mas/vocabulario',
  categories: '/mas/categorias',
  accounts: '/mas/cuentas',
  paymentMethods: '/mas/metodos',
  backup: '/mas/respaldo',
  /** Acceso directo del manifest: abre el formulario de nuevo gasto. */
  newExpense: '/nuevo',
} as const;

export interface Route {
  path: string;
  params: URLSearchParams;
  /** Texto completo tras `#` (ruta + consulta). */
  raw: string;
}

function readRoute(): Route {
  const raw = window.location.hash.replace(/^#/, '') || ROUTES.home;
  const [path = ROUTES.home, query = ''] = raw.split('?');
  return { path: path || ROUTES.home, params: new URLSearchParams(query), raw };
}

/** Ruta actual basada en el hash (compatible con cualquier hosting estático). */
export function useHashRoute(): Route {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const onChange = () => setRoute(readRoute());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

export function buildPath(path: string, params: Record<string, string | null | undefined> = {}): string {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value) query.set(key, value);
  const text = query.toString();
  return text ? `${path}?${text}` : path;
}

export function navigate(path: string) {
  window.location.hash = path;
}

/** Cambia la ruta sin agregar una entrada al historial. */
export function replacePath(path: string) {
  window.history.replaceState(null, '', `#${path}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
