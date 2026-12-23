import { useApp } from '../../app/AppContext';
import { Sheet } from './Sheet';

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

export function ConfirmDialog() {
  const { confirmRequest: req } = useApp();
  if (!req) return null;
  return (
    <Sheet
      title={req.title}
      size="small"
      onClose={() => req.resolve(false)}
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={() => req.resolve(false)}>
            Cancelar
          </button>
          <button
            type="button"
            className={`button ${req.danger ? 'button-danger' : 'button-primary'}`}
            onClick={() => req.resolve(true)}
          >
            {req.confirmLabel ?? 'Aceptar'}
          </button>
        </>
      }
    >
      <p className="confirm-message">{req.message}</p>
    </Sheet>
  );
}

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon" aria-hidden="true">
        {icon}
      </span>
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}
