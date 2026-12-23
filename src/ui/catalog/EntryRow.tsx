import { Icon } from '../components/Icon';

interface EntryRowProps {
  icon: string;
  name: string;
  detail?: string;
  color?: string;
  archived: boolean;
  onClick(): void;
}

export function EntryRow({ icon, name, detail, color, archived, onClick }: EntryRowProps) {
  return (
    <li>
      <button type="button" className={`entry-row${archived ? ' archived' : ''}`} onClick={onClick}>
        <span className="entry-icon" style={color ? { background: `${color}22` } : undefined} aria-hidden="true">
          {icon}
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
