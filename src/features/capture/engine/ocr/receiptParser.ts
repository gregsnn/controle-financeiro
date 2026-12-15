import { daysInMonth } from '../../../../shared/lib/dates';
import { parseCaptureInput } from '../parser';
import type { CaptureContext, CaptureDraft } from '../types';
import type { ParsedReceipt, ReceiptCaptureSource, ReceiptOcrResult } from './types';

const TOTAL_PATTERNS = [/total\s+a\s+pagar/i, /valor\s+total/i, /\btotal\b/i];
const DANFE_TOTAL_PATTERNS = [/valor\s+total\s+da\s+nota/i, /total\s+da\s+nota/i];

function normalizeReceiptAmount(value: string) {
  if (value.includes(',')) return value.replace(/\./g, '').replace(',', '.');
  return value;
}

function parseReceiptAmounts(raw: string): number[] {
  const matches = Array.from(raw.matchAll(/(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[,.]\d{2})/gi));

  return matches
    .map((match) => Number(normalizeReceiptAmount(match[1])))
    .filter((value) => Number.isFinite(value) && value > 0);
}

function parseReceiptAmount(raw: string): number | null {
  return parseReceiptAmounts(raw)[0] || null;
}

function parseLastReceiptAmount(raw: string): number | null {
  const amounts = parseReceiptAmounts(raw);
  return amounts.length ? amounts[amounts.length - 1] : null;
}

function parseFirstReceiptAmountAfter(text: string, pattern: RegExp, windowSize = 90) {
  const match = pattern.exec(text);
  if (!match || match.index === undefined) return null;

  const snippet = text.slice(
    match.index + match[0].length,
    match.index + match[0].length + windowSize
  );
  return parseReceiptAmount(snippet);
}

function parseReceiptDateAfter(text: string, pattern: RegExp, windowSize = 90) {
  const match = pattern.exec(text);
  if (!match || match.index === undefined) return null;

  const snippet = text.slice(
    match.index + match[0].length,
    match.index + match[0].length + windowSize
  );
  return snippet.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/);
}

function dayFromReceiptDate(date: string | null) {
  if (!isoDateFromReceiptDate(date)) return null;
  const match = date?.match(/^(\d{2})\//);
  return match ? Number(match[1]) : null;
}

/** `dd/mm/aaaa` → `aaaa-mm-dd`, ou `null` se a data não existe (31/02 de um cupom mal lido). */
function isoDateFromReceiptDate(date: string | null) {
  if (!date) return null;
  const match = date.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;

  const [, day, month, year] = match;
  const monthNumber = Number(month);
  if (monthNumber < 1 || monthNumber > 12) return null;
  if (Number(day) < 1 || Number(day) > daysInMonth(`${year}-${month}`)) return null;
  return `${year}-${month}-${day}`;
}

const squeeze = (value: string) => value.replace(/\s+/g, ' ').trim();

function extractReceiptTotal(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const pattern of TOTAL_PATTERNS) {
    const line = lines.find((item) => pattern.test(item));
    const amount = line ? parseReceiptAmount(line) : null;
    if (amount) return amount;
  }

  const amounts = lines
    .map(parseReceiptAmount)
    .filter((amount): amount is number => amount !== null);
  return amounts.length ? Math.max(...amounts) : null;
}

function isDanfe(text: string) {
  return /\bdanfe\b|\bnf-e\b|chave\s+de\s+acesso|documento\s+auxiliar\s+da\s+nota\s+fiscal/i.test(
    text
  );
}

function isNfeXml(source: ReceiptCaptureSource) {
  const fileName = source.fileName.toLowerCase();
  if (!fileName.endsWith('.xml') && !/xml/i.test(source.mimeType)) return false;
  return /<\?xml|<nfeProc\b|<NFe\b|<infNFe\b|<CFe\b|<det\b|<ICMSTot\b/i.test(source.text);
}

function decodeXmlValue(value: string) {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extractXmlTag(text: string, tagName: string, fromIndex = 0) {
  const match = text
    .slice(fromIndex)
    .match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return match ? decodeXmlValue(match[1]) : null;
}

function extractXmlSection(text: string, tagName: string) {
  const match = text.match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i'));
  return match ? match[1] : null;
}

function extractNfeXmlMerchant(text: string) {
  const emit = extractXmlSection(text, 'emit');
  return (emit ? extractXmlTag(emit, 'xNome') : null) || extractReceiptMerchant(text);
}

function extractNfeXmlTotal(text: string) {
  const icmsTotal = extractXmlSection(text, 'ICMSTot');
  const value = (icmsTotal ? extractXmlTag(icmsTotal, 'vNF') : null) || extractXmlTag(text, 'vNF');
  return value ? parseReceiptAmount(value) : null;
}

function extractNfeXmlDate(text: string) {
  const value = extractXmlTag(text, 'dhEmi') || extractXmlTag(text, 'dEmi');
  if (!value) return null;

  const date =
    value.match(/\b(\d{4})-(\d{2})-(\d{2})/) || value.match(/\b(\d{2})\/(\d{2})\/(\d{4})\b/);
  if (!date) return null;

  if (date[1].length === 4) {
    const [, year, month, day] = date;
    return `${day}/${month}/${year}`;
  }

  const [, day, month, year] = date;
  return `${day}/${month}/${year}`;
}

function extractNfeXmlAccessKey(text: string) {
  const explicit = extractXmlTag(text, 'chNFe');
  if (explicit) return explicit.replace(/[^\d]/g, '').match(/\d{44}/)?.[0] || null;

  const fromId = text.match(/\bId=["']NFe(\d{44})["']/i);
  return fromId?.[1] || null;
}

function extractNfeXmlProductDescription(text: string) {
  const det = extractXmlSection(text, 'det');
  return (det ? extractXmlTag(det, 'xProd') : null) || extractXmlTag(text, 'xProd');
}

function extractDanfeAccessKey(text: string) {
  const lines = text.split(/\r?\n/);
  const keyHeaderIndex = lines.findIndex((line) => /chave\s+de\s+acesso/i.test(line));
  const candidates = keyHeaderIndex >= 0 ? lines.slice(keyHeaderIndex, keyHeaderIndex + 4) : lines;

  for (const line of candidates) {
    const digits = line.replace(/[^\d]/g, '');
    const match = digits.match(/\d{44}/);
    if (match) return match[0];
  }

  return null;
}

function extractDanfeTotal(text: string) {
  const compactText = text.replace(/\s+/g, ' ');
  for (const pattern of DANFE_TOTAL_PATTERNS) {
    const amount = parseFirstReceiptAmountAfter(compactText, new RegExp(pattern.source, 'i'));
    if (amount) return amount;
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const pattern of DANFE_TOTAL_PATTERNS) {
    const lineIndex = lines.findIndex((item) => pattern.test(item));
    const line = lineIndex >= 0 ? lines[lineIndex] : null;
    const amount = line ? parseLastReceiptAmount(line) : null;
    if (amount) return amount;

    if (lineIndex >= 0) {
      const nearby = lines.slice(lineIndex + 1, lineIndex + 4).map(parseLastReceiptAmount);
      const nextAmount = nearby.find((item): item is number => item !== null);
      if (nextAmount) return nextAmount;
    }
  }

  return extractReceiptTotal(text);
}

function extractDanfeMerchant(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const ignored = /recebemos|danfe|documento auxiliar|nota fiscal|chave de acesso|consulta/i;
  const receivedFrom = lines
    .join(' ')
    .match(/recebemos\s+de\s+(.+?)(?:\s+os\s+produtos|\s+constantes|\s+indicada|$)/i);
  if (receivedFrom?.[1]) return receivedFrom[1].trim();

  const merchant = lines.find((line) => {
    if (ignored.test(line)) return false;
    if (parseReceiptAmount(line)) return false;
    return /\bltda\b|\bs\/a\b|\bcomercial\b|\bmercado\b|\bshop\b/i.test(line);
  });

  return merchant || extractReceiptMerchant(text);
}

function extractDanfeIssueDate(text: string) {
  const compactText = text.replace(/\s+/g, ' ');
  const targetedIssueDate = parseReceiptDateAfter(compactText, /data\s+da\s+emiss[aã]o/i);
  if (targetedIssueDate) {
    const [, day, month, year] = targetedIssueDate;
    return `${day}/${month}/${year.length === 2 ? `20${year}` : year}`;
  }

  const issueLine = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /data\s+da\s+emiss/i.test(line));
  const fromIssueLine = issueLine?.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/);
  const match = fromIssueLine || text.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/);
  if (!match) return null;

  const [, day, month, year] = match;
  return `${day}/${month}/${year.length === 2 ? `20${year}` : year}`;
}

function cleanDanfeProductLine(line: string) {
  const withoutCode = line
    .replace(/^[A-Z]{2,}\d+\s+/i, '')
    .replace(/^\d+\s+/, '')
    .trim();
  const ncmIndex = withoutCode.search(/\s\d{8}\s+\d{2,3}\s+\d{4}\s/i);
  const product = (ncmIndex >= 0 ? withoutCode.slice(0, ncmIndex) : withoutCode)
    .replace(/\s+\d{1,3},\d{2}(?:\s+\d{1,3},\d{2})?.*$/, '')
    .trim();

  return product.replace(/\s{2,}/g, ' ') || null;
}

function extractDanfeProductDescription(text: string) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const headerIndex = lines.findIndex((line) =>
    /dados\s+do\s+produto|descricao\s+dos\s+produto/i.test(line)
  );
  const candidates = (headerIndex >= 0 ? lines.slice(headerIndex + 1) : lines).filter((line) => {
    if (!/[a-zA-Z]/.test(line)) return false;
    if (/codigo|descri[cç][aã]o|ncm\/sh|valor\s+total|valor\s+unit|icms|ipi/i.test(line)) {
      return false;
    }
    if (/danfe|nf-e|chave|protocolo|transportador|destinatario|calculo/i.test(line)) return false;
    return /[a-zA-Z]{4,}/.test(line) && line.length >= 10;
  });

  for (const candidate of candidates) {
    const product = cleanDanfeProductLine(candidate);
    if (product && product.length >= 4) return product;
  }

  return null;
}

function extractReceiptMerchant(text: string) {
  const line = text
    .split(/\r?\n/)
    .map((item) => item.trim())
    .find((item) => item && !parseReceiptAmount(item) && !/cnpj|cpf|cupom|extrato/i.test(item));

  return line || null;
}

function extractReceiptDate(text: string) {
  const match = text.match(/\b(\d{2})[/-](\d{2})[/-](\d{2,4})\b/);
  if (!match) return null;

  const [, day, month, year] = match;
  return `${day}/${month}/${year.length === 2 ? `20${year}` : year}`;
}

const plain = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Códigos `tPag` da NF-e/NFC-e → forma de pagamento do app. */
const NFE_PAYMENT_CODES: Record<string, string> = {
  '01': 'dinheiro',
  '03': 'cartao',
  '04': 'debito',
  '10': 'vale',
  '11': 'vale',
  '15': 'boleto',
  '17': 'pix',
};

const TEXT_PAYMENTS: Array<[RegExp, string]> = [
  [/cartao\s*(?:de\s*)?credito|\bcredito\b/, 'cartao'],
  [/cartao\s*(?:de\s*)?debito|\bdebito\b/, 'debito'],
  [/\bpix\b/, 'pix'],
  [/\bdinheiro\b|\bespecie\b/, 'dinheiro'],
  [/vale\s*(?:-\s*)?(?:refeicao|alimentacao)|\bvr\b|\bva\b/, 'vale'],
];

function paymentInText(text: string): string | null {
  return TEXT_PAYMENTS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/**
 * Forma de pagamento do cupom (DADOS-07): "FORMA PAGAMENTO: CARTAO DE CREDITO" é cartão,
 * não Pix. Procura primeiro nas linhas de pagamento; no XML, no código `tPag`.
 */
export function extractReceiptPayment(source: ReceiptCaptureSource): string | null {
  if (isNfeXml(source)) {
    const code = extractXmlTag(source.text, 'tPag');
    return code ? (NFE_PAYMENT_CODES[code.trim().padStart(2, '0')] ?? null) : null;
  }
  const lines = plain(source.text).split(/\r?\n/);
  const isPaymentLine = (line: string) =>
    /pagamento|forma\s*(?:de\s*)?p|pago\s+com|meio\s+de|\bpgto\b/.test(line);
  for (let index = 0; index < lines.length; index += 1) {
    if (!isPaymentLine(lines[index])) continue;
    // A forma vem na mesma linha ou na de baixo ("FORMA DE PAGAMENTO" / "CREDITO 46,40").
    const found = paymentInText(lines[index]) ?? paymentInText(lines[index + 1] ?? '');
    if (found) return found;
  }
  // "FORMA DE PAGAMENTO" numa linha e "CARTAO DE CREDITO 46,40" na seguinte.
  const strong = lines.find((line) =>
    /cartao\s*(?:de\s*)?(?:credito|debito)|\bpix\b|\bdinheiro\b/.test(line)
  );
  return strong ? paymentInText(strong) : null;
}

/**
 * Pagamento do cupom no rascunho: no crédito, o único cartão cadastrado ou "escolha o cartão";
 * sem forma reconhecida, nada de presumir Pix: a conferência pede a forma (DADOS-07).
 */
function withReceiptPayment(
  fields: CaptureDraft['fields'],
  payment: string | null,
  context: CaptureContext
): CaptureDraft['fields'] {
  const next = { ...fields };
  delete next.unknownCard;
  if (!payment) {
    delete next.paymentMethod;
    delete next.card;
    next.askPayment = true;
    return next;
  }
  next.paymentMethod = payment;
  if (payment !== 'cartao') {
    delete next.card;
    return next;
  }
  const known = context.cards.some((card) => card.id === next.card);
  if (!known) delete next.card;
  if (!next.card && context.cards.length === 1) next.card = context.cards[0].id;
  return next;
}

function draftFromReceipt(source: ReceiptCaptureSource, context: CaptureContext): CaptureDraft[] {
  const danfe = isDanfe(source.text);
  const nfeXml = isNfeXml(source);
  const merchant = nfeXml
    ? extractNfeXmlMerchant(source.text)
    : danfe
      ? extractDanfeMerchant(source.text)
      : extractReceiptMerchant(source.text);
  const total = nfeXml
    ? extractNfeXmlTotal(source.text)
    : danfe
      ? extractDanfeTotal(source.text)
      : extractReceiptTotal(source.text);
  const productDescription = nfeXml
    ? extractNfeXmlProductDescription(source.text)
    : danfe
      ? extractDanfeProductDescription(source.text)
      : null;
  if (!total) return [];

  // Nota com vários produtos: o 1º produto com o total da nota enganava ("Arroz,
  // R$ 1.234,56"); quem vendeu descreve melhor. Com um produto só, ele é a descrição.
  const manyProducts = nfeXml && (source.text.match(/<det[\s>]/g)?.length ?? 0) > 1;
  const description = squeeze(
    (manyProducts ? merchant || productDescription : productDescription || merchant) ||
      source.fileName
  );
  const input = `${description} ${total.toFixed(2).replace('.', ',')}`;
  const draft = parseCaptureInput(input, context).draft;
  const receiptDate = nfeXml
    ? extractNfeXmlDate(source.text)
    : danfe
      ? extractDanfeIssueDate(source.text)
      : extractReceiptDate(source.text);
  const day = dayFromReceiptDate(receiptDate);
  const isoDate = isoDateFromReceiptDate(receiptDate);
  const invalidDate = Boolean(receiptDate) && !isoDate;
  const accessKey = nfeXml
    ? extractNfeXmlAccessKey(source.text)
    : danfe
      ? extractDanfeAccessKey(source.text)
      : null;
  const notes = [
    nfeXml ? 'Origem: XML NF-e/NFC-e.' : danfe ? 'Origem: NF-e/DANFE.' : '',
    merchant ? `Emitente: ${squeeze(merchant)}.` : '',
    productDescription ? `Produto: ${squeeze(productDescription)}.` : '',
    accessKey ? `Chave NF-e: ${accessKey}.` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const fields = withReceiptPayment(draft.fields, extractReceiptPayment(source), context);
  const missingFields = [
    ...draft.missingFields.filter((field) => field !== 'card'),
    ...(fields.paymentMethod === 'cartao' && !fields.card ? ['card'] : []),
    ...(fields.askPayment ? ['paymentMethod'] : []),
  ];

  return [
    {
      ...draft,
      missingFields,
      fields: {
        ...fields,
        description,
        amount: total,
        ...(day ? { day } : {}),
        ...(isoDate ? { date: isoDate } : {}),
        ...(invalidDate ? { dateInvalid: true } : {}),
        notes,
      },
      confidence: 'medium',
      warnings: [
        ...draft.warnings,
        nfeXml
          ? 'Captura de XML NF-e/NFC-e exige revisão antes de salvar.'
          : danfe
            ? 'Captura de NF-e/DANFE exige revisão antes de salvar.'
            : 'Captura por OCR exige revisão antes de salvar.',
        source.confidence !== null ? `Confianca OCR: ${Math.round(source.confidence)}%.` : '',
      ].filter(Boolean),
    },
  ];
}

export function parseReceiptCaptureSource(
  source: ReceiptCaptureSource,
  context: CaptureContext
): ParsedReceipt {
  const danfe = isDanfe(source.text);
  const nfeXml = isNfeXml(source);
  const total = nfeXml
    ? extractNfeXmlTotal(source.text)
    : danfe
      ? extractDanfeTotal(source.text)
      : extractReceiptTotal(source.text);
  const merchant = nfeXml
    ? extractNfeXmlMerchant(source.text)
    : danfe
      ? extractDanfeMerchant(source.text)
      : extractReceiptMerchant(source.text);
  const date = nfeXml
    ? extractNfeXmlDate(source.text)
    : danfe
      ? extractDanfeIssueDate(source.text)
      : extractReceiptDate(source.text);
  const accessKey = nfeXml
    ? extractNfeXmlAccessKey(source.text)
    : danfe
      ? extractDanfeAccessKey(source.text)
      : null;
  const productDescription = nfeXml
    ? extractNfeXmlProductDescription(source.text)
    : danfe
      ? extractDanfeProductDescription(source.text)
      : null;
  const drafts = draftFromReceipt(source, context);

  return {
    merchant,
    total,
    date,
    documentType: nfeXml
      ? 'nfeXml'
      : danfe
        ? 'danfe'
        : source.mimeType === 'application/pdf'
          ? 'pdf'
          : 'receipt',
    accessKey,
    productDescription,
    drafts,
    warnings: drafts.length ? [] : ['Não foi possível encontrar o total do documento.'],
  };
}

export async function extractTextFromReceiptImage(file: File): Promise<ReceiptOcrResult> {
  const { default: Tesseract } = await import('tesseract.js');
  const result = await Tesseract.recognize(file, 'por+eng');

  return {
    text: result.data.text,
    confidence: typeof result.data.confidence === 'number' ? result.data.confidence : null,
  };
}

export async function extractTextFromReceiptPdf(file: File): Promise<ReceiptOcrResult> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.mjs',
    import.meta.url
  ).toString();

  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
    const page = await pdf.getPage(pageNumber);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .filter(Boolean)
      .join(' ');
    pages.push(text);
  }

  return {
    text: pages.join('\n'),
    confidence: null,
  };
}

export async function readReceiptFile(file: File): Promise<ReceiptCaptureSource> {
  const fileName = file.name.toLowerCase();
  if (
    file.type.startsWith('text/') ||
    /xml/i.test(file.type) ||
    fileName.endsWith('.txt') ||
    fileName.endsWith('.xml')
  ) {
    return {
      fileName: file.name,
      mimeType: file.type || (fileName.endsWith('.xml') ? 'application/xml' : 'text/plain'),
      text: await file.text(),
      confidence: null,
    };
  }

  if (file.type === 'application/pdf' || fileName.endsWith('.pdf')) {
    const pdf = await extractTextFromReceiptPdf(file);
    if (!pdf.text.trim()) {
      throw new Error(
        'PDF sem texto extraível. Envie o XML da NF-e ou uma imagem nítida do DANFE.'
      );
    }

    return {
      fileName: file.name,
      mimeType: 'application/pdf',
      text: pdf.text,
      confidence: null,
    };
  }

  const ocr = await extractTextFromReceiptImage(file);
  return {
    fileName: file.name,
    mimeType: file.type,
    text: ocr.text,
    confidence: ocr.confidence,
  };
}
