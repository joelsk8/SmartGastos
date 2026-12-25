import type { CSSProperties } from 'react';

/** Cifra protagonista: crece hasta llenar su contenedor sin cortarse nunca (ver .big-number). */
export function BigNumber({ value, testId }: { value: string; testId?: string }) {
  return (
    <strong className="big-number" style={{ '--chars': Math.max(value.length, 4) } as CSSProperties}>
      <span data-testid={testId}>{value}</span>
    </strong>
  );
}
