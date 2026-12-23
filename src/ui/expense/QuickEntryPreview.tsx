import type { QuickEntryField, QuickEntryOption, QuickEntryResult } from '../../domain/quickEntry';

const FIELD_LABEL: Record<QuickEntryField, string> = {
  amount: 'Valor',
  date: 'Fecha',
  category: 'Categoría',
  account: 'Cuenta',
  paymentMethod: 'Método',
};

interface QuickEntryPreviewProps {
  result: QuickEntryResult;
  /** Ambigüedades ya resueltas por el usuario (por campo). */
  resolved: ReadonlySet<QuickEntryField>;
  onChoose(field: QuickEntryField, option: QuickEntryOption): void;
}

/**
 * Muestra lo que se entendió del texto antes de aplicarlo: valores seguros,
 * valores aproximados (para revisar) y preguntas cuando hay varias opciones.
 */
export function QuickEntryPreview({ result, resolved, onChoose }: QuickEntryPreviewProps) {
  const pending = result.ambiguities.filter((a) => !resolved.has(a.field));
  if (!result.matches.length && !pending.length) return null;
  return (
    <div className="quick-preview" aria-live="polite">
      {result.matches.length > 0 && (
        <ul className="quick-matches" aria-label="Interpretación">
          {result.matches.map((m) => (
            <li
              key={`${m.field}-${m.label}`}
              className={`quick-match${m.certain ? '' : ' uncertain'}`}
              title={m.certain ? FIELD_LABEL[m.field] : `${FIELD_LABEL[m.field]}: revisa este valor`}
            >
              <span className="quick-match-field">{FIELD_LABEL[m.field]}</span> {m.label}
              {!m.certain && <span aria-label="aproximado"> ?</span>}
            </li>
          ))}
        </ul>
      )}
      {pending.map((a) => (
        <div key={a.field} className="quick-ambiguity" role="group" aria-label={`¿Qué ${FIELD_LABEL[a.field].toLowerCase()}?`}>
          <span className="quick-ambiguity-question">
            ¿{FIELD_LABEL[a.field]} para “{a.text}”?
          </span>
          <div className="chips chips-wrap">
            {a.options.map((o) => (
              <button key={o.label} type="button" className="chip chip-small" onClick={() => onChoose(a.field, o)}>
                {o.label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
