import { Component, type ErrorInfo, type ReactNode } from 'react';
import { useApp } from '../../app/AppContext';
import { Icon, type IconName } from './Icon';
import { Sheet } from './Sheet';

export function Toasts() {
  const { toasts, dismissToast } = useApp();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.tone}`} role={t.tone === 'error' ? 'alert' : undefined}>
          <Icon name={t.tone === 'success' ? 'check' : 'alert'} size={20} className="toast-icon" />
          <span className="toast-message">{t.message}</span>
          {t.action && (
            <button
              type="button"
              className="toast-action"
              onClick={() => {
                dismissToast(t.id);
                void t.action?.run();
              }}
            >
              {t.action.label}
            </button>
          )}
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

export function EmptyState({ icon, title, children }: { icon: IconName; title: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-art" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="disc">
          <Icon name={icon} size={28} />
        </span>
      </span>
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}

interface BoundaryState {
  error: Error | null;
}

/** Evita la pantalla en blanco ante un error inesperado de renderizado; los datos no se tocan. */
export class ErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('SmartGastos: error de interfaz', error, info.componentStack);
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="fatal" role="alert">
        <h1>Algo salió mal</h1>
        <p>Ocurrió un error inesperado en la pantalla. Tus datos están a salvo en este dispositivo.</p>
        <p className="fatal-detail">{this.state.error.message}</p>
        <button
          type="button"
          className="button button-primary"
          onClick={() => {
            window.location.hash = '/';
            window.location.reload();
          }}
        >
          <Icon name="restore" size={18} /> Volver al inicio
        </button>
      </div>
    );
  }
}
