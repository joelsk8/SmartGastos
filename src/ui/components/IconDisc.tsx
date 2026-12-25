import { readableTextOn } from './color';
import { EntityIcon, type EntityIconKey } from './EntityIcon';

interface IconDiscProps {
  icon: string | undefined;
  /** Color de la categoría o cuenta; sin él usa los colores del bloque que lo contiene. */
  color?: string;
  fallback?: EntityIconKey;
  small?: boolean;
  className?: string;
}

/** Disco de color con el ícono de una categoría, cuenta o método. Decorativo. */
export function IconDisc({ icon, color, fallback, small = false, className = '' }: IconDiscProps) {
  return (
    <span
      className={`disc${small ? ' disc-small' : ''} ${className}`}
      style={color ? { background: color, color: readableTextOn(color) } : undefined}
      aria-hidden="true"
    >
      <EntityIcon icon={icon} size={small ? 18 : 21} fallback={fallback} />
    </span>
  );
}
