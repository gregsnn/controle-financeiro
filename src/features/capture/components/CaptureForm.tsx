import type { FormEvent, ReactNode, RefObject } from 'react';
import { Icon } from '../../../shared/ui/icons/Icon';
import type { CaptureDraft } from '../engine/types';
import { t } from '../i18n';
import type { ParsedRow } from './captureView';

const RECEIPT_ACCEPT = 'image/*,.txt,text/plain,.xml,application/xml,text/xml,.pdf,application/pdf';

interface CaptureFormProps {
  inputId: string;
  inputRef: RefObject<HTMLInputElement>;
  fileRef: RefObject<HTMLInputElement>;
  text: string;
  error: string | null;
  info: string | null;
  reading: boolean;
  draft: CaptureDraft | null;
  rows: ParsedRow[];
  canSave: boolean;
  repeatText?: string | null;
  /** Impacto ao vivo do gasto digitado (antes de salvar). */
  live?: ReactNode;
  onTextChange: (text: string) => void;
  onRepeat: (text: string) => void;
  onReview: (draft: CaptureDraft) => void;
  onFile: (file: File) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}

/** Formulário do sheet: frase, foto do cupom, campos entendidos e Salvar/Conferir. */
export function CaptureForm({
  inputId,
  inputRef,
  fileRef,
  text,
  error,
  info,
  reading,
  draft,
  rows,
  canSave,
  repeatText,
  live,
  onTextChange,
  onRepeat,
  onReview,
  onFile,
  onSubmit,
}: CaptureFormProps) {
  return (
    <form className="capture-sheet" onSubmit={onSubmit} noValidate>
      <div className="capture-input">
        <label className="sr-only" htmlFor={inputId}>
          {t('sheet.inputLabel')}
        </label>
        <input
          id={inputId}
          ref={inputRef}
          value={text}
          onChange={(event) => onTextChange(event.target.value)}
          placeholder={t('sheet.placeholder')}
          autoComplete="off"
          enterKeyHint="done"
          aria-describedby={error ? `${inputId}-error` : undefined}
          aria-invalid={error ? true : undefined}
        />
        <button
          type="button"
          className="iconbtn capture-cam"
          aria-label={t('sheet.photo')}
          onClick={() => fileRef.current?.click()}
        >
          <Icon name="cam" />
        </button>
        <input
          ref={fileRef}
          className="sr-only"
          type="file"
          tabIndex={-1}
          aria-hidden="true"
          accept={RECEIPT_ACCEPT}
          onChange={(event) => {
            const [file] = Array.from(event.target.files || []);
            if (file) onFile(file);
          }}
        />
      </div>

      {error ? (
        <p className="capture-msg warn" id={`${inputId}-error`} role="alert">
          <Icon name="warn" />
          {error}
        </p>
      ) : null}
      {reading ? (
        <p className="capture-msg" role="status">
          {t('sheet.reading')}
        </p>
      ) : null}
      {info ? (
        <p className="capture-msg" role="status">
          <Icon name="undo" />
          {info}
        </p>
      ) : null}

      {draft && rows.length > 0 ? (
        <>
          <p className="capture-hint">{t('sheet.hint')}</p>
          <div className="parsed" role="group" aria-label={t('sheet.parsedLabel')}>
            {rows.map((row) => (
              <button
                key={row.key}
                type="button"
                className={row.doubt ? 'doubt' : undefined}
                onClick={() => onReview(draft)}
              >
                <span className="k">{row.label}</span>
                <span className="v">
                  {row.value}
                  {row.reason ? <small>{row.reason}</small> : null}
                </span>
                {row.doubt ? (
                  <span className="flag">
                    <Icon name="warn" />
                    {t('field.check')}
                  </span>
                ) : (
                  <span className="chev" aria-hidden="true">
                    <Icon name="chev" />
                  </span>
                )}
              </button>
            ))}
          </div>
          {live}
        </>
      ) : (
        <p className="capture-hint">{t('sheet.empty')}</p>
      )}

      {!text.trim() && repeatText ? (
        <button
          type="button"
          className="btn btn-text capture-repeat"
          onClick={() => onRepeat(repeatText)}
        >
          <Icon name="undo" />
          {t('sheet.repeat', { text: repeatText })}
        </button>
      ) : null}

      <div className="capture-acts">
        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={!text.trim() || reading}
        >
          {draft && !canSave && draft.fields.amount ? t('sheet.review') : t('sheet.save')}
        </button>
      </div>
    </form>
  );
}
