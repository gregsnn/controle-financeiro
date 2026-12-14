import { OverlayScrollbarsComponent } from 'overlayscrollbars-react';
import 'overlayscrollbars/overlayscrollbars.css';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { StoreProvider } from '../shared/state/StoreProvider';
import { ErrorBoundary } from './components/ErrorBoundary';
import { I18nProvider } from '../shared/lib/i18n';
import '../styles.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element not found');
}

ReactDOM.createRoot(rootElement).render(
  <React.StrictMode>
    <ErrorBoundary>
      <I18nProvider initialLocale="pt-BR">
        <OverlayScrollbarsComponent
          className="app-scroll-shell"
          options={{
            overflow: { x: 'hidden', y: 'scroll' },
            scrollbars: {
              theme: 'os-theme-ios',
              visibility: 'auto',
              autoHide: 'scroll',
              autoHideDelay: 650,
            },
          }}
        >
          <StoreProvider>
            <App />
          </StoreProvider>
        </OverlayScrollbarsComponent>
      </I18nProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
