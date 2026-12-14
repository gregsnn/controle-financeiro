import { Fragment } from 'react';

/**
 * Renderiza um texto do dicionário que marca destaques com `<b>…</b>`.
 * Não usa innerHTML: só esse marcador vira elemento.
 */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/<b>(.*?)<\/b>/g);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? <b key={index}>{part}</b> : <Fragment key={index}>{part}</Fragment>
      )}
    </>
  );
}
