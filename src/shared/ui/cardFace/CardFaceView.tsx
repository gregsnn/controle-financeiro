import type { CSSProperties } from 'react';
import { cardFace } from '../../lib/bankColors';
import { formatBRL } from '../../lib/format/currency';
import { Icon } from '../icons/Icon';
import type { FaceModel } from './faceModel';
import { t } from './i18n';
import './cardFace.css';

/** Variáveis CSS da face: a cor do banco e, se houver, a faixa com a cor original. */
export function faceStyle(color: string | undefined, name: string): CSSProperties {
  const face = cardFace(color, name);
  return {
    '--face': face.face,
    ...(face.accent ? { '--face-accent': face.accent } : {}),
  } as CSSProperties;
}

export const hasAccent = (color: string | undefined, name: string) =>
  cardFace(color, name).accent !== null;

interface CardFaceContentProps {
  name: string;
  headingId?: string;
  model: FaceModel;
  /** Nível do título do cartão na página. */
  level?: 3 | 4;
  /** Seta de "abre" (TELAS-12): a face leva aos detalhes. */
  opens?: 'down' | 'right';
}

/**
 * Conteúdo da face do cartão (nome, selo de prazo, fatura e rodapé). O contêiner (summary
 * em Cartões, botão em Hoje) põe a classe `cface` e o estilo de `faceStyle`.
 */
export function CardFaceContent({
  name,
  headingId,
  model,
  level = 3,
  opens,
}: CardFaceContentProps) {
  const Heading = level === 3 ? 'h3' : 'h4';
  return (
    <>
      <span className="cface-top">
        <Heading id={headingId}>{name}</Heading>
        <span className="cface-badges">
          <span className={`cface-status ${model.tone}`}>{model.status}</span>
          {opens ? <Icon name="chev" className={`cface-chev ${opens}`} /> : null}
        </span>
      </span>
      <span className="cface-mid">
        <span className="cface-label">{model.label}</span>
        <span className="cface-value num">{formatBRL(model.value)}</span>
      </span>
      <span className="cface-foot">
        {model.launchedShare !== null ? (
          <span
            className="cface-meter"
            role="img"
            aria-label={t('face.launchedMeter', {
              launched: formatBRL(model.bill.launched),
              informed: formatBRL(model.value),
            })}
          >
            <i style={{ width: `${Math.max(2, model.launchedShare * 100)}%` }}></i>
          </span>
        ) : null}
        <span className="cface-dates num">
          {[
            model.launchedShare !== null
              ? t('face.launchedHere', { amount: formatBRL(model.bill.launched) })
              : model.note,
            model.dates,
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </span>
    </>
  );
}
