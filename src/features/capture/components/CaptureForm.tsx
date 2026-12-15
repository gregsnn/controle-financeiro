import type { FormEvent, ReactNode, RefObject } from 'react';
import type { CardBillItem } from '../../../shared/domain/types';
import { formatBRL } from '../../../shared/lib/format/currency';
import { normalizeCardName } from '../../../shared/lib/i18n';
import { faceStyle } from '../../../shared/ui/cardFace/CardFaceView';
import { CategoryGlyph, categoryKey } from '../../../shared/ui/category/CategoryTile';
import { useMediaQuery } from '../../../shared/ui/hooks/useMediaQuery';
import { Icon } from '../../../shared/ui/icons/Icon';
import { formatMonthName } from '../../../shared/lib/format/intl';
import type { CaptureDraft, CaptureIntent, CapturePaymentTarget } from '../engine/types';
import { t } from '../i18n';
import type { ExistingChoice, ParsedRow, RecentExpense } from './captureView';

/** Receita ou fixa que já existe e que a frase descreve (DADOS-02). */
export interface ExistingNotice {
  target: CapturePaymentTarget;
  choice: ExistingChoice;
  /** Valor digitado, quando diferente do valor do item no mês. */
  typedAmount: number | null;
  monthKey: string;
  /** O que a frase ia criar: receita, fixa ou um gasto com o nome de uma fixa (USO-27). */
  of?: CaptureIntent;
}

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
  /** Gastos recentes para repetir com um toque (DADOS-09). */
  recent?: readonly RecentExpense[];
  /** Cartão citado e não cadastrado (DADOS-10): oferece cadastrar. */
  unknownCard?: string | null;
  onAddCard?: (name: string) => void;
  /** Impacto ao vivo do gasto digitado (antes de salvar). */
  live?: ReactNode;
  onTextChange: (text: string) => void;
  onRepeat: (text: string) => void;
  /** Abre a conferência; `field` é o campo do chip tocado (recebe o foco). */
  onReview: (draft: CaptureDraft, field?: string) => void;
  onFile: (file: File) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  existing?: ExistingNotice | null;
  onExistingChoice?: (choice: ExistingChoice) => void;
  /** "preencher campo a campo": o formulário completo, com o que já foi entendido (TELAS-09). */
  onManual?: () => void;
}

function existingKey(target: CapturePaymentTarget) {
  return target.type === 'revenue' ? 'Revenue' : 'FixedExpense';
}

function ExistingBox({
  existing,
  onChoice,
}: {
  existing: ExistingNotice;
  onChoice: (choice: ExistingChoice) => void;
}) {
  const { target, choice, typedAmount, monthKey } = existing;
  const kind = existingKey(target);
  const variable = existing.of === 'variableExpense';
  const name = target.label;
  const usual = formatBRL(Number(target.amount || 0));
  const month = formatMonthName(monthKey);
  if (choice === 'create') {
    return (
      <div className="capture-existing" role="status">
        <p>
          {variable
            ? t('existing.creatingVariable', { name })
            : t(`existing.creating${kind}`, { name })}
        </p>
        <div className="capture-existing-acts">
          <button type="button" className="btn btn-ghost" onClick={() => onChoice('mark')}>
            {t(`existing.back${kind}`, { name })}
          </button>
        </div>
      </div>
    );
  }
  const status = variable
    ? target.done
      ? t('existing.variableFixedDone', { name, amount: usual })
      : target.cardName
        ? t('existing.variableFixedCard', { name, amount: usual, card: target.cardName })
        : t('existing.variableFixed', { name, amount: usual })
    : target.type === 'revenue'
      ? t(target.done ? 'existing.revenueDone' : 'existing.revenue', { name, amount: usual })
      : t(target.done ? 'existing.fixedExpenseDone' : 'existing.fixedExpense', {
          name,
          amount: usual,
        });
  return (
    <div className="capture-existing" role="status">
      <p>
        <Icon name="warn" />
        {status}
      </p>
      <div className="capture-existing-acts">
        {typedAmount !== null ? (
          <button
            type="button"
            className="btn btn-ghost"
            aria-pressed={choice === 'month'}
            onClick={() => onChoice(choice === 'month' ? 'mark' : 'month')}
          >
            {choice === 'month'
              ? t('existing.useUsual', { amount: usual })
              : t('existing.useMonth', { amount: formatBRL(typedAmount), month })}
          </button>
        ) : null}
        <button type="button" className="btn btn-text" onClick={() => onChoice('create')}>
          {variable ? t('existing.createVariable') : t(`existing.create${kind}`)}
        </button>
      </div>
    </div>
  );
}

function existingSubmitLabel(existing: ExistingNotice) {
  const kind = existingKey(existing.target);
  if (existing.choice === 'month' && existing.typedAmount !== null) {
    return t(`existing.month${kind}`, {
      amount: formatBRL(existing.typedAmount),
      month: formatMonthName(existing.monthKey),
    });
  }
  return t(`existing.mark${kind}`, { name: existing.target.label });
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
  recent = [],
  unknownCard = null,
  onAddCard,
  live,
  onTextChange,
  onRepeat,
  onReview,
  onFile,
  onSubmit,
  existing = null,
  onExistingChoice = () => {},
  onManual,
}: CaptureFormProps) {
  // USO-28: com mouse é "clique"; no toque, "toque".
  const finePointer = useMediaQuery('(pointer: fine)');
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
          <p className="capture-hint">{t(finePointer ? 'sheet.hintDesk' : 'sheet.hint')}</p>
          <div className="parsed" role="group" aria-label={t('sheet.parsedLabel')}>
            {rows.map((row) => {
              const card = row.cardId ? cards.find((entry) => entry.id === row.cardId) : undefined;
              const alert = row.doubt && !row.soft;
              const kind = row.category
                ? `cat k-${categoryKey(row.category)}`
                : card
                  ? 'bank'
                  : row.key === 'payment'
                    ? `pk-payment${row.method && !alert ? ` pay-${row.method}` : ''}`
                    : `pk-${row.key}`;
              return (
                <button
                  key={row.key}
                  type="button"
                  className={`pchip ${kind}${alert ? ' doubt' : ''}`}
                  style={card ? faceStyle(card.color, card.name) : undefined}
                  aria-label={`${row.label}: ${row.value}${row.reason ? `. ${row.reason}` : ''}`}
                  onClick={() => onReview(draft, row.key)}
                >
                  {row.category ? (
                    <span className="pchip-ico" aria-hidden="true">
                      <CategoryGlyph category={row.category} size={13} />
                    </span>
                  ) : null}
                  {alert ? <Icon name="warn" /> : null}
                  <span>
                    {card && row.key !== 'target' ? normalizeCardName(card.name) : row.value}
                  </span>
                  {alert ? <span className="pchip-check">{t('field.checkShort')}</span> : null}
                </button>
              );
            })}
          </div>
          {rows
            .filter((row) => ((row.doubt && !row.soft) || row.info) && row.reason)
            .map((row) => (
              <p key={row.key} className={row.info ? 'capture-note info' : 'capture-note'}>
                {row.label}: {row.reason}
              </p>
            ))}
          {unknownCard && onAddCard ? (
            <button
              type="button"
              className="btn btn-ghost capture-addcard"
              onClick={() => onAddCard(unknownCard)}
            >
              <Icon name="plus" />
              {t('sheet.addCard', { name: unknownCard })}
            </button>
          ) : null}
          {existing ? <ExistingBox existing={existing} onChoice={onExistingChoice} /> : null}
          {live}
        </>
      ) : (
        <p className="capture-hint">{t('sheet.empty')}</p>
      )}

      {!text.trim() && recent.length > 0 ? (
        <div className="capture-repeat" role="group" aria-label={t('sheet.repeat')}>
          <span className="capture-repeat-label">
            <Icon name="undo" />
            {t('sheet.repeat')}
          </span>
          {recent.map((item) => (
            <button
              key={item.key}
              type="button"
              className="btn btn-text capture-repeat-item"
              aria-label={t('sheet.repeatItem', { text: item.label })}
              onClick={() => onRepeat(item.text)}
            >
              {item.label}
            </button>
          ))}
        </div>
      ) : null}

      <div className="capture-acts">
        <button
          type="submit"
          className="btn btn-primary btn-block"
          disabled={!text.trim() || reading}
        >
          {existing && existing.choice !== 'create' && canSave
            ? existingSubmitLabel(existing)
            : draft && !canSave && draft.fields.amount
              ? t('sheet.review')
              : draft &&
                  canSave &&
                  Number(draft.fields.amount) > 0 &&
                  draft.intent === 'variableExpense'
                ? t('sheet.saveAmount', { amount: formatBRL(Number(draft.fields.amount)) })
                : t('sheet.save')}
        </button>
        {onManual ? (
          <button type="button" className="btn btn-text capture-manual" onClick={onManual}>
            {t('sheet.manual')}
          </button>
        ) : null}
      </div>
    </form>
  );
}
