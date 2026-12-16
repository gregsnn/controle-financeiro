/**
 * Região de status única para leitores de tela (TELAS-31). Fica direto no `<body>`, fora do
 * `#root`, para continuar sendo lida quando um diálogo deixa o app inerte (TELAS-26).
 */
let region: HTMLElement | null = null;
let timer: number | undefined;

function ensureRegion(): HTMLElement {
  if (region && document.body.contains(region)) return region;
  region = document.createElement('div');
  region.className = 'sr-only';
  // Só aria-live (sem role=status), para não se confundir com o status de cada tela.
  region.setAttribute('aria-live', 'polite');
  region.setAttribute('aria-atomic', 'true');
  region.setAttribute('data-announcer', '');
  document.body.appendChild(region);
  return region;
}

/** Anuncia uma mensagem curta ("Luz: Pago."). A mesma mensagem duas vezes é lida de novo. */
export function announce(text: string) {
  const target = ensureRegion();
  target.textContent = '';
  window.clearTimeout(timer);
  // Esvaziar e escrever no próximo ciclo faz o leitor de tela repetir um texto igual.
  timer = window.setTimeout(() => {
    target.textContent = text;
  }, 50);
}

/** Último texto anunciado (testes). */
export function lastAnnouncement(): string {
  return region?.textContent ?? '';
}
