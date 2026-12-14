import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StoreProvider } from '../shared/state/StoreProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import '../styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <div className="app-scroll-shell">
        <StoreProvider>
          <App />
        </StoreProvider>
      </div>
    </ErrorBoundary>
  </React.StrictMode>
);
