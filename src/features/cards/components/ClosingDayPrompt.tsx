import { useId, useState, type FormEvent } from 'react';
import { Icon } from '../../../shared/ui/icons/Icon';
import { t } from '../i18n';

interface ClosingDayPromptProps {
  cardName: string;
  onSave: (day: number) => void;
}

/** Pede o dia de fechamento sempre que ele falta (sem estimar pelo vencimento). */
export function ClosingDayPrompt({ cardName, onSave }: ClosingDayPromptProps) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [error, setError] = useState(false);
  const errorId = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const day = Number(value);
    if (!Number.isInteger(day) || day < 1 || day > 31) {
      setError(true);
      return;
    }
    onSave(day);
  };

  return (
    <div className="closing-prompt">
      <div className="notice warn">
        <Icon name="warn" />
        <span>
          <b>{t('closing.missingTitle')}</b> {t('closing.missingText')}
        </span>
      </div>
      {open ? (
        <form className="closing-form" onSubmit={submit} noValidate>
          <label className="field">
            <span>{t('closing.field', { name: cardName })}</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={31}
              value={value}
              autoFocus
              aria-invalid={error || undefined}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setError(false);
                setValue(event.target.value);
              }}
            />
          </label>
          {error ? (
            <p className="capture-review-error" id={errorId}>
              {t('closing.invalid')}
            </p>
          ) : null}
          <button type="submit" className="btn btn-primary btn-block">
            {t('closing.save')}
          </button>
        </form>
      ) : (
        <button
          type="button"
          className="btn btn-primary btn-block closing-cta"
          onClick={() => setOpen(true)}
        >
          {t('closing.action')}
        </button>
      )}
    </div>
  );
}
