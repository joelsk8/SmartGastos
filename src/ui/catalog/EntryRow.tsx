import { EntityIcon, type EntityIconKey } from '../components/EntityIcon';
import { Icon } from '../components/Icon';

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
        <span className="entry-icon" style={color ? { background: `${color}22`, ['--icon-color' as string]: color } : undefined} aria-hidden="true">
          <EntityIcon icon={icon} fallback={fallback} className="entity-icon" />
        </span>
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
