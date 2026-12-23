import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { AppProvider, loadAppData } from './app/AppContext';
import { openRepositories } from './data';
import { errorMessage } from './domain/errors';
import './styles.css';

async function bootstrap() {
  const root = createRoot(document.getElementById('root')!);
  try {
    const repos = await openRepositories();
    const initialData = await loadAppData(repos);
    // Pide al navegador que no borre los datos locales bajo presión de espacio.
    void navigator.storage?.persist?.().catch(() => false);
    root.render(
      <StrictMode>
        <AppProvider repos={repos} initialData={initialData}>
          <App />
        </AppProvider>
      </StrictMode>,
    );
  } catch (error) {
    root.render(
      <div className="fatal" role="alert">
        <h1>No se pudo abrir SmartGastos</h1>
        <p>{errorMessage(error)}</p>
        <p>Verifica que el navegador permita el almacenamiento local (IndexedDB) y que no estés en modo privado.</p>
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </div>,
    );
  }
}

void bootstrap();
