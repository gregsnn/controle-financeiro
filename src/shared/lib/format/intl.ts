/** Formatadores `Intl` memoizados por locale + opções (criar um `Intl.*Format` é caro). */
const LOCALE = 'pt-BR';

const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

export function getNumberFormat(options: Intl.NumberFormatOptions = {}): Intl.NumberFormat {
  const key = JSON.stringify(options);
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(LOCALE, options);
    numberFormats.set(key, format);
  }
  return format;
}

export function getDateFormat(options: Intl.DateTimeFormatOptions = {}): Intl.DateTimeFormat {
  const key = JSON.stringify(options);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(LOCALE, options);
    dateFormats.set(key, format);
  }
  return format;
}

/** "dezembro de 2026" → "Dezembro De 2026". */
export function capitalizeWords(value: string): string {
  return value
    .split(' ')
    .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1).toLowerCase() : ''))
    .join(' ');
}

export function formatMonthYear(date: Date): string {
  return capitalizeWords(getDateFormat({ month: 'long', year: 'numeric' }).format(date));
}

export function formatPercent(value: number, maximumFractionDigits = 1): string {
  return getNumberFormat({ maximumFractionDigits }).format(value);
}

/** "dezembro" (minúsculo, como no meio da frase). */
export function formatMonthName(monthKey: string): string {
  const [year, month] = monthKey.split('-').map(Number);
  return getDateFormat({ month: 'long' }).format(new Date(year, month - 1, 1));
}

/** "Sábado, 12 de dezembro" a partir de `YYYY-MM-DD`. */
export function formatWeekdayDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const text = getDateFormat({ weekday: 'long', day: 'numeric', month: 'long' }).format(
    new Date(year, month - 1, day)
  );
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "14 de dezembro" a partir de `YYYY-MM-DD`. */
export function formatDayMonth(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return getDateFormat({ day: 'numeric', month: 'long' }).format(new Date(year, month - 1, day));
}

/** Dia da semana curto, sem "-feira": "segunda", "sábado". */
export function formatWeekdayShort(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return getDateFormat({ weekday: 'long' })
    .format(new Date(year, month - 1, day))
    .replace(/-feira$/, '')
    .toLowerCase();
}
