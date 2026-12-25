import type { CSSProperties, ReactNode } from 'react';
import { Icon } from './Icon';

export function ScreenHeader({ title, back, action }: { title: string; back?: string; action?: ReactNode }) {
  return (
    <header className="screen-header">
      {back && (
        <a href={`#${back}`} className="icon-button" aria-label="Volver">
          <Icon name="chevronLeft" />
        </a>
      )}
      <h1>{title}</h1>
      {action && <div className="screen-header-action">{action}</div>}
    </header>
  );
}

interface CardProps {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Posición en móvil dentro de `.columns` (en escritorio manda la columna). */
  order?: number;
}

export function Card({ title, action, children, className = '', order }: CardProps) {
  return (
    <section className={`card ${className}`} style={order === undefined ? undefined : ({ '--o': order } as CSSProperties)}>
      {(title || action) && (
        <div className="card-header">
          {title && <h2>{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
