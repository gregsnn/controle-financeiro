import { t } from '../i18n';

/** Textos da barra "Anotar gasto" (a barra mora no shell do app). */
export function captureBarLabels(variant: 'dock' | 'desk') {
  return {
    label: t('bar.label'),
    example: variant === 'desk' ? t('bar.exampleDesk') : t('bar.example'),
    photoLabel: t('bar.photo'),
    shortcut: variant === 'desk' ? t('bar.shortcut') : undefined,
  };
}
