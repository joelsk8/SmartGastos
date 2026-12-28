import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { platform } from '@platform';
import { App } from './app/App';
import { AppProvider, loadAppData } from './app/AppContext';
import { errorMessage } from './domain/errors';
import './styles.css';

async function bootstrap() {
  const root = createRoot(document.getElementById('root')!);
  try {
    const repos = await platform.openRepositories();
    const initialData = await loadAppData(repos);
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
        <p>{platform.storageHelp}</p>
        <button type="button" className="button button-primary" onClick={() => window.location.reload()}>
          Reintentar
        </button>
      </div>,
    );
  }
}

void bootstrap();
