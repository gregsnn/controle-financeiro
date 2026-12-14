import { t } from '../i18n';

export function LoadingScreen() {
  return (
    <div className="app-fallback" role="status">
      <span className="app-spinner" aria-hidden="true"></span>
      <p>{t('app.loading')}</p>
    </div>
  );
}
