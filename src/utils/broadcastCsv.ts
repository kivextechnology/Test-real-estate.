export interface CsvBroadcastRecipient {
  name: string;
  phone: string;
}

export interface ParsedCsvResult {
  recipients: CsvBroadcastRecipient[];
  skippedInvalid: number;
  duplicates: number;
  totalRows: number;
  detectedColumns: string;
  hasHeader: boolean;
}

export const SAMPLE_BROADCAST_CSV = [
  'name,phone',
  'Rajeshbhai Patel,+91 98250 31450',
  'Priya Shah,9879044556',
  'Kunal Mehta,+91 98980 12345',
].join('\n');

const PHONE_HEADER_RE =
  /^(phone|mobile|whatsapp|wa|tel|telephone|cell)(\s*(no|num|number|#))?$|^number$|^contact\s*(no|num|number)$/i;
const NAME_HEADER_RE =
  /^(full[\s_-]*)?name$|^client([\s_-]*name)?$|^contact([\s_-]*name)?$|^customer([\s_-]*name)?$|^lead([\s_-]*name)?$|^person([\s_-]*name)?$/i;
const PHONE_CHARS_RE = /^[\d\s+().-]+$/;

function formatCsvPhone(raw: string): string {
  const cleaned = raw.replace(/@.+$/, '').trim();
  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function extractValidPhoneDigits(raw: string | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || !PHONE_CHARS_RE.test(trimmed)) return null;
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) return null;
  return digits;
}

/**
 * RFC-4180 compliant CSV tokenizer supporting BOM, CRLF/LF,
 * quoted fields with commas, and escaped double quotes ("").
 */
function parseCsvRows(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') i += 1;
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

export function parseBroadcastCsv(raw: string): ParsedCsvResult {
  const rows = parseCsvRows(raw);
  if (rows.length === 0) {
    return {
      recipients: [],
      skippedInvalid: 0,
      duplicates: 0,
      totalRows: 0,
      detectedColumns: 'none',
      hasHeader: false,
    };
  }

  const firstRow = rows[0];
  let nameIdx = -1;
  let phoneIdx = -1;

  firstRow.forEach((cell, idx) => {
    const norm = cell.trim();
    if (phoneIdx === -1 && PHONE_HEADER_RE.test(norm)) {
      phoneIdx = idx;
    } else if (nameIdx === -1 && NAME_HEADER_RE.test(norm)) {
      nameIdx = idx;
    }
  });

  const hasHeader = phoneIdx !== -1 || nameIdx !== -1;
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const seen = new Set<string>();
  const recipients: CsvBroadcastRecipient[] = [];
  let skippedInvalid = 0;
  let duplicates = 0;

  for (const cols of dataRows) {
    let digits: string | null = null;
    let resolvedPhoneIdx = -1;

    if (phoneIdx !== -1) {
      digits = extractValidPhoneDigits(cols[phoneIdx]);
      if (digits) resolvedPhoneIdx = phoneIdx;
    } else {
      for (let i = 0; i < cols.length; i += 1) {
        const candidate = extractValidPhoneDigits(cols[i]);
        if (candidate) {
          digits = candidate;
          resolvedPhoneIdx = i;
          break;
        }
      }
    }

    if (!digits) {
      skippedInvalid += 1;
      continue;
    }

    const dedupeKey = digits.slice(-10);
    if (seen.has(dedupeKey)) {
      duplicates += 1;
      continue;
    }
    seen.add(dedupeKey);

    let name = '';
    if (nameIdx !== -1 && cols[nameIdx]) {
      name = cols[nameIdx];
    } else {
      const candidateName = cols.find(
        (c, idx) => idx !== resolvedPhoneIdx && c.length > 0 && !/^\d+$/.test(c)
      );
      if (candidateName) name = candidateName;
    }

    const formatted = formatCsvPhone(digits);
    recipients.push({
      name: name || formatted,
      phone: formatted,
    });
  }

  let detectedColumns = 'auto-detected';
  if (hasHeader) {
    const parts: string[] = [];
    if (nameIdx !== -1) parts.push(firstRow[nameIdx]);
    if (phoneIdx !== -1) parts.push(firstRow[phoneIdx]);
    detectedColumns = parts.join(', ');
  } else if (firstRow.length === 1) {
    detectedColumns = 'phone only';
  }

  return {
    recipients,
    skippedInvalid,
    duplicates,
    totalRows: dataRows.length,
    detectedColumns,
    hasHeader,
  };
}
