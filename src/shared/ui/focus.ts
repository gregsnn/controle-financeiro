/**
 * TELAS-17: depois de uma ação que tira ou recria o controle com foco (excluir, marcar como
 * pago e a linha mudar de grupo), o foco não pode cair no <body>, senão o próximo Tab
 * recomeça do "Pular para o conteúdo".
 */
const isLost = () => {
  const active = document.activeElement;
  return !active || active === document.body || !document.contains(active);
};

const rowMain = (row: Element | null | undefined) =>
  row?.querySelector<HTMLElement>('.row-main') ?? null;

/**
 * Guarda agora os vizinhos da linha de `origin` (a próxima e a anterior) e, depois que a
 * tela atualizar, se o foco se perdeu, foca: `findAgain()` (o mesmo item, recriado), senão a
 * próxima linha, senão a anterior, senão o conteúdo principal.
 */
export function keepFocusNear(origin: Element | null, findAgain?: () => HTMLElement | null) {
  const row = origin?.closest('[data-row-id]') ?? origin?.closest('.row') ?? null;
  const scope = row?.closest('main') ?? document;
  const rows = Array.from(scope.querySelectorAll('[data-row-id], .row')).filter(
    (element) => !element.parentElement?.closest('[data-row-id], .row')
  );
  const index = row ? rows.indexOf(row) : -1;
  const neighbours = index >= 0 ? [rowMain(rows[index + 1]), rowMain(rows[index - 1])] : [];
  window.setTimeout(() => {
    if (!isLost()) return;
    const target =
      findAgain?.() ??
      neighbours.find((element) => element && document.contains(element)) ??
      document.getElementById('conteudo');
    target?.focus();
  }, 0);
}

/** Linha da lista com este `data-row-id` (para `keepFocusNear`). */
export const rowById = (rowId: string) =>
  document.querySelector(`[data-row-id="${CSS.escape(rowId)}"]`);
