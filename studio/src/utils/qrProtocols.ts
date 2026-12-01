/**
 * Protocolos Universais de QR Code (PIX EMVCo Bacen, vCard 4.0, Wi-Fi, iCalendar, WhatsApp, etc.)
 * e Parser de Lotes CSV/TXT + Gerador de Cartões de Visita Vetoriais (90x50mm).
 */

export type QRProtocolType =
  | 'whatsapp'
  | 'url'
  | 'pix'
  | 'wifi'
  | 'vcard'
  | 'event'
  | 'email'
  | 'sms'
  | 'tel'
  | 'geo'
  | 'text'
  | 'social'
  | 'review'
  | 'utm';

export type SocialPlatform = 'instagram' | 'linkedin' | 'tiktok' | 'youtube' | 'x' | 'custom';

export interface UtmInput {
  url: string;
  source: string;
  medium?: string;
  campaign?: string;
  content?: string;
  term?: string;
}

export interface PixInput {
  key: string;
  name: string;
  city: string;
  amount?: string;
  txid?: string;
}

export interface WifiInput {
  ssid: string;
  password?: string;
  encryption: 'WPA' | 'WEP' | 'nopass';
  hidden?: boolean;
}

export interface VCardInput {
  firstName: string;
  lastName?: string;
  phone?: string;
  email?: string;
  org?: string;
  title?: string;
  url?: string;
  version?: '3.0' | '4.0';
}

export interface EventInput {
  title: string;
  start: string;
  end?: string;
  location?: string;
  description?: string;
  allDay?: boolean;
}

export interface BusinessCardContact {
  fullName: string;
  jobTitle: string;
  company: string;
  phone: string;
  email: string;
  website: string;
  accentColor?: string;
  cardTheme?: 'brutalist-light' | 'executive-dark' | 'industrial-yellow' | 'emerald-studio';
  qrTarget?: 'vcard' | 'whatsapp' | 'website' | 'pix';
  tagline?: string;
  pixKey?: string;
}

export function isSafeUrlScheme(url: string): boolean {
  if (!url) return false;
  // Normaliza removendo caracteres de controle ASCII e espaços internos antes do esquema
  const cleaned = String(url).replace(/[\u0000-\u0020\u007F]+/g, '');
  if (!cleaned) return false;
  const schemeMatch = cleaned.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (!schemeMatch) {
    // Sem esquema explícito (receberá https:// automaticamente)
    return true;
  }
  const scheme = schemeMatch[1].toLowerCase() + ':';
  const allowed = ['http:', 'https:', 'mailto:', 'tel:', 'sms:', 'smsto:', 'geo:', 'wifi:'];
  return allowed.includes(scheme);
}

export function buildMailto(to: string, sub?: string, body?: string): string {
  const q: string[] = [];
  if (sub) q.push('subject=' + encodeURIComponent(sub));
  if (body) q.push('body=' + encodeURIComponent(body));
  return `mailto:${to.trim()}${q.length ? '?' + q.join('&') : ''}`;
}

export function buildSms(num: string, msg?: string): string {
  const clean = num.replace(/\D/g, '');
  return `sms:+${clean}${msg ? '?body=' + encodeURIComponent(msg) : ''}`;
}

export function formatPhone(num: string): string {
  const digits = num.replace(/\D/g, '');
  if (digits.length === 13 && digits.startsWith('55')) {
    return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  }
  if (digits.length === 12 && digits.startsWith('55')) {
    return `+${digits.slice(0, 2)} (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return num;
}

export function normalizeWhatsappNumber(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  // Se digitou DDD + 8 ou 9 dígitos do Brasil (10 ou 11 dígitos) sem DDI 55, prefixa 55 automaticamente
  if (digits.length === 10 || digits.length === 11) {
    return '55' + digits;
  }
  return digits;
}

export function buildWhatsappUrl(rawPhone: string, message?: string): string {
  const clean = normalizeWhatsappNumber(rawPhone);
  const msg = (message || '').trim();
  return `https://wa.me/${clean}${msg ? '?text=' + encodeURIComponent(msg) : ''}`;
}

export function buildSocialUrl(platform: SocialPlatform, handleOrUrl: string): string {
  const raw = String(handleOrUrl || '').trim();
  if (!raw) return '';

  if (platform === 'custom') {
    if (!isSafeUrlScheme(raw)) return '';
    return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  }

  if (/^https?:\/\//i.test(raw)) {
    return isSafeUrlScheme(raw) ? raw : '';
  }

  // Bloqueia esquemas inseguros (javascript:, data:, etc.) mesmo em plataformas conhecidas
  const cleanedScheme = raw.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanedScheme) && !isSafeUrlScheme(raw)) {
    return '';
  }

  const handle = raw.replace(/^@+/, '').replace(/^\/+/, '').trim();
  if (!handle) return '';

  switch (platform) {
    case 'instagram':
      return `https://instagram.com/${handle}`;
    case 'linkedin':
      if (/^(?:in|company|school)\//i.test(handle)) {
        return `https://linkedin.com/${handle}`;
      }
      return `https://linkedin.com/in/${handle}`;
    case 'tiktok':
      return `https://tiktok.com/@${handle}`;
    case 'youtube':
      if (/^(?:c|channel|user)\//i.test(handle)) {
        return `https://youtube.com/${handle}`;
      }
      return `https://youtube.com/@${handle}`;
    case 'x':
      return `https://x.com/${handle}`;
    default:
      return isSafeUrlScheme(raw) ? `https://${handle}` : '';
  }
}

export function buildGoogleReviewUrl(placeIdOrUrl: string): string {
  const raw = String(placeIdOrUrl || '').trim();
  if (!raw) return '';

  if (/^https?:\/\//i.test(raw)) {
    return isSafeUrlScheme(raw) ? raw : '';
  }

  const cleanedScheme = raw.replace(/[\u0000-\u0020\u007F]+/g, '');
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleanedScheme)) {
    return '';
  }

  if (/^(?:www\.)?(?:search\.google\.com\/local\/writereview|g\.page\/r\/|maps\.google\.com\/)/i.test(raw)) {
    return `https://${raw}`;
  }

  const cleanPlaceId = raw.replace(/\s+/g, '');
  if (!cleanPlaceId) return '';
  return `https://search.google.com/local/writereview?placeid=${encodeURIComponent(cleanPlaceId)}`;
}

export function buildUtmUrl(input: UtmInput): string {
  const rawUrl = String(input?.url || '').trim();
  if (!rawUrl || !isSafeUrlScheme(rawUrl)) return '';

  const normalized = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
  let urlObj: URL;
  try {
    urlObj = new URL(normalized);
  } catch {
    return '';
  }

  if (urlObj.protocol !== 'http:' && urlObj.protocol !== 'https:') {
    return '';
  }

  const params: Array<[string, string | undefined]> = [
    ['utm_source', input.source],
    ['utm_medium', input.medium],
    ['utm_campaign', input.campaign],
    ['utm_content', input.content],
    ['utm_term', input.term],
  ];

  for (const [key, val] of params) {
    const cleanVal = String(val || '').trim();
    if (cleanVal) {
      urlObj.searchParams.set(key, cleanVal);
    }
  }

  return urlObj.toString();
}

export function buildVCard({
  firstName,
  lastName = '',
  phone = '',
  email = '',
  org = '',
  title = '',
  url = '',
  version = '4.0',
}: VCardInput): string {
  const escV = (s: string) =>
    (s || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');

  const cleanLine = (s: string) => (s || '').replace(/[\r\n]+/g, '').trim();
  const fn = `${firstName || ''} ${lastName || ''}`.trim() || cleanLine(org) || cleanLine(email) || cleanLine(phone) || 'Contato';
  const l = ['BEGIN:VCARD', `VERSION:${version}`];

  l.push(`N:${escV(lastName)};${escV(firstName)};;;`);
  l.push(`FN:${escV(fn)}`);
  if (org) l.push(`ORG:${escV(org)}`);
  if (title) l.push(`TITLE:${escV(title)}`);

  if (phone) {
    const cleanP = phone.replace(/[^\d+]/g, '');
    if (/\d/.test(cleanP)) {
      if (version === '4.0') {
        l.push(`TEL;TYPE=cell,voice:tel:${cleanP.startsWith('+') ? cleanP : '+' + cleanP}`);
      } else {
        l.push(`TEL;TYPE=CELL:${cleanP}`);
      }
    }
  }
  if (email) {
    const cleanE = cleanLine(email);
    if (cleanE) {
      if (version === '4.0') l.push(`EMAIL;TYPE=work:${cleanE}`);
      else l.push(`EMAIL:${cleanE}`);
    }
  }
  if (url) {
    const cleanU = cleanLine(url);
    if (cleanU) l.push(`URL:${cleanU}`);
  }

  l.push('END:VCARD');
  return l.join('\r\n');
}

export function buildICalendar({
  title,
  start,
  end,
  location,
  description,
  allDay,
}: EventInput): string {
  const escCal = (s?: string) =>
    (s || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/,/g, '\\,')
      .replace(/\r?\n/g, '\\n');

  const pad = (n: number) => String(n).padStart(2, '0');

  const parseInputDate = (isoStr?: string): { y: number; m: number; d: number; date: Date } | null => {
    if (!isoStr) return null;
    const raw = String(isoStr).trim();
    const localMatch = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?$/);
    if (localMatch) {
      const y = parseInt(localMatch[1], 10);
      const m = parseInt(localMatch[2], 10);
      const day = parseInt(localMatch[3], 10);
      const hh = localMatch[4] ? parseInt(localMatch[4], 10) : 0;
      const mm = localMatch[5] ? parseInt(localMatch[5], 10) : 0;
      const ss = localMatch[6] ? parseInt(localMatch[6], 10) : 0;
      const date = new Date(y, m - 1, day, hh, mm, ss);
      if (isNaN(date.getTime())) return null;
      return { y, m, d: day, date };
    }
    const d = new Date(raw);
    if (isNaN(d.getTime())) return null;
    return { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate(), date: d };
  };

  const fmtUtc = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;

  const fmtLocalDay = (y: number, m: number, d: number, addDays = 0) => {
    const dt = new Date(Date.UTC(y, m - 1, d + addDays));
    return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}`;
  };

  const now = new Date();
  const uidSeed = `${now.getTime()}-${Math.random().toString(36).slice(2, 10)}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR PRO Studio//Universal Event//PT',
    'BEGIN:VEVENT',
    `UID:${uidSeed}@qrpro.local`,
    `DTSTAMP:${fmtUtc(now)}`,
  ];
  lines.push(`SUMMARY:${escCal(title || 'Novo Evento')}`);

  if (allDay) {
    const pStart = parseInputDate(start);
    if (pStart) {
      const ds = fmtLocalDay(pStart.y, pStart.m, pStart.d, 0);
      lines.push(`DTSTART;VALUE=DATE:${ds}`);
      const pEnd = parseInputDate(end);
      let de = pEnd ? fmtLocalDay(pEnd.y, pEnd.m, pEnd.d, 0) : '';
      if (!de || de <= ds) {
        de = fmtLocalDay(pStart.y, pStart.m, pStart.d, 1);
      }
      lines.push(`DTEND;VALUE=DATE:${de}`);
    }
  } else {
    const pStart = parseInputDate(start);
    if (pStart) lines.push(`DTSTART:${fmtUtc(pStart.date)}`);
    const pEnd = parseInputDate(end);
    if (pEnd) lines.push(`DTEND:${fmtUtc(pEnd.date)}`);
  }

  if (location) lines.push(`LOCATION:${escCal(location)}`);
  if (description) lines.push(`DESCRIPTION:${escCal(description)}`);
  lines.push('STATUS:CONFIRMED');
  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function buildWifi({ ssid, password = '', encryption = 'WPA', hidden = false }: WifiInput): string {
  const escW = (s: string) =>
    (s || '')
      .replace(/\\/g, '\\\\')
      .replace(/;/g, '\\;')
      .replace(/:/g, '\\:')
      .replace(/,/g, '\\,')
      .replace(/"/g, '\\"');
  let s = `WIFI:T:${encryption || 'WPA'};S:${escW(ssid)};`;
  if (encryption !== 'nopass' && password) s += `P:${escW(password)};`;
  if (hidden) s += 'H:true;';
  s += ';';
  return s;
}

export function crc16(str: string): string {
  const bytes = new TextEncoder().encode(str);
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function utf8ByteLength(s: string): number {
  return new TextEncoder().encode(s).length;
}

function truncateToUtf8Bytes(s: string, maxBytes: number): string {
  const enc = new TextEncoder();
  if (enc.encode(s).length <= maxBytes) return s;
  let out = '';
  for (const ch of s) {
    if (enc.encode(out + ch).length > maxBytes) break;
    out += ch;
  }
  return out;
}

function emv(id: string, v: string): string {
  const byteLen = utf8ByteLength(v);
  return id + byteLen.toString().padStart(2, '0') + v;
}

export function parsePixAmount(amt?: string): number {
  if (!amt) return 0;
  let s = String(amt)
    .replace(/[^\d.,-]/g, '')
    .trim();
  if (!s) return 0;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (lastDot > lastComma && lastComma !== -1) {
    s = s.replace(/,/g, '');
  }
  const v = parseFloat(s);
  return !isNaN(v) && v > 0 ? v : 0;
}

export function validateCPF(cpf: string): boolean {
  const clean = String(cpf || '').replace(/\D/g, '');
  if (clean.length !== 11 || /^(\d)\1{10}$/.test(clean)) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) s += parseInt(clean[i], 10) * (10 - i);
  let d1 = 11 - (s % 11);
  if (d1 >= 10) d1 = 0;
  if (d1 !== parseInt(clean[9], 10)) return false;
  s = 0;
  for (let i = 0; i < 10; i++) s += parseInt(clean[i], 10) * (11 - i);
  let d2 = 11 - (s % 11);
  if (d2 >= 10) d2 = 0;
  return d2 === parseInt(clean[10], 10);
}

export function validateCNPJ(cnpj: string): boolean {
  const clean = String(cnpj || '').replace(/\D/g, '');
  if (clean.length !== 14 || /^(\d)\1{13}$/.test(clean)) return false;
  const calc = (pos: number) => {
    const w =
      pos === 12
        ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
        : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let s = 0;
    for (let i = 0; i < w.length; i++) s += parseInt(clean[i], 10) * w[i];
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === parseInt(clean[12], 10) && calc(13) === parseInt(clean[13], 10);
}

export function detectPixKey(key: string): {
  type: 'CPF' | 'CNPJ' | 'E-mail' | 'Telefone' | 'Aleatória' | 'Vazia' | 'Desconhecida';
  valid: boolean;
} {
  if (!key || !key.trim()) return { type: 'Vazia', valid: false };
  const clean = key.trim();

  // 1. Chave Aleatória (UUIDv4 / EVP) — testar antes de Telefone para evitar falso positivo em UUIDs com 10–13 dígitos
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) {
    return { type: 'Aleatória', valid: true };
  }

  // 2. E-mail
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) && clean.length <= 77) {
    return { type: 'E-mail', valid: true };
  }

  const digits = clean.replace(/\D/g, '');
  const hasLetters = /[a-zA-Z]/.test(clean);

  // 3. Se não contém letras, avaliar CPF, CNPJ e Telefone
  if (!hasLetters) {
    const isPhoneFormatted = /[()]/.test(clean) || clean.startsWith('+');
    if (/^\d{11}$/.test(digits) && !isPhoneFormatted && clean.length <= 14) {
      if (validateCPF(digits)) return { type: 'CPF', valid: true };
      if (/^[1-9]{2}9?\d{8}$/.test(digits)) return { type: 'Telefone', valid: true };
      return { type: 'CPF', valid: false };
    }
    if (/^\d{14}$/.test(digits) && !clean.startsWith('+') && clean.length <= 18) {
      return { type: 'CNPJ', valid: validateCNPJ(digits) };
    }
    if (/^\+?[\d\s().-]+$/.test(clean) && digits.length >= 10 && digits.length <= 13) {
      return { type: 'Telefone', valid: true };
    }
  }

  return { type: 'Desconhecida', valid: false };
}

export function buildPix({ key, name, city, amount, txid }: PixInput): string {
  const norm = (s: string) =>
    (s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, '')
      .toUpperCase();
  const mN = (norm(name) || 'BENEFICIARIO').slice(0, 25);
  const mC = (norm(city) || 'BRASIL').slice(0, 15);
  let cleanKey = (key || '').trim();

  const keyDetection = detectPixKey(cleanKey);
  if (keyDetection.type === 'CPF' || keyDetection.type === 'CNPJ') {
    cleanKey = cleanKey.replace(/\D/g, '');
  } else if (keyDetection.type === 'Telefone') {
    const digits = cleanKey.replace(/\D/g, '');
    if (digits.length === 10 || digits.length === 11) {
      cleanKey = '+55' + digits;
    } else if (digits.length >= 12) {
      cleanKey = '+' + digits;
    }
  } else if (keyDetection.type === 'E-mail' || keyDetection.type === 'Aleatória') {
    cleanKey = cleanKey.toLowerCase().trim();
  }

  // Limite Bacen EMVCo para chave PIX: máximo de 77 bytes UTF-8
  cleanKey = truncateToUtf8Bytes(cleanKey, 77);

  const gui = emv('00', 'BR.GOV.BCB.PIX');
  const kf = emv('01', cleanKey);
  const mai = emv('26', gui + kf);

  let p = emv('00', '01') + mai + emv('52', '0000') + emv('53', '986');
  const v = parsePixAmount(amount);
  if (v > 0) p += emv('54', v.toFixed(2));
  p += emv('58', 'BR') + emv('59', mN) + emv('60', mC);

  const txClean = (txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
  p += emv('62', emv('05', txClean)) + '6304';
  return p + crc16(p);
}

export function detectPayloadType(str: string): QRProtocolType {
  if (!str) return 'text';
  const s = str.trim();
  if (s.startsWith('000201') || s.toLowerCase().includes('br.gov.bcb.pix')) return 'pix';
  if (/^WIFI:/i.test(s)) return 'wifi';
  if (/^BEGIN:VCARD/i.test(s)) return 'vcard';
  if (/^BEGIN:VCALENDAR/i.test(s)) return 'event';
  if (/^mailto:/i.test(s)) return 'email';
  if (/^tel:/i.test(s)) return 'tel';
  if (/^sms(to)?:/i.test(s)) return 'sms';
  if (/^geo:/i.test(s)) return 'geo';
  if (/^(?:https?:\/\/)?(?:www\.)?(?:wa\.me\/|api\.whatsapp\.com\/)/i.test(s)) return 'whatsapp';
  if (/^(?:https?:\/\/)?(?:www\.)?(?:search\.google\.com\/local\/writereview|g\.page\/r\/)/i.test(s)) {
    return 'review';
  }
  const isUrlLike = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i.test(s) || /^(https?:\/\/|www\.)/i.test(s);
  if (isUrlLike && /[?&]utm_source=[^&]+/i.test(s)) {
    return 'utm';
  }
  if (
    /^(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|linkedin\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com)\//i.test(
      s
    )
  ) {
    return 'social';
  }
  if (isUrlLike) return 'url';
  return 'text';
}

export interface ParsedPayloadFields {
  type: QRProtocolType;
  fields: Record<string, string>;
}

export function parseEmvTlv(str: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!str || typeof str !== 'string') return result;
  let i = 0;
  while (i + 4 <= str.length) {
    const id = str.slice(i, i + 2);
    const lenStr = str.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) break;
    const len = parseInt(lenStr, 10);
    if (isNaN(len) || len < 0 || i + 4 + len > str.length) break;
    result[id] = str.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return result;
}

function safeDecodeURIComponent(val?: string): string {
  if (!val) return '';
  try {
    return decodeURIComponent(val.replace(/\+/g, '%20'));
  } catch {
    return val;
  }
}

function unescapeVCardValue(val?: string): string {
  if (!val) return '';
  return val
    .trim()
    .replace(/\\([,;\\])/g, '$1')
    .replace(/\\n/gi, '\n');
}

/**
 * Faz o parse reverso de qualquer payload lido no Scanner ou Histórico
 * para preencher todos os campos do Gerador sem perder dados.
 */
export function parseScannedPayloadToFields(payload: string): ParsedPayloadFields {
  const type = detectPayloadType(payload);
  const s = (payload || '').trim();

  if (type === 'pix') {
    const rootTlv = parseEmvTlv(s);
    let pixKey = '';
    if (rootTlv['26']) {
      const tag26 = parseEmvTlv(rootTlv['26']);
      pixKey = tag26['01'] || '';
    }
    let txid = '';
    if (rootTlv['62']) {
      const tag62 = parseEmvTlv(rootTlv['62']);
      txid = tag62['05'] || '';
      if (txid === '***') txid = '';
    }

    return {
      type: 'pix',
      fields: {
        pix_key: pixKey,
        pix_name: rootTlv['59'] || '',
        pix_city: rootTlv['60'] || '',
        pix_amount: rootTlv['54'] ? rootTlv['54'].replace('.', ',') : '',
        pix_txid: txid,
      },
    };
  }

  if (type === 'event') {
    const summaryMatch = s.match(/SUMMARY(?:;[^:]*)?:([^\r\n]+)/i);
    const descMatch = s.match(/DESCRIPTION(?:;[^:]*)?:([^\r\n]+)/i);
    const locMatch = s.match(/LOCATION(?:;[^:]*)?:([^\r\n]+)/i);
    const dtStartMatch = s.match(/DTSTART(?:;[^:]*)?:([^\r\n]+)/i);
    const dtEndMatch = s.match(/DTEND(?:;[^:]*)?:([^\r\n]+)/i);

    const formatIcalDate = (raw?: string) => {
      if (!raw) return '';
      const clean = raw.trim();
      if (/^\d{8}$/.test(clean)) {
        return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}T09:00`;
      }
      const m = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
      if (m) {
        const y = parseInt(m[1], 10);
        const mo = parseInt(m[2], 10);
        const d = parseInt(m[3], 10);
        const hh = parseInt(m[4], 10);
        const mm = parseInt(m[5], 10);
        const pad = (n: number) => String(n).padStart(2, '0');
        if (m[7]) {
          const dt = new Date(Date.UTC(y, mo - 1, d, hh, mm));
          return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
        }
        return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
      }
      return raw;
    };

    return {
      type: 'event',
      fields: {
        ev_title: unescapeVCardValue(summaryMatch ? summaryMatch[1] : ''),
        ev_desc: unescapeVCardValue(descMatch ? descMatch[1] : ''),
        ev_loc: unescapeVCardValue(locMatch ? locMatch[1] : ''),
        ev_start: formatIcalDate(dtStartMatch ? dtStartMatch[1] : ''),
        ev_end: formatIcalDate(dtEndMatch ? dtEndMatch[1] : ''),
        ev_allday: /VALUE=DATE/i.test(s) ? 'true' : 'false',
      },
    };
  }

  if (type === 'whatsapp') {
    const phoneParam = s.match(/[?&]phone=([^&]+)/i);
    const num = phoneParam
      ? phoneParam[1].replace(/\D/g, '')
      : s.replace(/^(?:https?:\/\/)?(?:www\.)?(?:wa\.me|api\.whatsapp\.com)\/?/i, '').split(/[?&/]/)[0].replace(/\D/g, '');
    const msgMatch = s.match(/[?&]text=([^&]+)/i);
    return {
      type: 'whatsapp',
      fields: {
        wa_numbers: num,
        wa_message: msgMatch ? safeDecodeURIComponent(msgMatch[1]) : '',
      },
    };
  }

  if (type === 'wifi') {
    const matchWifiToken = (key: string): string => {
      const re = new RegExp(`(?:^WIFI:|;)\\s*${key}:((?:\\\\.|[^\\\\;])*)`, 'i');
      const m = s.match(re);
      return m ? m[1] : '';
    };
    const unesc = (v?: string) => (v ? v.replace(/\\([;:,\\"])/g, '$1') : '');
    const rawEnc = unesc(matchWifiToken('T')).trim();
    const normEnc = /^nopass$/i.test(rawEnc) ? 'nopass' : /^wep$/i.test(rawEnc) ? 'WEP' : 'WPA';
    const rawHid = unesc(matchWifiToken('H')).trim();
    return {
      type: 'wifi',
      fields: {
        wifi_ssid: unesc(matchWifiToken('S')),
        wifi_pw: unesc(matchWifiToken('P')),
        wifi_enc: normEnc,
        wifi_hidden: /^true$/i.test(rawHid) ? 'true' : 'false',
      },
    };
  }

  if (type === 'vcard') {
    const fnMatch = s.match(/(?:^|\r?\n)FN(?:;[^:]*)?:([^\r\n]+)/i);
    const nMatch = s.match(/(?:^|\r?\n)N(?:;[^:]*)?:((?:\\;|[^;\r\n])*);((?:\\;|[^;\r\n])*)/i);
    const telMatch = s.match(/(?:^|\r?\n)TEL[^:]*:(?:tel:)?([^\r\n]+)/i);
    const emailMatch = s.match(/(?:^|\r?\n)EMAIL[^:]*:([^\r\n]+)/i);
    const orgMatch = s.match(/(?:^|\r?\n)ORG(?:;[^:]*)?:([^\r\n]+)/i);
    const titleMatch = s.match(/(?:^|\r?\n)TITLE(?:;[^:]*)?:([^\r\n]+)/i);
    const urlMatch = s.match(/(?:^|\r?\n)URL(?:;[^:]*)?:([^\r\n]+)/i);

    let firstName = unescapeVCardValue(nMatch?.[2]);
    let lastName = unescapeVCardValue(nMatch?.[1]);
    if (!firstName && fnMatch?.[1]) {
      const parts = unescapeVCardValue(fnMatch[1]).split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    }

    return {
      type: 'vcard',
      fields: {
        vc_firstName: firstName,
        vc_lastName: lastName,
        vc_phone: telMatch?.[1]?.trim() || '',
        vc_email: emailMatch?.[1]?.trim() || '',
        vc_org: unescapeVCardValue(orgMatch?.[1]),
        vc_title: unescapeVCardValue(titleMatch?.[1]),
        vc_url: unescapeVCardValue(urlMatch?.[1]),
      },
    };
  }

  if (type === 'email') {
    const to = s.replace(/^mailto:/i, '').split('?')[0];
    const subMatch = s.match(/[?&]subject=([^&]+)/i);
    const bodyMatch = s.match(/[?&]body=([^&]+)/i);
    return {
      type: 'email',
      fields: {
        email_list: safeDecodeURIComponent(to),
        email_subject: subMatch ? safeDecodeURIComponent(subMatch[1]) : '',
        email_body: bodyMatch ? safeDecodeURIComponent(bodyMatch[1]) : '',
      },
    };
  }

  if (type === 'sms') {
    if (/^smsto:/i.test(s)) {
      const rest = s.replace(/^smsto:/i, '');
      const colonIdx = rest.indexOf(':');
      const rawNum = colonIdx >= 0 ? rest.slice(0, colonIdx) : rest;
      const rawMsg = colonIdx >= 0 ? rest.slice(colonIdx + 1) : '';
      return {
        type: 'sms',
        fields: {
          sms_numbers: rawNum.replace(/^\+/, '').trim(),
          sms_msg: safeDecodeURIComponent(rawMsg),
        },
      };
    }
    const rest = s.replace(/^sms:\+?/i, '');
    const [numPart] = rest.split('?');
    const bodyMatch = s.match(/[?&]body=([^&]+)/i);
    let num = numPart;
    let msg = bodyMatch ? safeDecodeURIComponent(bodyMatch[1]) : '';
    if (!bodyMatch && numPart.includes(':')) {
      const idx = numPart.indexOf(':');
      num = numPart.slice(0, idx);
      msg = safeDecodeURIComponent(numPart.slice(idx + 1));
    }
    return {
      type: 'sms',
      fields: {
        sms_numbers: num.replace(/^\+/, '').trim(),
        sms_msg: msg,
      },
    };
  }

  if (type === 'tel') {
    return {
      type: 'tel',
      fields: {
        tel_numbers: s.replace(/^tel:\+?/i, ''),
      },
    };
  }

  if (type === 'geo') {
    const coords = s.replace(/^geo:/i, '').split('?')[0].split(',');
    return {
      type: 'geo',
      fields: {
        geo_lat: coords[0] || '',
        geo_lng: coords[1] || '',
      },
    };
  }

  if (type === 'review') {
    const placeIdMatch = s.match(/[?&]placeid=([^&]+)/i);
    const placeId = placeIdMatch ? safeDecodeURIComponent(placeIdMatch[1]) : '';
    return {
      type: 'review',
      fields: {
        review_input: placeId || s,
        review_url: s,
      },
    };
  }

  if (type === 'utm') {
    let baseUrl = s;
    let source = '';
    let medium = '';
    let campaign = '';
    let content = '';
    let term = '';
    try {
      const normalized = /^https?:\/\//i.test(s) ? s : `https://${s}`;
      const u = new URL(normalized);
      source = u.searchParams.get('utm_source') || '';
      medium = u.searchParams.get('utm_medium') || '';
      campaign = u.searchParams.get('utm_campaign') || '';
      content = u.searchParams.get('utm_content') || '';
      term = u.searchParams.get('utm_term') || '';
      ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'].forEach((k) =>
        u.searchParams.delete(k)
      );
      baseUrl = u.toString();
    } catch {
      // mantém baseUrl original se malformada
    }
    return {
      type: 'utm',
      fields: {
        utm_url: baseUrl,
        utm_source: source,
        utm_medium: medium,
        utm_campaign: campaign,
        utm_content: content,
        utm_term: term,
      },
    };
  }

  if (type === 'social') {
    let platform: SocialPlatform = 'custom';
    let handle = s;
    try {
      const normalized = /^https?:\/\//i.test(s) ? s : `https://${s}`;
      const u = new URL(normalized);
      const host = u.hostname.toLowerCase().replace(/^(?:www\.|m\.)/, '');
      const cleanPath = u.pathname.replace(/^\/+|\/+$/g, '');
      if (host === 'instagram.com') {
        platform = 'instagram';
        handle = cleanPath.split('/')[0] || '';
      } else if (host === 'linkedin.com') {
        platform = 'linkedin';
        handle = cleanPath.replace(/^in\//i, '') || '';
      } else if (host === 'tiktok.com') {
        platform = 'tiktok';
        handle = cleanPath.replace(/^@/, '').split('/')[0] || '';
      } else if (host === 'youtube.com' || host === 'youtu.be') {
        platform = 'youtube';
        handle = cleanPath.replace(/^@/, '') || '';
      } else if (host === 'x.com' || host === 'twitter.com') {
        platform = 'x';
        handle = cleanPath.split('/')[0] || '';
      }
    } catch {
      platform = 'custom';
    }
    return {
      type: 'social',
      fields: {
        social_platform: platform,
        social_handle: handle,
        social_url: s,
      },
    };
  }

  if (type === 'url') {
    return {
      type: 'url',
      fields: {
        url_list: s,
      },
    };
  }

  return {
    type: 'text',
    fields: {
      text_content: s,
    },
  };
}

export function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  const re = /(?:^|[;\t,])(?:"((?:[^"]|"")*)"|([^;\t,]*))/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(line)) !== null) {
    const val = match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2];
    if (val !== undefined && val.trim()) {
      cells.push(val.trim());
    }
    if (re.lastIndex === match.index) {
      re.lastIndex++;
    }
  }
  return cells.length ? cells : [line.trim()];
}

export function parseBatchItemsFromText(text: string, typeKey: QRProtocolType): string[] {
  if (!text || typeof text !== 'string') return [];
  const rawLines = text.split(/\r?\n/).slice(0, 5000);
  const results: string[] = [];
  const seen = new Set<string>();

  for (const rawLine of rawLines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (
      typeKey === 'text' &&
      !line.includes(';') &&
      !line.includes('\t') &&
      !line.includes(',') &&
      !line.includes('"')
    ) {
      if (!seen.has(line)) {
        seen.add(line);
        results.push(line);
      }
      continue;
    }

    const cells = splitCsvLine(line);
    for (const rawCell of cells) {
      const cell = rawCell.trim();
      if (!cell) continue;

      if (typeKey === 'whatsapp' || typeKey === 'tel' || typeKey === 'sms') {
        const cleaned = cell.replace(/["'()\s-]/g, '');
        if (/^\+?\d{8,15}$/.test(cleaned)) {
          const finalNum = cleaned.replace(/^\+/, '');
          if (!seen.has(finalNum)) {
            seen.add(finalNum);
            results.push(finalNum);
          }
        }
      } else if (typeKey === 'url') {
        if (isSafeUrlScheme(cell) && (cell.includes('.') || cell.includes(':'))) {
          if (!seen.has(cell)) {
            seen.add(cell);
            results.push(cell);
          }
        }
      } else if (typeKey === 'email') {
        if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cell)) {
          const norm = cell.toLowerCase();
          if (!seen.has(norm)) {
            seen.add(norm);
            results.push(norm);
          }
        }
      } else if (typeKey === 'text') {
        if (!seen.has(cell)) {
          seen.add(cell);
          results.push(cell);
        }
      }
    }
  }
  return results;
}

/**
 * Renderiza um Cartão de Visita Vetorial (Padrão Brasileiro 90x50mm = 1063x591px @ 300 DPI)
 * com o QR Code integrado, tipografia executiva, marcas de corte opcionais e pronto para gráfica.
 */
export function renderBusinessCardSvg(
  contact: BusinessCardContact,
  qrSvgInner: string,
  includeCropMarks = true
): string {
  const escXml = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeHex = (col: string | undefined, fallback: string) =>
    col && /^#[0-9a-f]{3,8}$/i.test(col.trim()) ? col.trim() : fallback;

  const hexLuminance = (hexColor: string): number => {
    let hex = (hexColor || '#000000').replace('#', '').trim();
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length < 6) return 0;
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;
    const [R, G, B] = [r, g, b].map((v) =>
      v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    );
    return R * 0.2126 + G * 0.7152 + B * 0.0722;
  };

  const truncateText = (str: string, maxChars: number): string => {
    const s = String(str || '').trim();
    return s.length > maxChars ? s.slice(0, maxChars - 1).trimEnd() + '…' : s;
  };

  const cardW = 1063;
  const cardH = 591;
  const bleed = includeCropMarks ? 36 : 0;
  const totalW = cardW + bleed * 2;
  const totalH = cardH + bleed * 2;

  const themes = {
    'brutalist-light': {
      bg: '#F4F4EF',
      fg: '#0C0C0C',
      muted: '#52524E',
      accent: safeHex(contact.accentColor, '#25D366'),
      qrBoxBg: '#FFFFFF',
      borderCol: '#0C0C0C',
    },
    'executive-dark': {
      bg: '#0E0E11',
      fg: '#F4F4EF',
      muted: '#A1A1AA',
      accent: safeHex(contact.accentColor, '#32BCAD'),
      qrBoxBg: '#FFFFFF',
      borderCol: '#27272A',
    },
    'industrial-yellow': {
      bg: '#FACC15',
      fg: '#0C0C0C',
      muted: '#27272A',
      accent: '#0C0C0C',
      qrBoxBg: '#FFFFFF',
      borderCol: '#0C0C0C',
    },
    'emerald-studio': {
      bg: '#064E3B',
      fg: '#ECFDF5',
      muted: '#A7F3D0',
      accent: '#34D399',
      qrBoxBg: '#FFFFFF',
      borderCol: '#047857',
    },
  };

  const t = themes[contact.cardTheme || 'brutalist-light'] || themes['brutalist-light'];

  // Extrai conteúdo interno e viewBox do SVG do QR Code para aninhamento limpo
  const vbMatch = qrSvgInner.match(/viewBox="([^"]+)"/);
  const qrViewBox = vbMatch ? escXml(vbMatch[1]) : '0 0 330 330';
  const innerSvgContent = qrSvgInner
    .replace(/^[\s\S]*?<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');

  const qrSize = 370;
  const qrX = bleed + cardW - qrSize - 64;
  const qrY = bleed + Math.round((cardH - qrSize) / 2) - 14;
  const leftX = bleed + 68;
  const maxTextW = qrX - leftX - 28; // ~533px de área útil segura antes do QR Code

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}">`
  );
  parts.push(`<title>Cartão de Visita - ${escXml(contact.fullName)}</title>`);
  parts.push(
    `<defs><clipPath id="card-left-clip"><rect x="${leftX}" y="${bleed + 40}" width="${maxTextW}" height="${cardH - 60}"/></clipPath></defs>`
  );

  // Fundo do Cartão (estendido até a sangria total de 3mm quando includeCropMarks=true)
  parts.push(`<rect x="0" y="0" width="${totalW}" height="${totalH}" fill="${t.bg}"/>`);
  parts.push(
    `<rect x="${bleed}" y="${bleed}" width="${cardW}" height="${cardH}" fill="${t.bg}" stroke="${t.borderCol}" stroke-width="4"/>`
  );

  // Barra superior de destaque Neo-Brutalista (estendida na sangria horizontal quando includeCropMarks=true)
  parts.push(`<rect x="0" y="${bleed}" width="${totalW}" height="18" fill="${t.accent}"/>`);

  // Coluna Esquerda: Identidade & Contato (protegida por clipPath + truncamento adaptativo)
  parts.push(`<g clip-path="url(#card-left-clip)">`);
  if (contact.company) {
    const compStr = truncateText(contact.company.toUpperCase(), 34);
    parts.push(
      `<text x="${leftX}" y="${bleed + 92}" fill="${t.accent === '#0C0C0C' ? t.fg : t.accent}" font-family="'JetBrains Mono', monospace" font-weight="800" font-size="22" letter-spacing="2px">${escXml(
        compStr
      )}</text>`
    );
  }

  const rawName = (contact.fullName || 'SEU NOME').trim();
  const nameStr = truncateText(rawName, 28);
  const nameFontSize = nameStr.length > 22 ? 34 : nameStr.length > 17 ? 40 : 46;
  parts.push(
    `<text x="${leftX}" y="${bleed + 185}" fill="${t.fg}" font-family="'Archivo Black', 'Space Grotesk', sans-serif" font-weight="900" font-size="${nameFontSize}" letter-spacing="-0.5px">${escXml(
      nameStr
    )}</text>`
  );

  if (contact.jobTitle) {
    const roleStr = truncateText(contact.jobTitle, 38);
    parts.push(
      `<text x="${leftX}" y="${bleed + 232}" fill="${t.muted}" font-family="'Space Grotesk', sans-serif" font-weight="700" font-size="25">${escXml(
        roleStr
      )}</text>`
    );
  }

  // Linha divisória sutil
  parts.push(
    `<line x1="${leftX}" y1="${bleed + 275}" x2="${bleed + 540}" y2="${bleed + 275}" stroke="${t.borderCol}" stroke-width="3" opacity="0.25"/>`
  );

  // Dados de Contato Alinhados
  let infoY = bleed + 335;
  if (contact.phone) {
    const phoneStr = truncateText(formatPhone(contact.phone), 28);
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.fg}" font-family="'JetBrains Mono', monospace" font-weight="700" font-size="23">TEL · ${escXml(
        phoneStr
      )}</text>`
    );
    infoY += 50;
  }
  if (contact.email) {
    const emailStr = truncateText(contact.email, 38);
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.fg}" font-family="'JetBrains Mono', monospace" font-weight="600" font-size="21">${escXml(
        emailStr
      )}</text>`
    );
    infoY += 48;
  }
  if (contact.website) {
    const webStr = truncateText(contact.website.replace(/^https?:\/\//i, ''), 40);
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.muted}" font-family="'JetBrains Mono', monospace" font-weight="600" font-size="20">${escXml(
        webStr
      )}</text>`
    );
  }
  parts.push(`</g>`);

  // Moldura do QR Code à Direita com sombra dura Neo-Brutalista
  parts.push(
    `<rect x="${qrX + 10}" y="${qrY + 10}" width="${qrSize}" height="${qrSize}" fill="#0C0C0C" opacity="0.85"/>`
  );
  parts.push(
    `<rect x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="${t.qrBoxBg}" stroke="#0C0C0C" stroke-width="4"/>`
  );

  parts.push(
    `<svg x="${qrX + 14}" y="${qrY + 14}" width="${qrSize - 28}" height="${qrSize - 28}" viewBox="${qrViewBox}">`
  );
  parts.push(innerSvgContent);
  parts.push(`</svg>`);

  // Legenda abaixo do QR Code com contraste WCAG >= 4.5:1 garantido
  const ctaLabel =
    contact.qrTarget === 'whatsapp'
      ? 'CHAME NO WHATSAPP'
      : contact.qrTarget === 'website'
        ? 'ACESSE NOSSO SITE'
        : contact.qrTarget === 'pix'
          ? 'PAGAR COM PIX'
          : 'SALVAR CONTATO NA AGENDA';
  const ctaTextCol = hexLuminance(t.accent) > 0.179 ? '#0C0C0C' : '#F4F4EF';
  parts.push(
    `<rect x="${qrX}" y="${qrY + qrSize + 18}" width="${qrSize}" height="42" fill="${t.accent}" stroke="#0C0C0C" stroke-width="3"/>`
  );
  parts.push(
    `<text x="${qrX + qrSize / 2}" y="${qrY + qrSize + 46}" fill="${ctaTextCol}" font-family="'JetBrains Mono', monospace" font-weight="800" font-size="18" text-anchor="middle" letter-spacing="1px">${ctaLabel}</text>`
  );

  // Marcas de Corte Profissionais (Crop Marks 90x50mm)
  if (includeCropMarks) {
    const cCol = hexLuminance(t.bg) > 0.25 ? '#0C0C0C' : '#F4F4EF';
    // Canto Superior Esquerdo
    parts.push(`<line x1="0" y1="${bleed}" x2="${bleed - 6}" y2="${bleed}" stroke="${cCol}" stroke-width="2"/>`);
    parts.push(`<line x1="${bleed}" y1="0" x2="${bleed}" y2="${bleed - 6}" stroke="${cCol}" stroke-width="2"/>`);
    // Canto Superior Direito
    parts.push(
      `<line x1="${totalW - bleed + 6}" y1="${bleed}" x2="${totalW}" y2="${bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${totalW - bleed}" y1="0" x2="${totalW - bleed}" y2="${bleed - 6}" stroke="${cCol}" stroke-width="2"/>`
    );
    // Canto Inferior Esquerdo
    parts.push(
      `<line x1="0" y1="${totalH - bleed}" x2="${bleed - 6}" y2="${totalH - bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${bleed}" y1="${totalH - bleed + 6}" x2="${bleed}" y2="${totalH}" stroke="${cCol}" stroke-width="2"/>`
    );
    // Canto Inferior Direito
    parts.push(
      `<line x1="${totalW - bleed + 6}" y1="${totalH - bleed}" x2="${totalW}" y2="${totalH - bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${totalW - bleed}" y1="${totalH - bleed + 6}" x2="${totalW - bleed}" y2="${totalH}" stroke="${cCol}" stroke-width="2"/>`
    );
    // Indicação técnica de formato
    parts.push(
      `<text x="${bleed}" y="${bleed - 10}" fill="${cCol}" opacity="0.75" font-family="monospace" font-size="13">FORMATO FINAL: 90x50mm · 300 DPI · SANGRIA + MARCAS DE CORTE</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Renderiza o VERSO de um Cartão de Visita Vetorial (90x50mm = 1063x591px @ 300 DPI)
 * mantendo a identidade visual do tema escolhido, marca/empresa em destaque,
 * tagline opcional, QR Code centralizado e CTA com contraste WCAG AA.
 */
export function renderBusinessCardBackSvg(
  contact: BusinessCardContact,
  qrSvgInner: string,
  includeCropMarks = true
): string {
  const escXml = (s: string) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const safeHex = (col: string | undefined, fallback: string) =>
    col && /^#[0-9a-f]{3,8}$/i.test(col.trim()) ? col.trim() : fallback;

  const hexLuminance = (hexColor: string): number => {
    let hex = (hexColor || '#000000').replace('#', '').trim();
    if (hex.length === 3) {
      hex = hex
        .split('')
        .map((c) => c + c)
        .join('');
    }
    if (hex.length < 6) return 0;
    const r = parseInt(hex.substring(0, 2), 16) / 255;
    const g = parseInt(hex.substring(2, 4), 16) / 255;
    const b = parseInt(hex.substring(4, 6), 16) / 255;
    const [R, G, B] = [r, g, b].map((v) =>
      v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
    );
    return R * 0.2126 + G * 0.7152 + B * 0.0722;
  };

  const truncateText = (str: string, maxChars: number): string => {
    const s = String(str || '').trim();
    return s.length > maxChars ? s.slice(0, maxChars - 1).trimEnd() + '…' : s;
  };

  const cardW = 1063;
  const cardH = 591;
  const bleed = includeCropMarks ? 36 : 0;
  const totalW = cardW + bleed * 2;
  const totalH = cardH + bleed * 2;

  const themes = {
    'brutalist-light': {
      bg: '#F4F4EF',
      fg: '#0C0C0C',
      muted: '#52524E',
      accent: safeHex(contact.accentColor, '#25D366'),
      qrBoxBg: '#FFFFFF',
      borderCol: '#0C0C0C',
    },
    'executive-dark': {
      bg: '#0E0E11',
      fg: '#F4F4EF',
      muted: '#A1A1AA',
      accent: safeHex(contact.accentColor, '#32BCAD'),
      qrBoxBg: '#FFFFFF',
      borderCol: '#27272A',
    },
    'industrial-yellow': {
      bg: '#FACC15',
      fg: '#0C0C0C',
      muted: '#27272A',
      accent: '#0C0C0C',
      qrBoxBg: '#FFFFFF',
      borderCol: '#0C0C0C',
    },
    'emerald-studio': {
      bg: '#064E3B',
      fg: '#ECFDF5',
      muted: '#A7F3D0',
      accent: '#34D399',
      qrBoxBg: '#FFFFFF',
      borderCol: '#047857',
    },
  };

  const t = themes[contact.cardTheme || 'brutalist-light'] || themes['brutalist-light'];

  const vbMatch = qrSvgInner.match(/viewBox="([^"]+)"/);
  const qrViewBox = vbMatch ? escXml(vbMatch[1]) : '0 0 330 330';
  const innerSvgContent = qrSvgInner
    .replace(/^[\s\S]*?<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');

  const centerX = totalW / 2;
  const hasTagline = Boolean(contact.tagline && contact.tagline.trim());
  const brandTitle = truncateText((contact.company || contact.fullName || 'QR PRO').toUpperCase(), 32);
  const brandFontSize = brandTitle.length > 24 ? 30 : brandTitle.length > 18 ? 34 : 38;

  const qrSize = 276;
  const qrX = Math.round(centerX - qrSize / 2);
  const qrY = bleed + (hasTagline ? 156 : 138);

  const ctaLabel =
    contact.qrTarget === 'whatsapp'
      ? 'CHAME NO WHATSAPP'
      : contact.qrTarget === 'website'
        ? 'ACESSE NOSSO SITE'
        : contact.qrTarget === 'pix'
          ? 'PAGAR COM PIX'
          : 'ESCANEIE PARA CONECTAR';
  const ctaTextCol = hexLuminance(t.accent) > 0.179 ? '#0C0C0C' : '#F4F4EF';

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}">`
  );
  parts.push(`<title>Verso Cartão de Visita - ${escXml(contact.company || contact.fullName)}</title>`);

  // Fundo + borda estrutural
  parts.push(`<rect x="0" y="0" width="${totalW}" height="${totalH}" fill="${t.bg}"/>`);
  parts.push(
    `<rect x="${bleed}" y="${bleed}" width="${cardW}" height="${cardH}" fill="${t.bg}" stroke="${t.borderCol}" stroke-width="4"/>`
  );

  // Barras superior e inferior de destaque Neo-Brutalista
  parts.push(`<rect x="0" y="${bleed}" width="${totalW}" height="18" fill="${t.accent}"/>`);
  parts.push(`<rect x="0" y="${bleed + cardH - 10}" width="${totalW}" height="10" fill="${t.accent}"/>`);

  // Nome da empresa / marca em destaque
  parts.push(
    `<text x="${centerX}" y="${bleed + 86}" fill="${t.fg}" font-family="'Archivo Black', 'Space Grotesk', sans-serif" font-weight="900" font-size="${brandFontSize}" text-anchor="middle" letter-spacing="2px">${escXml(
      brandTitle
    )}</text>`
  );

  // Tagline opcional
  if (hasTagline) {
    const safeTagline = truncateText(contact.tagline!.trim(), 56);
    parts.push(
      `<text x="${centerX}" y="${bleed + 124}" fill="${t.muted}" font-family="'Space Grotesk', sans-serif" font-weight="600" font-size="20" text-anchor="middle" letter-spacing="0.5px">${escXml(
        safeTagline
      )}</text>`
    );
  }

  // QR Code centralizado com sombra dura Neo-Brutalista
  parts.push(
    `<rect x="${qrX + 8}" y="${qrY + 8}" width="${qrSize}" height="${qrSize}" fill="#0C0C0C" opacity="0.85"/>`
  );
  parts.push(
    `<rect x="${qrX}" y="${qrY}" width="${qrSize}" height="${qrSize}" fill="${t.qrBoxBg}" stroke="#0C0C0C" stroke-width="4"/>`
  );
  parts.push(
    `<svg x="${qrX + 12}" y="${qrY + 12}" width="${qrSize - 24}" height="${qrSize - 24}" viewBox="${qrViewBox}">`
  );
  parts.push(innerSvgContent);
  parts.push(`</svg>`);

  // CTA centralizado abaixo do QR
  const ctaW = 380;
  const ctaX = Math.round(centerX - ctaW / 2);
  const ctaY = qrY + qrSize + 20;
  parts.push(
    `<rect x="${ctaX}" y="${ctaY}" width="${ctaW}" height="42" fill="${t.accent}" stroke="#0C0C0C" stroke-width="3"/>`
  );
  parts.push(
    `<text x="${centerX}" y="${ctaY + 28}" fill="${ctaTextCol}" font-family="'JetBrains Mono', monospace" font-weight="800" font-size="18" text-anchor="middle" letter-spacing="1px">${ctaLabel}</text>`
  );

  // Marcas de Corte Profissionais (Crop Marks 90x50mm)
  if (includeCropMarks) {
    const cCol = hexLuminance(t.bg) > 0.25 ? '#0C0C0C' : '#F4F4EF';
    parts.push(`<line x1="0" y1="${bleed}" x2="${bleed - 6}" y2="${bleed}" stroke="${cCol}" stroke-width="2"/>`);
    parts.push(`<line x1="${bleed}" y1="0" x2="${bleed}" y2="${bleed - 6}" stroke="${cCol}" stroke-width="2"/>`);
    parts.push(
      `<line x1="${totalW - bleed + 6}" y1="${bleed}" x2="${totalW}" y2="${bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${totalW - bleed}" y1="0" x2="${totalW - bleed}" y2="${bleed - 6}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="0" y1="${totalH - bleed}" x2="${bleed - 6}" y2="${totalH - bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${bleed}" y1="${totalH - bleed + 6}" x2="${bleed}" y2="${totalH}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${totalW - bleed + 6}" y1="${totalH - bleed}" x2="${totalW}" y2="${totalH - bleed}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<line x1="${totalW - bleed}" y1="${totalH - bleed + 6}" x2="${totalW - bleed}" y2="${totalH}" stroke="${cCol}" stroke-width="2"/>`
    );
    parts.push(
      `<text x="${bleed}" y="${bleed - 10}" fill="${cCol}" opacity="0.75" font-family="monospace" font-size="13">VERSO · FORMATO FINAL: 90x50mm · 300 DPI · SANGRIA + MARCAS DE CORTE</text>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

const VALID_PROTOCOL_TYPES = new Set<QRProtocolType>([
  'whatsapp',
  'url',
  'pix',
  'wifi',
  'vcard',
  'event',
  'email',
  'sms',
  'tel',
  'geo',
  'text',
  'social',
  'review',
  'utm',
]);

/**
 * Valida e sanitiza um backup JSON do Histórico do QR PRO (até 200 itens).
 */
export function validateHistoryImportJson(rawJson: string): {
  valid: boolean;
  items: Array<{
    id: string;
    type: QRProtocolType;
    source: 'gen' | 'scan';
    label: string;
    payload: string;
    timestamp: number;
    pinned?: boolean;
  }>;
  error?: string;
} {
  if (!rawJson || typeof rawJson !== 'string') {
    return { valid: false, items: [], error: 'Conteúdo JSON vazio ou inválido.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { valid: false, items: [], error: 'Arquivo JSON malformado ou corrompido.' };
  }

  let rawList: unknown;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) rawList = obj.items;
    else if (Array.isArray(obj.history)) rawList = obj.history;
  }

  if (!Array.isArray(rawList)) {
    return {
      valid: false,
      items: [],
      error: 'Formato de backup inválido: esperado uma lista de itens de histórico.',
    };
  }

  const MAX_IMPORT_ITEMS = 200;
  const now = Date.now();
  const seenIds = new Set<string>();
  const cleanItems: Array<{
    id: string;
    type: QRProtocolType;
    source: 'gen' | 'scan';
    label: string;
    payload: string;
    timestamp: number;
    pinned?: boolean;
  }> = [];

  for (let idx = 0; idx < rawList.length && cleanItems.length < MAX_IMPORT_ITEMS; idx++) {
    const entry = rawList[idx];
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;

    if (typeof rec.payload !== 'string') continue;
    const payload = rec.payload.trim().slice(0, 4096);
    if (!payload) continue;

    let id =
      typeof rec.id === 'string' && rec.id.trim()
        ? rec.id
            .trim()
            .replace(/[\u0000-\u001F\u007F]/g, '')
            .slice(0, 80)
        : `imp_${now}_${idx}`;
    if (seenIds.has(id)) {
      id = `${id}_${idx}`;
    }
    seenIds.add(id);

    const rawType = typeof rec.type === 'string' ? (rec.type.trim().toLowerCase() as QRProtocolType) : null;
    const type: QRProtocolType =
      rawType && VALID_PROTOCOL_TYPES.has(rawType) ? rawType : detectPayloadType(payload);

    const source: 'gen' | 'scan' = rec.source === 'scan' ? 'scan' : 'gen';

    const rawLabel = typeof rec.label === 'string' ? rec.label : '';
    const label =
      rawLabel
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .trim()
        .slice(0, 160) || payload.slice(0, 60);

    const rawTs = Number(rec.timestamp);
    const timestamp = Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : now;

    const item: {
      id: string;
      type: QRProtocolType;
      source: 'gen' | 'scan';
      label: string;
      payload: string;
      timestamp: number;
      pinned?: boolean;
    } = {
      id,
      type,
      source,
      label,
      payload,
      timestamp,
    };

    if (typeof rec.pinned === 'boolean') {
      item.pinned = rec.pinned;
    }

    cleanItems.push(item);
  }

  if (rawList.length > 0 && cleanItems.length === 0) {
    return {
      valid: false,
      items: [],
      error: 'Nenhum item válido encontrado no arquivo de backup.',
    };
  }

  return { valid: true, items: cleanItems };
}

/**
 * Sanitiza uma célula CSV contra OWASP Formula Injection (CWE-1236)
 * prefixando caracteres de fórmula (=, +, -, @, \t, \r, \n) mesmo após espaços/quebras iniciais
 * com apóstrofo (') e aplicando escape RFC 4180 de aspas duplas.
 */
export function sanitizeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  const safeFormula = /^[\s\r\n]*[=+\-@]|^[\t\r\n]/.test(str) ? `'${str}` : str;
  const escaped = safeFormula.replace(/"/g, '""');
  return `"${escaped}"`;
}

export interface CsvHistoryItem {
  id: string;
  type: string;
  source: string;
  label: string;
  payload: string;
  timestamp: number;
}

/**
 * Formata a lista do histórico em string CSV compatível com Excel/LibreOffice (UTF-8 BOM + CRLF).
 */
export function formatHistoryCsv(items: CsvHistoryItem[]): string {
  const header = ['ID', 'Data_Hora_ISO', 'Origem', 'Protocolo', 'Rotulo', 'Payload']
    .map(sanitizeCsvCell)
    .join(';');
  const rows = items.map((item) => {
    const dt = new Date(Number(item.timestamp));
    const isoDate = !isNaN(dt.getTime()) ? dt.toISOString() : '';
    return [item.id, isoDate, item.source, item.type, item.label, item.payload]
      .map(sanitizeCsvCell)
      .join(';');
  });
  return '\uFEFF' + [header, ...rows].join('\r\n');
}

export interface PixInspectionSummary {
  gui: string;
  key: string;
  merchantName: string;
  merchantCity: string;
  amount: string;
  txid: string;
  crcProvided: string;
  crcExpected: string;
  crcValid: boolean;
  isDynamic: boolean;
}

export interface PayloadSecuritySignal {
  level: 'info' | 'warning' | 'danger';
  code: string;
  title: string;
  detail: string;
}

export interface PayloadSecurityReport {
  riskLevel: 'safe' | 'caution' | 'danger';
  summary: string;
  signals: PayloadSecuritySignal[];
  pixInspection?: PixInspectionSummary;
  hostname?: string;
}

const DANGEROUS_URI_SCHEMES = new Set([
  'javascript:',
  'data:',
  'vbscript:',
  'file:',
  'intent:',
  'about:',
  'blob:',
  'filesystem:',
  'jar:',
  'ms-msdt:',
  'search-ms:',
]);

const KNOWN_URL_SHORTENERS = new Set([
  'bit.ly',
  'bitly.com',
  'tinyurl.com',
  't.co',
  'cutt.ly',
  'is.gd',
  'v.gd',
  'rebrand.ly',
  'shorturl.at',
  'encurtador.com.br',
  'rb.gy',
  'ow.ly',
  'tiny.cc',
  'buff.ly',
]);

const DANGEROUS_DOWNLOAD_EXT_RE = /\.(apk|exe|msi|bat|scr|ps1|cmd|vbs|hta|com\.exe)$/i;

function inspectPixPayload(raw: string): PixInspectionSummary {
  let i = 0;
  let tlvClean = true;
  let tag63Start = -1;
  const rootTlv: Record<string, string> = {};

  while (i < raw.length) {
    if (i + 4 > raw.length) {
      tlvClean = false;
      break;
    }
    const id = raw.slice(i, i + 2);
    const lenStr = raw.slice(i + 2, i + 4);
    if (!/^\d{2}$/.test(id) || !/^\d{2}$/.test(lenStr)) {
      tlvClean = false;
      break;
    }
    const len = parseInt(lenStr, 10);
    if (isNaN(len) || len < 0 || i + 4 + len > raw.length) {
      tlvClean = false;
      break;
    }
    const val = raw.slice(i + 4, i + 4 + len);
    rootTlv[id] = val;
    if (id === '63') {
      tag63Start = i;
      if (len !== 4 || i + 8 !== raw.length) {
        tlvClean = false;
      }
      i += 4 + len;
      break;
    }
    i += 4 + len;
  }

  if (i !== raw.length || tag63Start === -1) {
    tlvClean = false;
  }

  let maiRaw = rootTlv['26'] || '';
  if (!maiRaw) {
    for (let tagNum = 27; tagNum <= 51; tagNum++) {
      const candidate = rootTlv[String(tagNum)];
      if (candidate && candidate.toLowerCase().includes('br.gov.bcb.pix')) {
        maiRaw = candidate;
        break;
      }
    }
  }

  const tag26 = maiRaw ? parseEmvTlv(maiRaw) : {};
  const gui = (tag26['00'] || '').trim();
  const staticKey = (tag26['01'] || '').trim();
  const dynamicUrl = (tag26['25'] || '').trim();
  const isDynamic = Boolean(dynamicUrl);
  const key = staticKey || dynamicUrl || '';

  const tag62 = rootTlv['62'] ? parseEmvTlv(rootTlv['62']) : {};
  const txid = (tag62['05'] || '').trim();

  let crcProvided = '';
  let crcExpected = '';

  if (tag63Start >= 0 && tag63Start + 8 <= raw.length) {
    const payloadUpTo6304 = raw.slice(0, tag63Start + 4);
    crcProvided = raw.slice(tag63Start + 4, tag63Start + 8).toUpperCase();
    crcExpected = crc16(payloadUpTo6304);
  } else {
    const tailMatch = raw.match(/6304([0-9A-Za-z]{4})$/);
    if (tailMatch) {
      crcProvided = tailMatch[1].toUpperCase();
      crcExpected = crc16(raw.slice(0, -4));
    } else {
      crcProvided = (rootTlv['63'] || '').toUpperCase();
      crcExpected = crc16(raw + '6304');
    }
  }

  const crcValid =
    tlvClean &&
    /^[0-9A-F]{4}$/.test(crcProvided) &&
    crcProvided.length === 4 &&
    crcProvided === crcExpected;

  return {
    gui,
    key,
    merchantName: (rootTlv['59'] || '').trim(),
    merchantCity: (rootTlv['60'] || '').trim(),
    amount: (rootTlv['54'] || '').trim(),
    txid,
    crcProvided,
    crcExpected,
    crcValid,
    isDynamic,
  };
}

function isLiteralIpHostname(hostname: string): boolean {
  if (!hostname) return false;
  if (hostname.startsWith('[') && hostname.endsWith(']')) return true;
  if (hostname.includes(':')) return true;
  if (/^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname)) return true;
  if (/^(?:0x[0-9a-f]+|\d{8,10})$/i.test(hostname)) return true;
  return false;
}

/**
 * Analisa localmente qualquer payload de QR Code contra phishing, esquemas perigosos,
 * adulteração de PIX (CRC16-CCITT e GUI Bacen), URLs homógrafas (punycode xn--),
 * downloads executáveis e redes Wi-Fi inseguras.
 */
export function analyzePayloadSecurity(payload: string): PayloadSecurityReport {
  const raw = String(payload ?? '').trim();
  const signals: PayloadSecuritySignal[] = [];

  if (!raw) {
    return {
      riskLevel: 'safe',
      summary: 'Nenhum conteúdo informado para verificação de segurança.',
      signals,
    };
  }

  const cleanedForScheme = raw.replace(/[\u0000-\u0020\u007F]+/g, '');
  const schemeMatch = cleanedForScheme.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  const explicitScheme = schemeMatch ? schemeMatch[1].toLowerCase() + ':' : '';

  if (explicitScheme && DANGEROUS_URI_SCHEMES.has(explicitScheme)) {
    signals.push({
      level: 'danger',
      code: 'DANGEROUS_SCHEME',
      title: `Protocolo bloqueado por segurança (${explicitScheme})`,
      detail:
        'Este código tenta acionar comandos internos ou abrir arquivos locais no aparelho. Não execute nem copie este endereço no navegador.',
    });
    return {
      riskLevel: 'danger',
      summary:
        'Alerta de segurança: este código usa um protocolo potencialmente malicioso e foi bloqueado.',
      signals,
    };
  }

  const isHttpLike = /^(?:https?:\/\/|www\.)/i.test(cleanedForScheme);
  const type = detectPayloadType(raw);

  // 1. Inspeção de PIX (BR Code / EMVCo Banco Central)
  if (type === 'pix' && !isHttpLike) {
    const pixInspection = inspectPixPayload(raw);
    const guiValid = pixInspection.gui.toLowerCase() === 'br.gov.bcb.pix';

    if (!pixInspection.crcValid) {
      signals.push({
        level: 'danger',
        code: 'PIX_CRC_INVALID',
        title: 'Código PIX adulterado ou corrompido — checksum CRC16 inválido',
        detail: `O dígito verificador CRC16 do código (${pixInspection.crcProvided || 'ausente'}) diverge do cálculo oficial (${pixInspection.crcExpected || 'N/A'}). Não realize o pagamento.`,
      });
    }

    if (!guiValid) {
      signals.push({
        level: 'danger',
        code: 'PIX_GUI_INVALID',
        title: 'Código PIX adulterado ou corrompido — checksum CRC16 inválido',
        detail:
          'O identificador oficial do arranjo PIX do Banco Central (BR.GOV.BCB.PIX) está ausente ou foi modificado. Não realize o pagamento.',
      });
    }

    if (pixInspection.isDynamic && pixInspection.key) {
      const dynCandidate = /^https?:\/\//i.test(pixInspection.key)
        ? pixInspection.key
        : `https://${pixInspection.key}`;
      try {
        const dynUrl = new URL(dynCandidate);
        const dynHost = dynUrl.hostname.toLowerCase().replace(/\.$/, '');
        if (/(?:^|\.)xn--/i.test(dynHost) || dynUrl.username || dynUrl.password) {
          signals.push({
            level: 'danger',
            code: 'PIX_DYNAMIC_URL_SUSPICIOUS',
            title: 'URL de cobrança dinâmica PIX suspeita',
            detail: `O servidor de cobrança dinâmica ("${dynHost}") contém caracteres disfarçados ou credenciais embutidas.`,
          });
        }
      } catch {
        signals.push({
          level: 'warning',
          code: 'PIX_DYNAMIC_URL_MALFORMED',
          title: 'Endereço do PIX dinâmico fora do padrão',
          detail: 'Confirme os dados do beneficiário diretamente no aplicativo do seu banco.',
        });
      }
    }

    if (pixInspection.crcValid && guiValid) {
      signals.push({
        level: 'info',
        code: 'PIX_CRC_VALID',
        title: 'Integridade matemática CRC16-CCITT confirmada',
        detail: pixInspection.isDynamic
          ? 'PIX Dinâmico íntegro. Confira o nome do beneficiário, CNPJ/CPF e valor final na tela do seu banco antes de confirmar.'
          : 'Estrutura EMVCo do Banco Central íntegra. Confira sempre o nome do recebedor e o valor no seu banco antes de pagar.',
      });
    }

    const hasDanger = signals.some((s) => s.level === 'danger');
    const hasWarning = signals.some((s) => s.level === 'warning');
    const riskLevel = hasDanger ? 'danger' : hasWarning ? 'caution' : 'safe';
    const summary = hasDanger
      ? 'Atenção máxima: este código PIX apresenta falha de integridade ou adulteração — não faça o pagamento.'
      : hasWarning
        ? 'Atenção recomendada: verifique com cuidado os dados do recebedor no aplicativo do seu banco.'
        : 'Código PIX com estrutura e checksum CRC16 íntegros — confira o recebedor e o valor antes de pagar.';

    return {
      riskLevel,
      summary,
      signals,
      pixInspection,
    };
  }

  // 2. Inspeção de URLs, Deep Links, Redes Sociais, Avaliações, UTM e Links de WhatsApp
  if (
    type === 'url' ||
    type === 'whatsapp' ||
    type === 'social' ||
    type === 'review' ||
    type === 'utm' ||
    isHttpLike
  ) {
    if (
      explicitScheme &&
      explicitScheme !== 'http:' &&
      explicitScheme !== 'https:' &&
      /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(cleanedForScheme)
    ) {
      signals.push({
        level: 'warning',
        code: 'CUSTOM_APP_SCHEME',
        title: `Link abre aplicativo específico (${explicitScheme})`,
        detail:
          'Este código aciona um aplicativo externo fora do navegador. Só continue se reconhecer o serviço.',
      });
    }

    const normalizedForParse = /^www\./i.test(raw) ? `https://${raw}` : raw;
    let hostname: string | undefined;

    try {
      const urlObj = new URL(normalizedForParse);
      hostname = urlObj.hostname.toLowerCase().replace(/\.$/, '') || undefined;

      const authorityMatch = normalizedForParse.match(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\/([^/?#]+)/);
      const hasAtInAuthority = Boolean(
        urlObj.username || urlObj.password || (authorityMatch && authorityMatch[1].includes('@'))
      );

      if (hasAtInAuthority) {
        signals.push({
          level: 'danger',
          code: 'URL_CREDENTIAL_SPOOFING',
          title: 'Endereço disfarçado com "@" na URL',
          detail: `O link tenta parecer outro site antes do "@", mas leva na verdade para "${hostname || 'destino oculto'}". Técnica clássica de phishing.`,
        });
      }

      if (hostname && /(?:^|\.)xn--/i.test(hostname)) {
        signals.push({
          level: 'danger',
          code: 'IDN_PUNYCODE_HOMOGRAPH',
          title: 'Domínio internacionalizado suspeito (Punycode xn--)',
          detail: `O domínio real "${hostname}" usa codificação especial que pode imitar letras de bancos ou marcas conhecidas. Não informe senhas.`,
        });
      }

      const isIp = hostname ? isLiteralIpHostname(hostname) : false;
      if (hostname && isIp) {
        signals.push({
          level: 'warning',
          code: 'URL_IP_LITERAL',
          title: 'Endereço numérico de IP em vez de domínio oficial',
          detail: `O link conecta diretamente ao servidor "${hostname}" sem um domínio registrado. Evite preencher logins ou dados pessoais.`,
        });
      }

      if (urlObj.protocol === 'http:') {
        signals.push({
          level: 'warning',
          code: 'INSECURE_HTTP',
          title: 'Conexão HTTP sem criptografia (sem cadeado HTTPS)',
          detail:
            'As informações enviadas neste site trafegam abertas na rede. Nunca digite senhas, CPF ou dados de cartão.',
        });
      }

      if (hostname) {
        const bareHost = hostname.replace(/^www\./, '');
        if (KNOWN_URL_SHORTENERS.has(bareHost)) {
          signals.push({
            level: 'warning',
            code: 'URL_SHORTENER',
            title: 'Link encurtado — o site de destino final está oculto',
            detail: `Este QR Code usa o encurtador "${bareHost}". Ao abrir, confira para qual endereço completo o navegador foi redirecionado.`,
          });
        }

        const hostLabels = hostname.split('.').filter(Boolean);
        if (!isIp && hostLabels.length >= 5) {
          signals.push({
            level: 'warning',
            code: 'EXCESSIVE_SUBDOMAINS',
            title: 'Quantidade incomum de subdomínios no endereço',
            detail: `O endereço "${hostname}" possui ${hostLabels.length} níveis, recurso usado com frequência para esconder o domínio real no final.`,
          });
        }
      }

      const decodedPath = safeDecodeURIComponent(urlObj.pathname);
      const execMatch = decodedPath.match(DANGEROUS_DOWNLOAD_EXT_RE);
      if (execMatch) {
        signals.push({
          level: 'danger',
          code: 'EXECUTABLE_DOWNLOAD',
          title: `Download direto de aplicativo ou script (.${execMatch[1].toLowerCase()})`,
          detail:
            'Instalar aplicativos (.apk, .exe) fora das lojas oficiais via QR Code oferece alto risco de golpe e controle remoto do aparelho.',
        });
      }

      if (signals.length === 0 && hostname) {
        signals.push({
          level: 'info',
          code: 'HTTPS_DOMAIN_STANDARD',
          title:
            type === 'whatsapp'
              ? 'Link oficial de conversa no WhatsApp'
              : 'Conexão criptografada (HTTPS) com formato padrão',
          detail: `Destino identificado: "${hostname}". Ainda assim, confira sempre se o nome do site está escrito corretamente.`,
        });
      }
    } catch {
      signals.push({
        level: 'warning',
        code: 'MALFORMED_URL',
        title: 'Endereço web com formato incompleto ou inválido',
        detail: 'Não foi possível validar o domínio deste link com segurança. Tenha cautela ao abrir.',
      });
    }

    const hasDanger = signals.some((s) => s.level === 'danger');
    const hasWarning = signals.some((s) => s.level === 'warning');
    const riskLevel = hasDanger ? 'danger' : hasWarning ? 'caution' : 'safe';
    const summary = hasDanger
      ? 'Alerta de risco elevado: este link apresenta sinais típicos de golpe ou arquivo perigoso — evite abrir.'
      : hasWarning
        ? 'Atenção recomendada: confira os avisos sobre este link antes de acessar no navegador.'
        : `Nenhum truque visual detectado para "${hostname || 'este link'}" — mantenha atenção ao domínio no navegador.`;

    return {
      riskLevel,
      summary,
      signals,
      ...(hostname ? { hostname } : {}),
    };
  }

  // 3. Inspeção de Rede Wi-Fi
  if (type === 'wifi') {
    const rawEncMatch = raw.match(/(?:^WIFI:|;)\s*T:((?:\\.|[^\\;])*)/i);
    const rawPassMatch = raw.match(/(?:^WIFI:|;)\s*P:((?:\\.|[^\\;])*)/i);
    const encRaw = (rawEncMatch ? rawEncMatch[1] : '').replace(/\\([;:,\\"])/g, '$1').trim();
    const passRaw = (rawPassMatch ? rawPassMatch[1] : '').replace(/\\([;:,\\"])/g, '$1').trim();

    if (/^nopass$/i.test(encRaw) || (!encRaw && !passRaw)) {
      signals.push({
        level: 'warning',
        code: 'WIFI_OPEN_NETWORK',
        title: 'Rede Wi-Fi aberta (sem senha e sem proteção)',
        detail:
          'Redes abertas permitem que terceiros na mesma área interceptem conexões não seguras. Evite acessar bancos nela.',
      });
    } else if (/^wep$/i.test(encRaw)) {
      signals.push({
        level: 'warning',
        code: 'WIFI_WEAK_WEP',
        title: 'Padrão Wi-Fi WEP antigo e vulnerável',
        detail:
          'A criptografia WEP é obsoleta e não oferece proteção adequada. Prefira redes com segurança WPA2 ou WPA3.',
      });
    } else {
      signals.push({
        level: 'info',
        code: 'WIFI_WPA_PROTECTED',
        title: 'Configuração de Wi-Fi com criptografia WPA',
        detail: 'Conecte-se apenas se você reconhecer o nome da rede (SSID) do local onde está.',
      });
    }

    const hasWarning = signals.some((s) => s.level === 'warning');
    return {
      riskLevel: hasWarning ? 'caution' : 'safe',
      summary: hasWarning
        ? 'Atenção recomendada: esta rede Wi-Fi possui nível de proteção reduzido ou aberto.'
        : 'Configuração de rede Wi-Fi protegida por senha — confirme apenas se confiar no local.',
      signals,
    };
  }

  // 4. Outros protocolos estruturados (vCard, Evento, E-mail, SMS, Telefone, Geo, Texto)
  if (type === 'vcard') {
    const parsedVc = parseScannedPayloadToFields(raw);
    if (parsedVc.fields.vc_url && !isSafeUrlScheme(parsedVc.fields.vc_url)) {
      signals.push({
        level: 'danger',
        code: 'VCARD_UNSAFE_URL',
        title: 'Site inseguro embutido no cartão de contato',
        detail: 'O campo de site deste contato contém um protocolo bloqueado por segurança.',
      });
    }
  }

  if (signals.length === 0) {
    signals.push({
      level: 'info',
      code: 'STRUCTURED_CONTENT_SAFE',
      title: 'Conteúdo estático verificado localmente',
      detail: 'Nenhum script, executável ou redirecionamento oculto foi detectado neste código.',
    });
  }

  const hasDanger = signals.some((s) => s.level === 'danger');
  const hasWarning = signals.some((s) => s.level === 'warning');
  const riskLevel = hasDanger ? 'danger' : hasWarning ? 'caution' : 'safe';

  return {
    riskLevel,
    summary: hasDanger
      ? 'Alerta de segurança: este código contém dados bloqueados por risco ao dispositivo.'
      : hasWarning
        ? 'Atenção recomendada: revise os dados abaixo antes de utilizar este código.'
        : 'Verificação local concluída sem sinais suspeitos detectados neste código.',
    signals,
  };
}
