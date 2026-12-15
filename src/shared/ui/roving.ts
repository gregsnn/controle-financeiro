/**
 * Foco móvel (roving tabindex) para abas e grupos de opções (TELAS-28): ← → (e ↑ ↓) andam
 * em círculo, Home vai à primeira e End à última. Devolve o novo índice, ou `null` se a
 * tecla não é de navegação.
 */
export function nextRovingIndex(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  const last = count - 1;
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return index >= last ? 0 : index + 1;
    case 'ArrowLeft':
    case 'ArrowUp':
      return index <= 0 ? last : index - 1;
    case 'Home':
      return 0;
    case 'End':
      return last;
    default:
      return null;
  }
}
