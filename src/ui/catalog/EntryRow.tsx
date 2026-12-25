import type { CSSProperties } from 'react';
import type { EntityIconKey } from '../components/EntityIcon';
import { Icon } from '../components/Icon';
import { IconDisc } from '../components/IconDisc';

interface EntryRowProps {
  icon: string;
  name: string;
  detail?: string;
  color?: string;
  archived: boolean;
  /** Ícono si el valor guardado no se reconoce. */
  fallback?: EntityIconKey;
  onClick(): void;
}

export function EntryRow({ icon, name, detail, color, archived, fallback, onClick }: EntryRowProps) {
  return (
    <li>
      <button type="button" className={`entry-row${archived ? ' archived' : ''}`} onClick={onClick}>
        <IconDisc icon={icon} color={color} fallback={fallback} className="entry-icon" />
        <span className="entry-main">
          <span className="entry-name">{name}</span>
          {detail && <span className="entry-detail">{detail}</span>}
        </span>
        {archived && <span className="tag">Archivado</span>}
        <Icon name="chevronRight" size={18} className="entry-chevron" />
      </button>
    </li>
  );
}

/** Cuenta o método como tarjeta de billetera; `color` pinta toda la tarjeta. */
export function WalletCard({ icon, name, detail, color, archived, fallback, onClick }: EntryRowProps & { color: string }) {
  return (
    <li>
      <button type="button" className={`entry-row wallet-card${archived ? ' archived' : ''}`} style={{ '--tone': color } as CSSProperties} onClick={onClick}>
        <IconDisc icon={icon} fallback={fallback} className="entry-icon" />
        <span className="entry-main">
          <span className="entry-name">{name}</span>
          <span className="entry-detail">{archived ? 'Archivado' : detail}</span>
        </span>
      </button>
    </li>
  );
}
