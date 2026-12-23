import { useEffect, useState } from 'react';

export const ROUTES = {
  home: '/',
  expenses: '/gastos',
  analysis: '/analisis',
  more: '/mas',
  categories: '/mas/categorias',
  accounts: '/mas/cuentas',
  paymentMethods: '/mas/metodos',
  backup: '/mas/respaldo',
  /** Acceso directo del manifest: abre el formulario de nuevo gasto. */
  newExpense: '/nuevo',
} as const;

function readPath(): string {
  const path = window.location.hash.replace(/^#/, '');
  return path || ROUTES.home;
}

/** Ruta actual basada en el hash (compatible con cualquier hosting estático). */
export function useHashPath(): string {
  const [path, setPath] = useState(readPath);
  useEffect(() => {
    const onChange = () => setPath(readPath());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return path;
}

export function navigate(path: string) {
  window.location.hash = path;
}

/** Cambia la ruta sin agregar una entrada al historial. */
export function replacePath(path: string) {
  window.history.replaceState(null, '', `#${path}`);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}
