import './categoryTile.css';

/** Desenho de cada categoria (traço 2 px, 24×24). */
const PATHS: Record<string, string> = {
  mercado: 'M3 4h2l2 11h11l2-8H6M9 19.5a1.5 1.5 0 1 0 0-.01M17 19.5a1.5 1.5 0 1 0 0-.01',
  alimentacao: 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 2-2 6 0 8v10',
  transporte: 'M5 16v-5l2-5h10l2 5v5M5 16h14M7 19v-3M17 19v-3',
  saude: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
  lazer: 'M12 3l2.6 5.6 6 .7-4.4 4.1 1.2 6L12 16.5 6.6 19.4l1.2-6L3.4 9.3l6-.7z',
  compras: 'M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2',
  casa: 'M4 11l8-7 8 7v9H4zM10 20v-5h4v5',
  streaming: 'M3 5h18v12H3zM10 9l4 2-4 2zM8 21h8',
  telefone: 'M7 3h10v18H7zM11 18h2',
  aluguel: 'M8 8.5a3.5 3.5 0 1 0 0 7a3.5 3.5 0 1 0 0-7M11.5 12H21M17 12v3M20 12v2',
  seguro: 'M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z',
  investimento: 'M4 19h16M6 15l4-4 3 3 5-6M15 8h3v3',
  receita: 'M12 19V5M6 11l6-6 6 6',
  outro: 'M6 12h.01M12 12h.01M18 12h.01',
};

/** Categoria conhecida, ou "outro" (categorias vindas de backup, como "Pet"). */
export const categoryKey = (category: string | null | undefined) => {
  const key = (category ?? '').toLowerCase();
  return key in PATHS ? key : 'outro';
};

/** Quadrado colorido com o desenho da categoria (decorativo: o nome vem ao lado). */
export function CategoryTile({ category, size = 36 }: { category: string; size?: number }) {
  const key = categoryKey(category);
  return (
    <span className={`cat-tile k-${key}`} aria-hidden="true" style={{ width: size, height: size }}>
      <CategoryGlyph category={key} size={Math.round(size / 2) + 2} />
    </span>
  );
}

/** Só o desenho da categoria, na cor do texto em volta (decorativo). */
export function CategoryGlyph({ category, size = 18 }: { category: string; size?: number }) {
  const key = categoryKey(category);
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={key === 'outro' ? 3 : 2.4}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[key]} />
    </svg>
  );
}
