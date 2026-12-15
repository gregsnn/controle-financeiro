import type { FormEvent, ReactNode, RefObject } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { faceStyle } from '../../../shared/ui/cardFace/CardFaceView';
import { CategoryGlyph, categoryKey } from '../../../shared/ui/category/CategoryTile';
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
  /** Cartões, para pintar o chip do cartão na cor do banco. */
  cards?: readonly CardBillItem[];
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
  cards = [],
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
            {rows.map((row) => {
              const card = row.cardId ? cards.find((entry) => entry.id === row.cardId) : undefined;
              const alert = row.doubt && !row.soft;
              const kind = row.category
                ? `cat k-${categoryKey(row.category)}`
                : card
                  ? 'bank'
                  : row.key === 'payment'
                    ? `pk-payment pay-${row.value
                        .normalize('NFD')
                        .replace(/[\u0300-\u036f]/g, '')
                        .toLowerCase()}`
                    : `pk-${row.key}`;
              return (
                <button
                  key={row.key}
                  type="button"
                  className={`pchip ${kind}${alert ? ' doubt' : ''}`}
                  style={card ? faceStyle(card.color, card.name) : undefined}
                  aria-label={`${row.label}: ${row.value}${row.reason ? `. ${row.reason}` : ''}`}
                  onClick={() => onReview(draft)}
                >
                  {row.category ? (
                    <span className="pchip-ico" aria-hidden="true">
                      <CategoryGlyph category={row.category} size={13} />
                    </span>
                  ) : null}
                  {alert ? <Icon name="warn" /> : null}
                  <span>{card ? normalizeCardName(card.name) : row.value}</span>
                  {alert ? <span className="pchip-check">{t('field.checkShort')}</span> : null}
                </button>
              );
            })}
          </div>
          {rows
            .filter((row) => row.doubt && !row.soft && row.reason)
            .map((row) => (
              <p key={row.key} className="capture-note">
                {row.label}: {row.reason}
              </p>
            ))}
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
          {draft && !canSave && draft.fields.amount
            ? t('sheet.review')
            : draft &&
                canSave &&
                Number(draft.fields.amount) > 0 &&
                draft.intent === 'variableExpense'
              ? t('sheet.saveAmount', { amount: formatBRL(Number(draft.fields.amount)) })
              : t('sheet.save')}
        </button>
      </div>
    </form>
  );
}
