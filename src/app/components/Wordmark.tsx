import { t } from '../i18n';

export function Wordmark() {
  return (
    <div className="wordmark">
      <span className="mark" aria-hidden="true"></span>
      {t('app.name')}
    </div>
  );
}
