import { daysInMonth, toLocalDate } from '../../../shared/lib/dates';
import { isInstallmentRatio } from './installmentParser';
import { normalizeCaptureText, tokenizeCaptureText } from './tokenizer';

export interface ParsedCaptureDate {
  day?: number;
  date?: string;
  /** A frase traz uma data que não existe (31/11, 29 de fevereiro de 2027). */
  invalid?: boolean;
}

const pad = (value: number) => String(value).padStart(2, '0');

/**
 * Ano de uma data sem ano explícito: o que deixa o mês mais perto do mês visto
 * ("5 de janeiro" anotado em dezembro é o janeiro seguinte; "10 de outubro", o que passou).
 */
function nearestYear(month: number, monthKey: string): string {
  const [viewYear, viewMonth] = monthKey.split('-').map(Number);
  const diff = month - viewMonth;
  if (diff > 6) return String(viewYear - 1);
  if (diff < -6) return String(viewYear + 1);
  return String(viewYear);
}

/** Data `YYYY-MM-DD` conferida: dia além do fim do mês vira `{ invalid: true }`. */
function buildDate(day: number, month: number, year: string): ParsedCaptureDate {
  const monthKey = `${year}-${pad(month)}`;
  if (day > daysInMonth(monthKey)) return { invalid: true };
  return { day, date: `${monthKey}-${pad(day)}` };
}

const MONTH_BY_NAME: Record<string, string> = {
  janeiro: '01',
  jan: '01',
  fevereiro: '02',
  fev: '02',
  marco: '03',
  mar: '03',
  abril: '04',
  abr: '04',
  maio: '05',
  mai: '05',
  junho: '06',
  jun: '06',
  julho: '07',
  jul: '07',
  agosto: '08',
  ago: '08',
  setembro: '09',
  set: '09',
  outubro: '10',
  out: '10',
  novembro: '11',
  nov: '11',
  dezembro: '12',
  dez: '12',
};

function explicitYearAfter(tokens: ReturnType<typeof tokenizeCaptureText>, monthIndex: number) {
  const nextToken = tokens[monthIndex + 1]?.normalized;
  const yearToken = nextToken === 'de' ? tokens[monthIndex + 2]?.normalized : nextToken;
  const year = Number(yearToken?.replace(/[^\d]/g, ''));
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? String(year) : null;
}

function isValidMonthDay(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= 31;
}

export interface ParseCaptureDateOptions {
  /** `YYYY-MM-DD` local; base de "hoje", "ontem" e "anteontem". */
  today?: string;
  /** Há cartão na frase: "2/10" passa a ser lido como parcela, não como data. */
  hasCard?: boolean;
}

function addDays(date: string, offset: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return toLocalDate(new Date(year, month - 1, day + offset));
}

const RELATIVE_DAYS: Record<string, number> = { hoje: 0, ontem: -1, anteontem: -2 };

function toParsedDate(date: string): ParsedCaptureDate {
  return { day: Number(date.slice(8, 10)), date };
}

function parseSlashDate(
  input: string,
  monthKey: string,
  options: ParseCaptureDateOptions
): ParsedCaptureDate | null {
  const normalized = normalizeCaptureText(input);
  const match = normalized.match(/(?<![\d/])(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?![\d/])/);
  if (!match) return null;
  if (!match[3] && isInstallmentRatio(normalized, match, { hasCard: options.hasCard ?? false }))
    return null;

  const day = Number(match[1]);
  const month = Number(match[2]);
  if (!isValidMonthDay(day) || month < 1 || month > 12) return { invalid: true };
  const year = match[3]
    ? match[3].length === 2
      ? `20${match[3]}`
      : match[3]
    : nearestYear(month, monthKey);
  return buildDate(day, month, year);
}

export function parseCaptureDate(
  input: string,
  monthKey: string,
  options: ParseCaptureDateOptions = {}
): ParsedCaptureDate | null {
  const tokens = tokenizeCaptureText(input);

  const relative = tokens.find((token) => token.normalized in RELATIVE_DAYS);
  if (relative) {
    const base = options.today || toLocalDate();
    return toParsedDate(addDays(base, RELATIVE_DAYS[relative.normalized]));
  }

  const slashDate = parseSlashDate(input, monthKey, options);
  if (slashDate) return slashDate;

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const next = tokens[index + 1]?.normalized;

    if (
      (token.normalized === 'dia' ||
        token.normalized === 'vence' ||
        token.normalized === 'vencimento') &&
      next
    ) {
      const day = Number(next.replace(/[^\d]/g, ''));
      if (isValidMonthDay(day)) {
        const explicitMonthToken =
          tokens[index + 2]?.normalized === 'de'
            ? tokens[index + 3]?.normalized
            : tokens[index + 2]?.normalized;
        const explicitMonthIndex = tokens[index + 2]?.normalized === 'de' ? index + 3 : index + 2;
        const explicitMonth = explicitMonthToken
          ? MONTH_BY_NAME[explicitMonthToken.replace(/[^\w]/g, '')]
          : null;
        const explicitYear = explicitMonth ? explicitYearAfter(tokens, explicitMonthIndex) : null;
        if (!explicitMonth) {
          // "dia 31" sem mês: o dia do mês visto. Fixas usam só o dia (vence todo mês).
          const lastDay = daysInMonth(monthKey);
          return day > lastDay ? { day, invalid: true } : { day, date: `${monthKey}-${pad(day)}` };
        }
        const month = Number(explicitMonth);
        return buildDate(day, month, explicitYear || nearestYear(month, monthKey));
      }
    }

    const day = Number(token.normalized.replace(/[^\d]/g, ''));
    const monthToken = next === 'de' ? tokens[index + 2]?.normalized : next;
    const normalizedMonthToken = monthToken?.replace(/[^\w]/g, '');
    const month = normalizedMonthToken ? MONTH_BY_NAME[normalizedMonthToken] : null;
    if (month && isValidMonthDay(day)) {
      const monthIndex = next === 'de' ? index + 2 : index + 1;
      const explicitYear = explicitYearAfter(tokens, monthIndex);
      return buildDate(day, Number(month), explicitYear || nearestYear(Number(month), monthKey));
    }
  }

  return null;
}
