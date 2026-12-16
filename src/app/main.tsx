import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { AuthGate } from '../features/auth';
import { StoreProvider } from '../shared/state/StoreProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import { API_MODE } from './backend';
import '../styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      {API_MODE ? (
        <AuthGate>
          {(store) => (
            <StoreProvider store={store}>
              <App />
            </StoreProvider>
          )}
        </AuthGate>
      ) : (
        <StoreProvider>
          <App />
        </StoreProvider>
      )}
    </ErrorBoundary>
  </React.StrictMode>
);
