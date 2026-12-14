export type Locale = 'pt-BR';

export type Dictionary = Readonly<Record<string, string>>;

export type TranslateParams = Readonly<Record<string, string | number>>;

export type Translate<D extends Dictionary> = (
  key: keyof D & string,
  params?: TranslateParams
) => string;

const PLACEHOLDER = /\{(\w+)\}/g;

/** Substitui `{nome}` pelos valores de `params`; placeholders sem valor ficam intactos. */
export function interpolate(template: string, params?: TranslateParams): string {
  if (!params) return template;
  return template.replace(PLACEHOLDER, (match, name: string) =>
    name in params ? String(params[name]) : match
  );
}

/**
 * Cria uma função `t` tipada a partir dos dicionários por locale.
 * Só existe pt-BR hoje; o formato permite acrescentar outro locale sem tocar nos chamadores.
 */
export function createT<D extends Dictionary>(
  dictionaries: Record<Locale, D>,
  locale: Locale = 'pt-BR'
): Translate<D> {
  const dict = dictionaries[locale];
  return (key, params) => interpolate(dict[key] ?? key, params);
}
