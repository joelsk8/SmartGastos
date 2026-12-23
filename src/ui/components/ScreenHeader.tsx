import type { ReactNode } from 'react';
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

export function Card({ title, action, children, className = '' }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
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
