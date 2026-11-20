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
  | 'text';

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
  qrTarget?: 'vcard' | 'whatsapp';
}

export function isSafeUrlScheme(url: string): boolean {
  if (!url) return false;
  const trimmed = String(url).trim().toLowerCase();
  const dangerous = ['javascript:', 'data:', 'vbscript:', 'file:', 'about:'];
  for (const d of dangerous) {
    if (trimmed.startsWith(d)) return false;
  }
  return true;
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

  const fn = `${firstName || ''} ${lastName || ''}`.trim();
  const l = ['BEGIN:VCARD', `VERSION:${version}`];

  l.push(`N:${escV(lastName)};${escV(firstName)};;;`);
  if (fn) l.push(`FN:${escV(fn)}`);
  if (org) l.push(`ORG:${escV(org)}`);
  if (title) l.push(`TITLE:${escV(title)}`);

  if (phone) {
    const cleanP = phone.replace(/[^\d+]/g, '');
    if (version === '4.0') {
      l.push(`TEL;TYPE=cell,voice:tel:${cleanP.startsWith('+') ? cleanP : '+' + cleanP}`);
    } else {
      l.push(`TEL;TYPE=CELL:${cleanP}`);
    }
  }
  if (email) {
    if (version === '4.0') l.push(`EMAIL;TYPE=work:${email.trim()}`);
    else l.push(`EMAIL:${email.trim()}`);
  }
  if (url) l.push(`URL:${url.trim()}`);

  l.push('END:VCARD');
  return l.join('\n');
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

  const fmtDate = (isoStr?: string, isAllDay?: boolean) => {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    if (isAllDay) {
      return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}`;
    }
    return `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`;
  };

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//QR PRO Studio//Universal Event//PT',
    'BEGIN:VEVENT',
  ];
  lines.push(`SUMMARY:${escCal(title || 'Novo Evento')}`);

  if (allDay) {
    const ds = fmtDate(start, true);
    if (ds) lines.push(`DTSTART;VALUE=DATE:${ds}`);
    const de = fmtDate(end || start, true);
    if (de) lines.push(`DTEND;VALUE=DATE:${de}`);
  } else {
    const ds = fmtDate(start, false);
    if (ds) lines.push(`DTSTART:${ds}`);
    const de = fmtDate(end, false);
    if (de) lines.push(`DTEND:${de}`);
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
  let crc = 0xffff;
  for (let i = 0; i < str.length; i++) {
    crc ^= str.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) {
      crc = crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1;
      crc &= 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function emv(id: string, v: string): string {
  return id + v.length.toString().padStart(2, '0') + v;
}

export function parsePixAmount(amt?: string): number {
  if (!amt) return 0;
  let s = String(amt).trim();
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  }
  const v = parseFloat(s);
  return !isNaN(v) && v > 0 ? v : 0;
}

export function validateCPF(cpf: string): boolean {
  const clean = cpf.replace(/\D/g, '');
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
  const clean = cnpj.replace(/\D/g, '');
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
  const digits = clean.replace(/\D/g, '');
  if (/^\d{11}$/.test(digits) && !clean.startsWith('+') && clean.length <= 14) {
    if (validateCPF(digits)) return { type: 'CPF', valid: true };
    // Se não é CPF válido mas tem 11 dígitos, pode ser celular com DDD (ex: 11988887777)
    if (/^[1-9]{2}9\d{8}$/.test(digits)) return { type: 'Telefone', valid: true };
    return { type: 'CPF', valid: false };
  }
  if (/^\d{14}$/.test(digits) && clean.length <= 18) {
    return { type: 'CNPJ', valid: validateCNPJ(digits) };
  }
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
    return { type: 'E-mail', valid: true };
  }
  if (/^\+?\d{10,13}$/.test(digits) && digits.length >= 10) {
    return { type: 'Telefone', valid: true };
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) {
    return { type: 'Aleatória', valid: true };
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
    } else if (digits.length >= 12 && !cleanKey.startsWith('+')) {
      cleanKey = '+' + digits;
    }
  } else if (keyDetection.type === 'E-mail') {
    cleanKey = cleanKey.toLowerCase().trim();
  }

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
  if (s.includes('wa.me/') || s.startsWith('https://api.whatsapp.com/')) return 'whatsapp';
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//i.test(s) || /^(https?:\/\/|www\.)/i.test(s)) return 'url';
  return 'text';
}

export interface ParsedPayloadFields {
  type: QRProtocolType;
  fields: Record<string, string>;
}

export function parseEmvTlv(str: string): Record<string, string> {
  const result: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= str.length) {
    const id = str.slice(i, i + 2);
    const len = parseInt(str.slice(i + 2, i + 4), 10);
    if (isNaN(len) || i + 4 + len > str.length) break;
    result[id] = str.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return result;
}

/**
 * Faz o parse reverso de qualquer payload lido no Scanner ou Histórico
 * para preencher todos os campos do Gerador sem perder dados.
 */
export function parseScannedPayloadToFields(payload: string): ParsedPayloadFields {
  const type = detectPayloadType(payload);
  const s = payload.trim();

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
    const summaryMatch = s.match(/SUMMARY:([^\r\n]+)/i);
    const descMatch = s.match(/DESCRIPTION:([^\r\n]+)/i);
    const locMatch = s.match(/LOCATION:([^\r\n]+)/i);
    const dtStartMatch = s.match(/DTSTART(?:;[^:]+)?:([^\r\n]+)/i);
    const dtEndMatch = s.match(/DTEND(?:;[^:]+)?:([^\r\n]+)/i);

    const formatIcalDate = (raw?: string) => {
      if (!raw) return '';
      const clean = raw.trim().replace(/Z$/, '');
      if (clean.length === 8) {
        return `${clean.slice(0, 4)}-${clean.slice(4, 6)}-${clean.slice(6, 8)}T09:00`;
      }
      if (clean.length >= 15 && clean.includes('T')) {
        const parts = clean.split('T');
        const d = parts[0];
        const t = parts[1];
        return `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}T${t.slice(0, 2)}:${t.slice(2, 4)}`;
      }
      return raw;
    };

    return {
      type: 'event',
      fields: {
        ev_title: summaryMatch ? summaryMatch[1].trim() : '',
        ev_desc: descMatch ? descMatch[1].trim() : '',
        ev_loc: locMatch ? locMatch[1].trim() : '',
        ev_start: formatIcalDate(dtStartMatch ? dtStartMatch[1] : ''),
        ev_end: formatIcalDate(dtEndMatch ? dtEndMatch[1] : ''),
        ev_allday: s.includes('VALUE=DATE:') ? 'true' : 'false',
      },
    };
  }

  if (type === 'whatsapp') {
    const num = s.replace(/^https?:\/\/(wa\.me|api\.whatsapp\.com\/send\?phone=)\/?/i, '').split(/[?&]/)[0].replace(/\D/g, '');
    const msgMatch = s.match(/[?&]text=([^&]+)/);
    return {
      type: 'whatsapp',
      fields: {
        wa_numbers: num,
        wa_message: msgMatch ? decodeURIComponent(msgMatch[1]) : '',
      },
    };
  }

  if (type === 'wifi') {
    const ssidMatch = s.match(/S:((?:\\;|[^;])+)/i);
    const passMatch = s.match(/P:((?:\\;|[^;])+)/i);
    const encMatch = s.match(/T:([^;]+)/i);
    const hidMatch = s.match(/H:(true|false)/i);
    const unesc = (v?: string) => (v ? v.replace(/\\([;:,\\"])/g, '$1') : '');
    return {
      type: 'wifi',
      fields: {
        wifi_ssid: unesc(ssidMatch?.[1]),
        wifi_pw: unesc(passMatch?.[1]),
        wifi_enc: encMatch?.[1] || 'WPA',
        wifi_hidden: hidMatch?.[1] === 'true' ? 'true' : 'false',
      },
    };
  }

  if (type === 'vcard') {
    const fnMatch = s.match(/FN:(.+)/i);
    const nMatch = s.match(/\nN:([^;\r\n]*);([^;\r\n]*)/i);
    const telMatch = s.match(/TEL[^:]*:(?:tel:)?([^\r\n]+)/i);
    const emailMatch = s.match(/EMAIL[^:]*:([^\r\n]+)/i);
    const orgMatch = s.match(/ORG:([^\r\n]+)/i);
    const titleMatch = s.match(/TITLE:([^\r\n]+)/i);
    const urlMatch = s.match(/URL:([^\r\n]+)/i);

    let firstName = nMatch?.[2]?.trim() || '';
    let lastName = nMatch?.[1]?.trim() || '';
    if (!firstName && fnMatch?.[1]) {
      const parts = fnMatch[1].trim().split(' ');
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
        vc_org: orgMatch?.[1]?.trim() || '',
        vc_title: titleMatch?.[1]?.trim() || '',
        vc_url: urlMatch?.[1]?.trim() || '',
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
        email_list: to,
        email_subject: subMatch ? decodeURIComponent(subMatch[1]) : '',
        email_body: bodyMatch ? decodeURIComponent(bodyMatch[1]) : '',
      },
    };
  }

  if (type === 'sms') {
    const num = s.replace(/^sms(to)?:\+?/i, '').split('?')[0];
    const bodyMatch = s.match(/[?&]body=([^&]+)/i);
    return {
      type: 'sms',
      fields: {
        sms_numbers: num,
        sms_msg: bodyMatch ? decodeURIComponent(bodyMatch[1]) : '',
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
      .replace(/"/g, '&quot;');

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
      accent: contact.accentColor || '#25D366',
      qrBoxBg: '#FFFFFF',
      borderCol: '#0C0C0C',
    },
    'executive-dark': {
      bg: '#0E0E11',
      fg: '#F4F4EF',
      muted: '#A1A1AA',
      accent: contact.accentColor || '#32BCAD',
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
  const qrViewBox = vbMatch ? vbMatch[1] : '0 0 330 330';
  const innerSvgContent = qrSvgInner
    .replace(/^[\s\S]*?<svg[^>]*>/i, '')
    .replace(/<\/svg>\s*$/i, '');

  const qrSize = 370;
  const qrX = bleed + cardW - qrSize - 64;
  const qrY = bleed + Math.round((cardH - qrSize) / 2) - 14;

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}">`
  );
  parts.push(`<title>Cartão de Visita - ${escXml(contact.fullName)}</title>`);

  if (includeCropMarks) {
    parts.push(`<rect width="${totalW}" height="${totalH}" fill="#E4E4E7"/>`);
  }

  // Fundo do Cartão
  parts.push(
    `<rect x="${bleed}" y="${bleed}" width="${cardW}" height="${cardH}" fill="${t.bg}" stroke="${t.borderCol}" stroke-width="4"/>`
  );

  // Barra superior de destaque Neo-Brutalista
  parts.push(`<rect x="${bleed}" y="${bleed}" width="${cardW}" height="18" fill="${t.accent}"/>`);

  // Coluna Esquerda: Identidade & Contato
  const leftX = bleed + 68;
  if (contact.company) {
    parts.push(
      `<text x="${leftX}" y="${bleed + 92}" fill="${t.accent === '#0C0C0C' ? t.fg : t.accent}" font-family="'JetBrains Mono', monospace" font-weight="800" font-size="22" letter-spacing="2px">${escXml(
        contact.company.toUpperCase()
      )}</text>`
    );
  }

  parts.push(
    `<text x="${leftX}" y="${bleed + 185}" fill="${t.fg}" font-family="'Archivo Black', 'Plus Jakarta Sans', sans-serif" font-weight="900" font-size="46" letter-spacing="-0.5px">${escXml(
      contact.fullName || 'SEU NOME'
    )}</text>`
  );

  if (contact.jobTitle) {
    parts.push(
      `<text x="${leftX}" y="${bleed + 232}" fill="${t.muted}" font-family="'Plus Jakarta Sans', sans-serif" font-weight="700" font-size="25">${escXml(
        contact.jobTitle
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
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.fg}" font-family="'JetBrains Mono', monospace" font-weight="700" font-size="23">TEL · ${escXml(
        formatPhone(contact.phone)
      )}</text>`
    );
    infoY += 50;
  }
  if (contact.email) {
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.fg}" font-family="'JetBrains Mono', monospace" font-weight="600" font-size="21">${escXml(
        contact.email
      )}</text>`
    );
    infoY += 48;
  }
  if (contact.website) {
    parts.push(
      `<text x="${leftX}" y="${infoY}" fill="${t.muted}" font-family="'JetBrains Mono', monospace" font-weight="600" font-size="20">${escXml(
        contact.website.replace(/^https?:\/\//i, '')
      )}</text>`
    );
  }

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

  // Legenda abaixo do QR Code
  const ctaLabel =
    contact.qrTarget === 'whatsapp' ? 'CHAME NO WHATSAPP' : 'SALVAR CONTATO NA AGENDA';
  parts.push(
    `<rect x="${qrX}" y="${qrY + qrSize + 18}" width="${qrSize}" height="42" fill="${t.accent}" stroke="#0C0C0C" stroke-width="3"/>`
  );
  parts.push(
    `<text x="${qrX + qrSize / 2}" y="${qrY + qrSize + 46}" fill="#0C0C0C" font-family="'JetBrains Mono', monospace" font-weight="800" font-size="18" text-anchor="middle" letter-spacing="1px">${ctaLabel}</text>`
  );

  // Marcas de Corte Profissionais (Crop Marks 90x50mm)
  if (includeCropMarks) {
    const mLen = 22;
    const cCol = '#0C0C0C';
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
      `<text x="${bleed}" y="${bleed - 10}" fill="#52525B" font-family="monospace" font-size="13">FORMATO FINAL: 90x50mm · 300 DPI · SANGRIA + MARCAS DE CORTE</text>`
    );
    void mLen;
  }

  parts.push('</svg>');
  return parts.join('');
}

/**
 * Sanitiza uma célula CSV contra OWASP Formula Injection (CWE-1236)
 * prefixando caracteres de fórmula (=, +, -, @, \t, \r) com apóstrofo (')
 * e aplicando escape RFC 4180 de aspas duplas.
 */
export function sanitizeCsvCell(val: string | number | null | undefined): string {
  const str = String(val ?? '');
  const safeFormula = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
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
    const isoDate = new Date(item.timestamp).toISOString();
    return [item.id, isoDate, item.source, item.type, item.label, item.payload]
      .map(sanitizeCsvCell)
      .join(';');
  });
  return '\uFEFF' + [header, ...rows].join('\r\n');
}
