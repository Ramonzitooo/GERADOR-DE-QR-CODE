/**
 * Motor Vetorial ISO 18004 Nativo (100% Autônomo & Offline)
 * Suporta níveis de correção L, M, Q, H, versões 1 a 20, UTF-8 completo,
 * customização de módulos (quadrado, arredondado, pontos), olhos e molduras com CTA.
 */

export type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H';
export type QREncodingMode = 'numeric' | 'alphanumeric' | 'byte';
export type ModuleStyle = 'square' | 'rounded' | 'dots' | 'diamond' | 'classy';
export type EyeStyle = 'square' | 'rounded' | 'circle';
export type FrameStyle = 'none' | 'badge-bottom' | 'badge-top' | 'brutalist-card' | 'minimal-card';

export interface QRMatrix {
  modules: boolean[][];
  size: number;
  version: number;
  ecl: ErrorCorrectionLevel;
  encodingMode: QREncodingMode;
}

export interface QRRenderOptions {
  width?: number;
  height?: number;
  margin?: number;
  color?: string;
  background?: string;
  transparentBg?: boolean;
  moduleStyle?: ModuleStyle;
  eyeStyle?: EyeStyle;
  eyeColor?: string;
  gradientEnabled?: boolean;
  gradientColor2?: string;
  gradientAngle?: number;
  logoDataUrl?: string | null;
  frameStyle?: FrameStyle;
  frameText?: string;
  ecl?: ErrorCorrectionLevel;
}

const PATTERN_POSITION_TABLE: number[][] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
  [6, 30, 54, 78],
  [6, 30, 56, 82],
  [6, 30, 58, 86],
  [6, 34, 62, 90],
  [6, 28, 50, 72, 94],
  [6, 26, 50, 74, 98],
  [6, 30, 54, 78, 102],
  [6, 28, 54, 80, 106],
  [6, 32, 58, 84, 110],
  [6, 30, 58, 86, 114],
  [6, 34, 62, 90, 118],
  [6, 26, 50, 74, 98, 122],
  [6, 30, 54, 78, 102, 126],
  [6, 26, 52, 78, 104, 130],
  [6, 30, 56, 82, 108, 134],
  [6, 34, 60, 86, 112, 138],
  [6, 30, 58, 86, 114, 142],
  [6, 34, 62, 90, 118, 146],
  [6, 30, 54, 78, 102, 126, 150],
  [6, 24, 50, 76, 102, 128, 154],
  [6, 28, 54, 80, 106, 132, 158],
  [6, 32, 58, 84, 110, 136, 162],
  [6, 26, 54, 82, 110, 138, 166],
  [6, 30, 58, 86, 114, 142, 170],
];

const G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
const G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
const G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

const EXP_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let i = 0; i < 256; i++) {
    t[i] = i < 8 ? 1 << i : t[i - 4] ^ t[i - 5] ^ t[i - 6] ^ t[i - 8];
  }
  return t;
})();

const LOG_TABLE: number[] = (() => {
  const t = new Array<number>(256).fill(0);
  for (let i = 0; i < 255; i++) {
    t[EXP_TABLE[i]] = i;
  }
  return t;
})();

function glog(n: number): number {
  if (n < 1) throw new Error(`glog(${n})`);
  return LOG_TABLE[n];
}

function gexp(n: number): number {
  let v = n;
  while (v < 0) v += 255;
  while (v >= 256) v -= 255;
  return EXP_TABLE[v];
}

class QRPolynomial {
  num: number[];

  constructor(num: number[], shift: number) {
    let offset = 0;
    while (offset < num.length && num[offset] === 0) offset++;
    this.num = [];
    for (let i = 0; i < num.length - offset + shift; i++) {
      this.num[i] = i < num.length - offset ? num[i + offset] : 0;
    }
  }

  get(index: number): number {
    return this.num[index];
  }

  getLength(): number {
    return this.num.length;
  }

  multiply(e: QRPolynomial): QRPolynomial {
    const num = new Array<number>(this.getLength() + e.getLength() - 1).fill(0);
    for (let i = 0; i < this.getLength(); i++) {
      for (let j = 0; j < e.getLength(); j++) {
        num[i + j] ^= gexp(glog(this.get(i)) + glog(e.get(j)));
      }
    }
    return new QRPolynomial(num, 0);
  }

  mod(e: QRPolynomial): QRPolynomial {
    if (this.getLength() - e.getLength() < 0) return this;
    const ratio = glog(this.get(0)) - glog(e.get(0));
    const num = [...this.num];
    for (let i = 0; i < e.getLength(); i++) {
      num[i] ^= gexp(glog(e.get(i)) + ratio);
    }
    return new QRPolynomial(num, 0).mod(e);
  }
}

class QRBitBuffer {
  buffer: number[] = [];
  length = 0;

  get(index: number): boolean {
    const bufIndex = Math.floor(index / 8);
    return ((this.buffer[bufIndex] >>> (7 - (index % 8))) & 1) === 1;
  }

  put(num: number, length: number): void {
    for (let i = 0; i < length; i++) {
      this.putBit(((num >>> (length - i - 1)) & 1) === 1);
    }
  }

  getLengthInBits(): number {
    return this.length;
  }

  putBit(bit: boolean): void {
    const bufIndex = Math.floor(this.length / 8);
    if (this.buffer.length <= bufIndex) this.buffer.push(0);
    if (bit) this.buffer[bufIndex] |= 0x80 >>> (this.length % 8);
    this.length++;
  }
}

function getBCHDigit(data: number): number {
  let digit = 0;
  let d = data;
  while (d !== 0) {
    digit++;
    d >>>= 1;
  }
  return digit;
}

function getBCHTypeInfo(data: number): number {
  let d = data << 10;
  while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
    d ^= G15 << (getBCHDigit(d) - getBCHDigit(G15));
  }
  return ((data << 10) | d) ^ G15_MASK;
}

function getBCHTypeNumber(data: number): number {
  let d = data << 12;
  while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
    d ^= G18 << (getBCHDigit(d) - getBCHDigit(G18));
  }
  return (data << 12) | d;
}

function getMask(maskPattern: number, i: number, j: number): boolean {
  switch (maskPattern) {
    case 0:
      return (i + j) % 2 === 0;
    case 1:
      return i % 2 === 0;
    case 2:
      return j % 3 === 0;
    case 3:
      return (i + j) % 3 === 0;
    case 4:
      return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
    case 5:
      return ((i * j) % 2) + ((i * j) % 3) === 0;
    case 6:
      return (((i * j) % 2) + ((i * j) % 3)) % 2 === 0;
    case 7:
      return (((i * j) % 3) + ((i + j) % 2)) % 2 === 0;
    default:
      return false;
  }
}

function getErrorCorrectPolynomial(errorCorrectLength: number): QRPolynomial {
  let a = new QRPolynomial([1], 0);
  for (let i = 0; i < errorCorrectLength; i++) {
    a = a.multiply(new QRPolynomial([1, gexp(i)], 0));
  }
  return a;
}

function getLostPoint(modules: boolean[][], moduleCount: number): number {
  let lostPoint = 0;
  for (let r = 0; r < moduleCount; r++) {
    let rowCount = 0;
    let colCount = 0;
    let lastRowDark = false;
    let lastColDark = false;
    for (let c = 0; c < moduleCount; c++) {
      const rowDark = modules[r][c];
      if (c === 0 || rowDark !== lastRowDark) {
        if (rowCount >= 5) lostPoint += 3 + (rowCount - 5);
        rowCount = 1;
        lastRowDark = rowDark;
      } else {
        rowCount++;
      }

      const colDark = modules[c][r];
      if (c === 0 || colDark !== lastColDark) {
        if (colCount >= 5) lostPoint += 3 + (colCount - 5);
        colCount = 1;
        lastColDark = colDark;
      } else {
        colCount++;
      }
    }
    if (rowCount >= 5) lostPoint += 3 + (rowCount - 5);
    if (colCount >= 5) lostPoint += 3 + (colCount - 5);
  }

  for (let r = 0; r < moduleCount - 1; r++) {
    for (let c = 0; c < moduleCount - 1; c++) {
      const count =
        (modules[r][c] ? 1 : 0) +
        (modules[r + 1][c] ? 1 : 0) +
        (modules[r][c + 1] ? 1 : 0) +
        (modules[r + 1][c + 1] ? 1 : 0);
      if (count === 0 || count === 4) lostPoint += 3;
    }
  }

  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount - 6; c++) {
      if (
        modules[r][c] &&
        !modules[r][c + 1] &&
        modules[r][c + 2] &&
        modules[r][c + 3] &&
        modules[r][c + 4] &&
        !modules[r][c + 5] &&
        modules[r][c + 6]
      ) {
        lostPoint += 40;
      }
      if (
        modules[c][r] &&
        !modules[c + 1][r] &&
        modules[c + 2][r] &&
        modules[c + 3][r] &&
        modules[c + 4][r] &&
        !modules[c + 5][r] &&
        modules[c + 6][r]
      ) {
        lostPoint += 40;
      }
    }
  }

  let darkCount = 0;
  for (let r = 0; r < moduleCount; r++) {
    for (let c = 0; c < moduleCount; c++) {
      if (modules[r][c]) darkCount++;
    }
  }
  const ratio = Math.abs((100 * darkCount) / (moduleCount * moduleCount) - 50) / 5;
  lostPoint += Math.floor(ratio) * 10;
  return lostPoint;
}

const RS_BLOCKS: Record<string, number[]> = {
  '1L': [7, 1, 19], '1M': [10, 1, 16], '1Q': [13, 1, 13], '1H': [17, 1, 9],
  '2L': [10, 1, 34], '2M': [16, 1, 28], '2Q': [22, 1, 22], '2H': [28, 1, 16],
  '3L': [15, 1, 55], '3M': [26, 1, 44], '3Q': [18, 2, 17], '3H': [22, 2, 13],
  '4L': [20, 1, 80], '4M': [18, 2, 32], '4Q': [26, 2, 24], '4H': [16, 4, 9],
  '5L': [26, 1, 108], '5M': [24, 2, 43], '5Q': [18, 2, 15, 2, 16], '5H': [22, 2, 11, 2, 12],
  '6L': [18, 2, 68], '6M': [16, 4, 27], '6Q': [24, 4, 19], '6H': [28, 4, 15],
  '7L': [20, 2, 78], '7M': [18, 4, 31], '7Q': [18, 2, 14, 4, 15], '7H': [26, 4, 13, 1, 14],
  '8L': [24, 2, 97], '8M': [22, 2, 38, 2, 39], '8Q': [22, 4, 18, 2, 19], '8H': [26, 4, 14, 2, 15],
  '9L': [30, 2, 116], '9M': [22, 3, 36, 2, 37], '9Q': [20, 4, 16, 4, 17], '9H': [24, 4, 12, 4, 13],
  '10L': [18, 2, 68, 2, 69], '10M': [26, 4, 43, 1, 44], '10Q': [24, 6, 19, 2, 20], '10H': [28, 6, 15, 2, 16],
  '11L': [20, 4, 81], '11M': [30, 1, 50, 4, 51], '11Q': [28, 4, 22, 4, 23], '11H': [24, 3, 12, 8, 13],
  '12L': [24, 2, 92, 2, 93], '12M': [22, 6, 36, 2, 37], '12Q': [26, 4, 20, 6, 21], '12H': [28, 7, 14, 4, 15],
  '13L': [26, 4, 107], '13M': [22, 8, 37, 1, 38], '13Q': [24, 8, 20, 4, 21], '13H': [22, 12, 11, 4, 12],
  '14L': [30, 3, 115, 1, 116], '14M': [24, 4, 40, 5, 41], '14Q': [20, 11, 16, 5, 17], '14H': [24, 11, 12, 5, 13],
  '15L': [22, 5, 87, 1, 88], '15M': [24, 5, 41, 5, 42], '15Q': [30, 5, 24, 7, 25], '15H': [24, 11, 12, 7, 13],
  '16L': [24, 5, 98, 1, 99], '16M': [28, 7, 45, 3, 46], '16Q': [24, 15, 19, 2, 20], '16H': [30, 3, 15, 13, 16],
  '17L': [28, 1, 107, 5, 108], '17M': [28, 10, 46, 1, 47], '17Q': [28, 1, 22, 15, 23], '17H': [28, 2, 14, 17, 15],
  '18L': [30, 5, 120, 1, 121], '18M': [26, 9, 43, 4, 44], '18Q': [28, 17, 22, 1, 23], '18H': [28, 2, 14, 19, 15],
  '19L': [28, 3, 113, 4, 114], '19M': [26, 3, 44, 11, 45], '19Q': [26, 17, 21, 4, 22], '19H': [26, 9, 13, 16, 14],
  '20L': [28, 3, 107, 5, 108], '20M': [26, 3, 41, 13, 42], '20Q': [30, 15, 24, 5, 25], '20H': [28, 15, 15, 10, 16],
};

export function utf8Encode(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff) {
      if (i + 1 < text.length) {
        const next = text.charCodeAt(i + 1);
        if (next >= 0xdc00 && next <= 0xdfff) {
          i++;
          const full = ((code - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
          bytes.push(
            0xf0 | (full >> 18),
            0x80 | ((full >> 12) & 0x3f),
            0x80 | ((full >> 6) & 0x3f),
            0x80 | (full & 0x3f)
          );
          continue;
        }
      }
      // Surrogate alto desemparelhado -> U+FFFD (EF BF BD)
      bytes.push(0xef, 0xbf, 0xbd);
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      // Surrogate baixo desemparelhado -> U+FFFD (EF BF BD)
      bytes.push(0xef, 0xbf, 0xbd);
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return bytes;
}

const ALPHANUMERIC_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';

export function detectOptimalEncodingMode(text: string): QREncodingMode {
  if (text.length > 0 && /^\d+$/.test(text)) {
    return 'numeric';
  }
  if (text.length > 0) {
    let isAlnum = true;
    for (let i = 0; i < text.length; i++) {
      if (ALPHANUMERIC_CHARSET.indexOf(text[i]) === -1) {
        isAlnum = false;
        break;
      }
    }
    if (isAlnum) return 'alphanumeric';
  }
  return 'byte';
}

function getCharCountIndicatorBits(mode: QREncodingMode, version: number): number {
  if (mode === 'numeric') return version < 10 ? 10 : 12;
  if (mode === 'alphanumeric') return version < 10 ? 9 : 11;
  return version < 10 ? 8 : 16;
}

export function makeQR(text: string, eclInput: ErrorCorrectionLevel = 'M'): QRMatrix {
  const ecl = (eclInput || 'M').toUpperCase() as ErrorCorrectionLevel;
  const encodingMode = detectOptimalEncodingMode(text);
  const bytes = encodingMode === 'byte' ? utf8Encode(text) : [];

  const dataBits =
    encodingMode === 'numeric'
      ? Math.floor(text.length / 3) * 10 + (text.length % 3 === 2 ? 7 : text.length % 3 === 1 ? 4 : 0)
      : encodingMode === 'alphanumeric'
        ? Math.floor(text.length / 2) * 11 + (text.length % 2 === 1 ? 6 : 0)
        : bytes.length * 8;

  let version = 1;
  for (version = 1; version <= 20; version++) {
    const raw = RS_BLOCKS[version + ecl];
    if (!raw) continue;
    const totalData = raw[1] * raw[2] + (raw[3] ? raw[3] * raw[4] : 0);
    const countBits = getCharCountIndicatorBits(encodingMode, version);
    if (dataBits + 4 + countBits <= totalData * 8) break;
  }
  if (version > 20) {
    throw new Error('Conteúdo excede a capacidade máxima do QR Code para o nível de redundância selecionado.');
  }

  const raw = RS_BLOCKS[version + ecl];
  const ecPerBlock = raw[0];
  const count1 = raw[1];
  const dc1 = raw[2];
  const count2 = raw[3] || 0;
  const dc2 = raw[4] || 0;
  const totalDataBytes = count1 * dc1 + count2 * dc2;

  const moduleCount = version * 4 + 17;
  const buf = new QRBitBuffer();
  const countBits = getCharCountIndicatorBits(encodingMode, version);

  if (encodingMode === 'numeric') {
    buf.put(0b0001, 4);
    buf.put(text.length, countBits);
    for (let i = 0; i < text.length; i += 3) {
      const rem = text.length - i;
      if (rem >= 3) {
        buf.put(parseInt(text.slice(i, i + 3), 10), 10);
      } else if (rem === 2) {
        buf.put(parseInt(text.slice(i, i + 2), 10), 7);
      } else {
        buf.put(parseInt(text[i], 10), 4);
      }
    }
  } else if (encodingMode === 'alphanumeric') {
    buf.put(0b0010, 4);
    buf.put(text.length, countBits);
    for (let i = 0; i < text.length; i += 2) {
      const a = ALPHANUMERIC_CHARSET.indexOf(text[i]);
      if (i + 1 < text.length) {
        const b = ALPHANUMERIC_CHARSET.indexOf(text[i + 1]);
        buf.put(a * 45 + b, 11);
      } else {
        buf.put(a, 6);
      }
    }
  } else {
    buf.put(0b0100, 4);
    buf.put(bytes.length, countBits);
    for (let i = 0; i < bytes.length; i++) buf.put(bytes[i], 8);
  }

  const totalDataBits = totalDataBytes * 8;
  const terminatorLen = Math.min(4, totalDataBits - buf.getLengthInBits());
  if (terminatorLen > 0) buf.put(0, terminatorLen);
  while (buf.getLengthInBits() % 8 !== 0) buf.putBit(false);
  const pad = [0xec, 0x11];
  let pi = 0;
  while (buf.getLengthInBits() < totalDataBits) {
    buf.put(pad[pi], 8);
    pi = (pi + 1) % 2;
  }

  const allData: number[][] = [];
  const allEC: number[][] = [];
  const poly = getErrorCorrectPolynomial(ecPerBlock);
  let offset = 0;

  for (let b = 0; b < count1; b++) {
    const blockData: number[] = [];
    for (let i = 0; i < dc1; i++) blockData.push(buf.buffer[offset++] || 0);
    allData.push(blockData);
    const mp = new QRPolynomial(blockData, ecPerBlock);
    const remainder = mp.mod(poly);
    const ec: number[] = [];
    const padZero = ecPerBlock - remainder.getLength();
    for (let i = 0; i < ecPerBlock; i++) {
      ec.push(i < padZero ? 0 : remainder.get(i - padZero) || 0);
    }
    allEC.push(ec);
  }

  for (let b = 0; b < count2; b++) {
    const blockData: number[] = [];
    for (let i = 0; i < dc2; i++) blockData.push(buf.buffer[offset++] || 0);
    allData.push(blockData);
    const mp = new QRPolynomial(blockData, ecPerBlock);
    const remainder = mp.mod(poly);
    const ec: number[] = [];
    const padZero = ecPerBlock - remainder.getLength();
    for (let i = 0; i < ecPerBlock; i++) {
      ec.push(i < padZero ? 0 : remainder.get(i - padZero) || 0);
    }
    allEC.push(ec);
  }

  const finalBytes: number[] = [];
  let maxDataLen = 0;
  for (let i = 0; i < allData.length; i++) {
    if (allData[i].length > maxDataLen) maxDataLen = allData[i].length;
  }
  for (let i = 0; i < maxDataLen; i++) {
    for (let bl = 0; bl < allData.length; bl++) {
      if (i < allData[bl].length) finalBytes.push(allData[bl][i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (let bl = 0; bl < allEC.length; bl++) finalBytes.push(allEC[bl][i]);
  }

  const modules: boolean[][] = [];
  const isFunction: boolean[][] = [];
  for (let r = 0; r < moduleCount; r++) {
    modules[r] = new Array<boolean>(moduleCount).fill(false);
    isFunction[r] = new Array<boolean>(moduleCount).fill(false);
  }

  function setFunction(r: number, c: number, v: boolean) {
    modules[r][c] = v;
    isFunction[r][c] = true;
  }

  function drawFinder(row: number, col: number) {
    for (let r = -4; r <= 4; r++) {
      for (let c = -4; c <= 4; c++) {
        const nr = row + r;
        const nc = col + c;
        if (nr < 0 || nr >= moduleCount || nc < 0 || nc >= moduleCount) continue;
        const isBorder = r === -4 || r === 4 || c === -4 || c === 4;
        const isOuterDark =
          r >= -3 && r <= 3 && c >= -3 && c <= 3 && (r === -3 || r === 3 || c === -3 || c === 3);
        const isCenter = r >= -1 && r <= 1 && c >= -1 && c <= 1;
        if (isBorder) setFunction(nr, nc, false);
        else if (isOuterDark || isCenter) setFunction(nr, nc, true);
        else setFunction(nr, nc, false);
      }
    }
  }

  drawFinder(3, 3);
  drawFinder(moduleCount - 4, 3);
  drawFinder(3, moduleCount - 4);

  const alignPos = PATTERN_POSITION_TABLE[version - 1] || [];
  for (let ai = 0; ai < alignPos.length; ai++) {
    for (let aj = 0; aj < alignPos.length; aj++) {
      const ar = alignPos[ai];
      const ac = alignPos[aj];
      if (!isFunction[ar][ac]) {
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            setFunction(ar + dy, ac + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
          }
        }
      }
    }
  }

  for (let i = 0; i < moduleCount; i++) {
    if (!isFunction[6][i]) setFunction(6, i, i % 2 === 0);
    if (!isFunction[i][6]) setFunction(i, 6, i % 2 === 0);
  }

  // Dark Module per ISO 18004: row (moduleCount - 8), col 8
  setFunction(moduleCount - 8, 8, true);

  const fmtReserve: [number, number][] = [
    [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8], [7, 8], [8, 8],
    [8, 7], [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  ];
  for (let i = 0; i < fmtReserve.length; i++) {
    setFunction(fmtReserve[i][0], fmtReserve[i][1], false);
  }
  for (let i = 0; i < 8; i++) {
    setFunction(moduleCount - 1 - i, 8, false);
    setFunction(8, moduleCount - 1 - i, false);
  }

  if (version >= 7) {
    const vBits = getBCHTypeNumber(version);
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >> i) & 1) === 1;
      const r = Math.floor(i / 3);
      const c = moduleCount - 11 + (i % 3);
      setFunction(r, c, bit);
      setFunction(c, r, bit);
    }
  }

  let bitIdx = 0;
  const totalBits = finalBytes.length * 8;
  let goUp = true;
  for (let col = moduleCount - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let row2 = 0; row2 < moduleCount; row2++) {
      const r2 = goUp ? moduleCount - 1 - row2 : row2;
      for (let cc = 0; cc < 2; cc++) {
        const c2 = col - cc;
        if (!isFunction[r2][c2]) {
          const bit =
            bitIdx < totalBits
              ? ((finalBytes[Math.floor(bitIdx / 8)] >>> (7 - (bitIdx % 8))) & 1) === 1
              : false;
          modules[r2][c2] = bit;
          bitIdx++;
        }
      }
    }
    goUp = !goUp;
  }

  const eclBitsMap: Record<ErrorCorrectionLevel, number> = { L: 1, M: 0, Q: 3, H: 2 };
  let bestMask = 0;
  let bestScore = Infinity;

  function writeFormatBits(mask: number) {
    const fi = getBCHTypeInfo((eclBitsMap[ecl] << 3) | mask);
    for (let i = 0; i < 15; i++) {
      const isDark = ((fi >> i) & 1) === 1;
      // Vertical format strip (top-left & bottom-left)
      if (i < 6) {
        modules[i][8] = isDark;
      } else if (i < 8) {
        modules[i + 1][8] = isDark;
      } else {
        modules[moduleCount - 15 + i][8] = isDark;
      }
      // Horizontal format strip (top-right & top-left, skipping timing col 6)
      if (i < 8) {
        modules[8][moduleCount - 1 - i] = isDark;
      } else if (i < 9) {
        modules[8][15 - i - 1 + 1] = isDark;
      } else {
        modules[8][15 - i - 1] = isDark;
      }
    }
    modules[moduleCount - 8][8] = true;
  }

  for (let mask = 0; mask < 8; mask++) {
    for (let r3 = 0; r3 < moduleCount; r3++) {
      for (let c3 = 0; c3 < moduleCount; c3++) {
        if (!isFunction[r3][c3] && getMask(mask, r3, c3)) {
          modules[r3][c3] = !modules[r3][c3];
        }
      }
    }
    writeFormatBits(mask);
    const score = getLostPoint(modules, moduleCount);
    if (score < bestScore) {
      bestScore = score;
      bestMask = mask;
    }
    for (let r3 = 0; r3 < moduleCount; r3++) {
      for (let c3 = 0; c3 < moduleCount; c3++) {
        if (!isFunction[r3][c3] && getMask(mask, r3, c3)) {
          modules[r3][c3] = !modules[r3][c3];
        }
      }
    }
  }

  for (let r3 = 0; r3 < moduleCount; r3++) {
    for (let c3 = 0; c3 < moduleCount; c3++) {
      if (!isFunction[r3][c3] && getMask(bestMask, r3, c3)) {
        modules[r3][c3] = !modules[r3][c3];
      }
    }
  }
  writeFormatBits(bestMask);

  return { modules, size: moduleCount, version, ecl, encodingMode };
}

export function isFinderPattern(r: number, c: number, size: number): boolean {
  if (r < 7 && c < 7) return true;
  if (r < 7 && c >= size - 7) return true;
  if (r >= size - 7 && c < 7) return true;
  return false;
}

export interface QRMatrixIntegrityResult {
  valid: boolean;
  reason?: string;
  version?: number;
  size?: number;
  ecl?: ErrorCorrectionLevel;
}

export function validateQrMatrixIntegrity(qrData: QRMatrix | null | undefined): QRMatrixIntegrityResult {
  if (!qrData || !qrData.modules || !qrData.size) {
    return { valid: false, reason: 'Matriz ausente' };
  }
  const { modules, size } = qrData;
  if (size < 21 || (size - 17) % 4 !== 0) {
    return { valid: false, reason: 'Dimensão ISO inválida' };
  }
  if (!modules[size - 8]?.[8]) {
    return { valid: false, reason: 'Dark Module ausente' };
  }
  if (!modules[3]?.[3] || !modules[3]?.[size - 4] || !modules[size - 4]?.[3]) {
    return { valid: false, reason: 'Finder Patterns corrompidos' };
  }
  for (let i = 0; i < 8; i++) {
    if (
      modules[7]?.[i] ||
      modules[i]?.[7] ||
      modules[7]?.[size - 1 - i] ||
      modules[i]?.[size - 8] ||
      modules[size - 8]?.[i] ||
      modules[size - 1 - i]?.[7]
    ) {
      return { valid: false, reason: 'Separador de Finder Pattern violado' };
    }
  }
  return {
    valid: true,
    version: qrData.version || (size - 17) / 4,
    size,
    ecl: qrData.ecl || 'M',
  };
}

export function escapeXml(s: string): string {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isValidHexColor(col: string | undefined | null): boolean {
  return typeof col === 'string' && /^#[0-9a-f]{3,8}$/i.test(col.trim());
}

function safeHexColor(col: string | undefined | null, fallback: string): string {
  return isValidHexColor(col) ? col!.trim() : fallback;
}

const SAFE_LOGO_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i;

export function isValidLogoDataUrl(url: string | undefined | null): boolean {
  return typeof url === 'string' && SAFE_LOGO_DATA_URL_RE.test(url.trim());
}

const FORBIDDEN_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
  'animate',
  'animatemotion',
  'animatetransform',
  'set',
  'style',
  'a',
  'form',
  'input',
  'button',
  'textarea',
  'link',
  'meta',
  'base',
]);

function isUnsafeInlineStyle(styleValue: string): boolean {
  const norm = String(styleValue || '')
    .replace(/[\u0000-\u0020\u007F]+/g, '')
    .toLowerCase();
  return (
    norm.includes('\\') ||
    norm.includes('url(') ||
    norm.includes('@import') ||
    norm.includes('expression(') ||
    norm.includes('javascript:') ||
    norm.includes('vbscript:') ||
    norm.includes('data:') ||
    norm.includes('-moz-binding') ||
    norm.includes('behavior:')
  );
}

export function sanitizeSvg(svg: string): string {
  if (!svg) return '';
  let cleaned = String(svg)
    .replace(
      /<(script|foreignObject|iframe|object|embed|audio|video|animate|animateMotion|animateTransform|set|style|a|form|input|button|textarea|link|meta|base)\b[^>]*>[\s\S]*?<\/\1>/gi,
      ''
    )
    .replace(
      /<(script|foreignObject|iframe|object|embed|audio|video|animate|animateMotion|animateTransform|set|style|a|form|input|button|textarea|link|meta|base)\b[^>]*\/?>/gi,
      ''
    )
    .replace(
      /\s+(?:on[a-z0-9_-]+|formaction|action|srcdoc|xlink:actuate)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
      ''
    )
    .replace(/\s+src\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(
      /\s+style\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
      (fullMatch, dq?: string, sq?: string, bare?: string) => {
        const val = dq ?? sq ?? bare ?? '';
        return isUnsafeInlineStyle(val) ? '' : fullMatch;
      }
    )
    .replace(/<([a-zA-Z0-9:_-]+)\b([^>]*?)(\/?)>/g, (tagMatch, rawTag: string, attrs: string, selfClose: string) => {
      const lowerTag = rawTag.toLowerCase().split(':').pop() || '';
      if (FORBIDDEN_SVG_TAGS.has(lowerTag)) return '';
      const safeAttrs = attrs.replace(
        /\s+(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi,
        (attrMatch, dq?: string, sq?: string, bare?: string) => {
          const val = (dq ?? sq ?? bare ?? '').trim();
          if (lowerTag === 'use') {
            return val.startsWith('#') ? attrMatch : '';
          }
          if (val.startsWith('#') || SAFE_LOGO_DATA_URL_RE.test(val)) {
            return attrMatch;
          }
          return '';
        }
      );
      return `<${rawTag}${safeAttrs}${selfClose}>`;
    })
    .replace(/(?:javascript|vbscript)\s*:|data\s*:\s*text\/html/gi, '');

  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(cleaned, 'image/svg+xml');
      if (doc.querySelector('parsererror')) return '';

      Array.from(doc.getElementsByTagName('*')).forEach((el) => {
        const tag = (el.localName || el.tagName || '').toLowerCase();
        if (FORBIDDEN_SVG_TAGS.has(tag)) {
          el.remove();
          return;
        }
        Array.from(el.attributes).forEach((attr) => {
          const name = attr.name.toLowerCase();
          const val = attr.value.trim();
          const valNorm = val.replace(/[\u0000-\u0020\u007F]+/g, '').toLowerCase();

          if (
            name.startsWith('on') ||
            name === 'formaction' ||
            name === 'action' ||
            name === 'srcdoc' ||
            name === 'src' ||
            name === 'xlink:actuate' ||
            valNorm.includes('javascript:') ||
            valNorm.includes('vbscript:') ||
            valNorm.includes('data:text/html')
          ) {
            el.removeAttribute(attr.name);
            return;
          }

          if (name === 'style' && isUnsafeInlineStyle(val)) {
            el.removeAttribute(attr.name);
            return;
          }

          if (name === 'href' || name === 'xlink:href') {
            if (tag === 'use') {
              if (!val.startsWith('#')) el.removeAttribute(attr.name);
            } else if (!val.startsWith('#') && !SAFE_LOGO_DATA_URL_RE.test(val)) {
              el.removeAttribute(attr.name);
            }
          }
        });
      });
      cleaned = new XMLSerializer().serializeToString(doc.documentElement);
    } catch {
      return '';
    }
  }
  return cleaned;
}

export function getRelativeLuminance(hexColor: string): number {
  let hex = (hexColor || '#000000').replace('#', '').trim();
  if (hex.length === 3) {
    hex = hex
      .split('')
      .map((c) => c + c)
      .join('');
  }
  if (hex.length !== 6) return 0;
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;
  const [R, G, B] = [r, g, b].map((v) =>
    v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
  );
  return R * 0.2126 + G * 0.7152 + B * 0.0722;
}

export function calculateContrastRatio(fgHex: string, bgHex: string, transparentBg = false): number {
  const l1 = getRelativeLuminance(fgHex);
  const l2 = transparentBg ? 1.0 : getRelativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function isProtectedFunctionModule(r: number, c: number, size: number, version: number): boolean {
  // Finder Patterns + Separators (8x8 corners) + Format Info strips (row 8 / col 8)
  if (r <= 8 && c <= 8) return true;
  if (r <= 8 && c >= size - 8) return true;
  if (r >= size - 8 && c <= 8) return true;
  // Timing Patterns (row 6 / col 6)
  if (r === 6 || c === 6) return true;
  // Version Info blocks (V7+)
  if (version >= 7) {
    if (r < 6 && c >= size - 11 && c < size - 8) return true;
    if (c < 6 && r >= size - 11 && r < size - 8) return true;
  }
  // Alignment Patterns (5x5 around centers)
  const alignPos = PATTERN_POSITION_TABLE[version - 1] || [];
  for (let ai = 0; ai < alignPos.length; ai++) {
    for (let aj = 0; aj < alignPos.length; aj++) {
      const ar = alignPos[ai];
      const ac = alignPos[aj];
      if ((ar < 8 && ac < 8) || (ar < 8 && ac >= size - 8) || (ar >= size - 8 && ac < 8)) {
        continue;
      }
      if (Math.abs(r - ar) <= 2 && Math.abs(c - ac) <= 2) return true;
    }
  }
  return false;
}

export function renderCustomSvg(qrData: QRMatrix, options: QRRenderOptions = {}): string {
  const { modules, size } = qrData;
  const version = qrData.version || Math.max(1, Math.round((size - 17) / 4));
  const margin = options.margin !== undefined ? options.margin : 2;
  const mod = 10;
  const qrUnits = (size + margin * 2) * mod;
  const color = safeHexColor(options.color, '#000000');
  const background = safeHexColor(options.background, '#FFFFFF');
  const transparentBg = !!options.transparentBg;
  const moduleStyle = options.moduleStyle || 'square';
  const eyeStyle = options.eyeStyle || 'square';
  const customEyeColor = isValidHexColor(options.eyeColor) ? options.eyeColor!.trim() : null;
  const hasGradient = Boolean(options.gradientEnabled && isValidHexColor(options.gradientColor2));
  const gradientColor2 = hasGradient ? options.gradientColor2!.trim() : '';
  const gradientAngle =
    typeof options.gradientAngle === 'number' && Number.isFinite(options.gradientAngle)
      ? ((Math.round(options.gradientAngle) % 360) + 360) % 360
      : 45;
  const isSafeLogo = isValidLogoDataUrl(options.logoDataUrl);
  const logoDataUrl = isSafeLogo ? options.logoDataUrl!.trim() : null;
  const frameStyle = options.frameStyle || 'none';
  const frameText = (options.frameText || '').trim();

  let totalWidth = qrUnits;
  let totalHeight = qrUnits;
  let qrOffsetX = 0;
  let qrOffsetY = 0;
  let bannerH = 0;
  let cardPad = 0;

  const hasFrame = frameStyle !== 'none' && frameText.length > 0;

  if (hasFrame) {
    if (frameStyle === 'badge-top') {
      bannerH = Math.round(qrUnits * 0.22);
      totalHeight = qrUnits + bannerH;
      qrOffsetY = bannerH;
    } else if (frameStyle === 'badge-bottom') {
      bannerH = Math.round(qrUnits * 0.22);
      totalHeight = qrUnits + bannerH;
      qrOffsetY = 0;
    } else if (frameStyle === 'brutalist-card') {
      bannerH = Math.round(qrUnits * 0.24);
      cardPad = Math.round(qrUnits * 0.08);
      totalWidth = qrUnits + cardPad * 2;
      totalHeight = qrUnits + cardPad * 2 + bannerH;
      qrOffsetX = cardPad;
      qrOffsetY = cardPad;
    } else if (frameStyle === 'minimal-card') {
      bannerH = Math.round(qrUnits * 0.2);
      cardPad = Math.round(qrUnits * 0.08);
      totalWidth = qrUnits + cardPad * 2;
      totalHeight = qrUnits + cardPad * 2 + bannerH;
      qrOffsetX = cardPad;
      qrOffsetY = cardPad;
    }
  }

  const width = options.width || totalWidth;
  const height =
    options.height || (options.width ? Math.round(options.width * (totalHeight / totalWidth)) : totalHeight);

  const safeText = escapeXml(String(frameText).slice(0, 32));

  const bannerBg = color;
  const bannerTextCol = getRelativeLuminance(bannerBg) > 0.4 ? '#0C0C0C' : '#FFFFFF';

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} ${totalHeight}" width="${width}" height="${height}">`
  );
  parts.push(`<title>QR Code${safeText ? ' - ' + safeText : ''}</title>`);

  const gradId = hasGradient
    ? `qr-grad-${color.slice(1)}-${gradientColor2.slice(1)}-${gradientAngle}`
    : '';
  const moduleFill = hasGradient ? `url(#${gradId})` : color;
  const eyeFill = customEyeColor || moduleFill;

  if (hasGradient) {
    const gx0 = qrOffsetX + margin * mod;
    const gy0 = qrOffsetY + margin * mod;
    const gx1 = gx0 + size * mod;
    const gy1 = gy0 + size * mod;
    let x1 = gx0;
    let y1 = gy0;
    let x2 = gx1;
    let y2 = gy1;
    if (gradientAngle === 0) {
      x1 = gx0; y1 = gy0; x2 = gx1; y2 = gy0;
    } else if (gradientAngle === 45) {
      x1 = gx0; y1 = gy0; x2 = gx1; y2 = gy1;
    } else if (gradientAngle === 90) {
      x1 = gx0; y1 = gy0; x2 = gx0; y2 = gy1;
    } else if (gradientAngle === 135) {
      x1 = gx1; y1 = gy0; x2 = gx0; y2 = gy1;
    } else {
      const rad = (gradientAngle * Math.PI) / 180;
      const gcx = (gx0 + gx1) / 2;
      const gcy = (gy0 + gy1) / 2;
      const halfSpan = (size * mod) / 2;
      x1 = Number((gcx - Math.cos(rad) * halfSpan).toFixed(1));
      y1 = Number((gcy - Math.sin(rad) * halfSpan).toFixed(1));
      x2 = Number((gcx + Math.cos(rad) * halfSpan).toFixed(1));
      y2 = Number((gcy + Math.sin(rad) * halfSpan).toFixed(1));
    }
    parts.push(
      `<defs><linearGradient id="${gradId}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><stop offset="0%" stop-color="${color}"/><stop offset="100%" stop-color="${gradientColor2}"/></linearGradient></defs>`
    );
  }

  if (!transparentBg) {
    if (hasFrame && frameStyle === 'brutalist-card') {
      parts.push(`<rect x="10" y="10" width="${totalWidth - 10}" height="${totalHeight - 10}" fill="#0C0C0C"/>`);
      parts.push(
        `<rect x="0" y="0" width="${totalWidth - 10}" height="${totalHeight - 10}" fill="${background}" stroke="#0C0C0C" stroke-width="6"/>`
      );
    } else if (hasFrame && frameStyle === 'minimal-card') {
      parts.push(
        `<rect width="100%" height="100%" rx="16" ry="16" fill="${background}" stroke="#E2E8F0" stroke-width="3"/>`
      );
    } else {
      parts.push(`<rect width="100%" height="100%" fill="${background}"/>`);
    }
  }

  if (!transparentBg && (frameStyle === 'brutalist-card' || frameStyle === 'minimal-card')) {
    parts.push(`<rect x="${qrOffsetX}" y="${qrOffsetY}" width="${qrUnits}" height="${qrUnits}" fill="${background}"/>`);
  }

  if (hasFrame) {
    const fontSize = Math.round(bannerH * 0.42);
    if (frameStyle === 'badge-top') {
      parts.push(`<rect x="0" y="0" width="${totalWidth}" height="${bannerH}" fill="${bannerBg}"/>`);
      parts.push(
        `<text x="${totalWidth / 2}" y="${bannerH * 0.65}" fill="${bannerTextCol}" font-family="'Archivo Black', 'Space Grotesk', sans-serif" font-weight="900" font-size="${fontSize}" text-anchor="middle" letter-spacing="1px">${safeText}</text>`
      );
    } else if (frameStyle === 'badge-bottom') {
      parts.push(`<rect x="0" y="${qrUnits}" width="${totalWidth}" height="${bannerH}" fill="${bannerBg}"/>`);
      parts.push(
        `<text x="${totalWidth / 2}" y="${qrUnits + bannerH * 0.65}" fill="${bannerTextCol}" font-family="'Archivo Black', 'Space Grotesk', sans-serif" font-weight="900" font-size="${fontSize}" text-anchor="middle" letter-spacing="1px">${safeText}</text>`
      );
    } else if (frameStyle === 'brutalist-card') {
      const bannerY = qrOffsetY + qrUnits + 6;
      const bannerW = totalWidth - 10 - cardPad * 2;
      parts.push(
        `<rect x="${cardPad}" y="${bannerY}" width="${bannerW}" height="${bannerH - 12}" fill="${bannerBg}" stroke="#0C0C0C" stroke-width="3"/>`
      );
      parts.push(
        `<text x="${cardPad + bannerW / 2}" y="${bannerY + (bannerH - 12) * 0.66}" fill="${bannerTextCol}" font-family="'Archivo Black', 'Space Grotesk', sans-serif" font-weight="900" font-size="${fontSize}" text-anchor="middle" letter-spacing="1px">${safeText}</text>`
      );
    } else if (frameStyle === 'minimal-card') {
      const bannerY = qrOffsetY + qrUnits + 4;
      const bannerW = totalWidth - cardPad * 2;
      parts.push(
        `<rect x="${cardPad}" y="${bannerY}" width="${bannerW}" height="${bannerH - 8}" rx="8" ry="8" fill="${bannerBg}"/>`
      );
      parts.push(
        `<text x="${cardPad + bannerW / 2}" y="${bannerY + (bannerH - 8) * 0.64}" fill="${bannerTextCol}" font-family="'Space Grotesk', sans-serif" font-weight="700" font-size="${fontSize}" text-anchor="middle" letter-spacing="0.5px">${safeText}</text>`
      );
    }
  }

  const eyes = [
    { r: 0, c: 0 },
    { r: 0, c: size - 7 },
    { r: size - 7, c: 0 },
  ];

  eyes.forEach((eye) => {
    const ex = qrOffsetX + (eye.c + margin) * mod;
    const ey = qrOffsetY + (eye.r + margin) * mod;
    if (eyeStyle === 'circle') {
      const cx = ex + 35;
      const cy = ey + 35;
      parts.push(
        `<path fill="${eyeFill}" fill-rule="evenodd" d="M ${cx},${cy - 35} A 35,35 0 1,1 ${cx},${cy + 35} A 35,35 0 1,1 ${cx},${cy - 35} Z M ${cx},${cy - 25} A 25,25 0 1,0 ${cx},${cy + 25} A 25,25 0 1,0 ${cx},${cy - 25} Z"/>`
      );
      parts.push(`<circle cx="${cx}" cy="${cy}" r="15" fill="${eyeFill}"/>`);
    } else if (eyeStyle === 'rounded') {
      parts.push(
        `<path fill="${eyeFill}" fill-rule="evenodd" d="M ${ex + 18},${ey} h 34 a 18,18 0 0 1 18,18 v 34 a 18,18 0 0 1 -18,18 h -34 a 18,18 0 0 1 -18,-18 v -34 a 18,18 0 0 1 18,-18 Z M ${ex + 20},${ey + 10} h 30 a 10,10 0 0 1 10,10 v 30 a 10,10 0 0 1 -10,10 h -30 a 10,10 0 0 1 -10,-10 v -30 a 10,10 0 0 1 10,-10 Z"/>`
      );
      parts.push(`<rect x="${ex + 20}" y="${ey + 20}" width="30" height="30" rx="8" ry="8" fill="${eyeFill}"/>`);
    } else {
      parts.push(
        `<path fill="${eyeFill}" fill-rule="evenodd" d="M ${ex},${ey} h 70 v 70 h -70 Z M ${ex + 10},${ey + 10} v 50 h 50 v -50 Z"/>`
      );
      parts.push(`<rect x="${ex + 20}" y="${ey + 20}" width="30" height="30" fill="${eyeFill}"/>`);
    }
  });

  // Dimensiona o logo/badge a partir da área real de dados (size * mod, sem inflar pela quiet zone)
  // e limita o raio seguro para não ultrapassar a capacidade de correção de V1-H nem invadir finders
  const centerU = qrUnits / 2;
  const dataUnits = size * mod;
  const maxSafeBadgeUnits = Math.max(30, Math.min(dataUnits * 0.2124, (size - 16) * mod));
  const badgeDim = maxSafeBadgeUnits;
  const logoDim = badgeDim / 1.18;
  const badgeHalf = badgeDim / 2;

  let pathD = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!modules[r][c]) continue;
      if (isFinderPattern(r, c, size)) continue;

      const mx = qrOffsetX + (c + margin) * mod;
      const my = qrOffsetY + (r + margin) * mod;

      if (logoDataUrl && !isProtectedFunctionModule(r, c, size, version)) {
        const cx = (c + margin) * mod + mod / 2;
        const cy = (r + margin) * mod + mod / 2;
        if (Math.abs(cx - centerU) <= badgeHalf && Math.abs(cy - centerU) <= badgeHalf) {
          continue;
        }
      }

      if (moduleStyle === 'dots') {
        const cx = mx + 5;
        const cy = my + 5;
        pathD += `M ${cx} ${cy - 4.6} a 4.6 4.6 0 1 0 0 9.2 a 4.6 4.6 0 1 0 0 -9.2 Z `;
      } else if (moduleStyle === 'diamond') {
        pathD += `M ${mx + 5} ${my + 0.4} L ${mx + 9.6} ${my + 5} L ${mx + 5} ${my + 9.6} L ${mx + 0.4} ${my + 5} Z `;
      } else if (moduleStyle === 'classy') {
        pathD += `M ${mx + 4.5} ${my} H ${mx + 10} V ${my + 5.5} A 4.5 4.5 0 0 1 ${mx + 5.5} ${my + 10} H ${mx} V ${my + 4.5} A 4.5 4.5 0 0 1 ${mx + 4.5} ${my} Z `;
      } else if (moduleStyle === 'rounded') {
        parts.push(`<rect x="${mx}" y="${my}" width="10" height="10" rx="3.2" ry="3.2" fill="${moduleFill}"/>`);
      } else {
        pathD += `M ${mx} ${my} h 10 v 10 h -10 Z `;
      }
    }
  }

  if (pathD) {
    parts.push(`<path fill="${moduleFill}" d="${pathD.trim()}"/>`);
  }

  if (logoDataUrl) {
    const lxCenter = qrOffsetX + centerU;
    const lyCenter = qrOffsetY + centerU;
    const bx = lxCenter - badgeHalf;
    const by = lyCenter - badgeHalf;
    const badgeFill = transparentBg ? '#FFFFFF' : background;

    if (moduleStyle === 'dots' || eyeStyle === 'circle') {
      parts.push(
        `<circle cx="${lxCenter}" cy="${lyCenter}" r="${badgeHalf}" fill="${badgeFill}" stroke="${color}" stroke-width="2"/>`
      );
    } else {
      parts.push(
        `<rect x="${bx}" y="${by}" width="${badgeDim}" height="${badgeDim}" rx="${badgeDim * 0.16}" ry="${badgeDim * 0.16}" fill="${badgeFill}" stroke="${color}" stroke-width="2"/>`
      );
    }

    const lx = lxCenter - logoDim / 2;
    const ly = lyCenter - logoDim / 2;
    parts.push(
      `<image href="${logoDataUrl}" x="${lx}" y="${ly}" width="${logoDim}" height="${logoDim}" preserveAspectRatio="xMidYMid meet"/>`
    );
  }

  parts.push('</svg>');
  return parts.join('');
}

export function generateQrSvgString(payload: string, options: QRRenderOptions = {}): string {
  const hasValidLogo = isValidLogoDataUrl(options.logoDataUrl);
  const ecl: ErrorCorrectionLevel = hasValidLogo ? 'H' : options.ecl || 'M';
  const qrData = makeQR(payload, ecl);
  return renderCustomSvg(qrData, options);
}

/**
 * Calcula o tamanho físico recomendado de impressão (em centímetros) com base na regra
 * óptica 10:1 ajustada à densidade da versão ISO/IEC 18004 (módulos = version * 4 + 17).
 */
export function getRecommendedPrintSizeCm(
  version: number,
  distanceMeters: number
): { minCm: number; idealCm: number; moduleMm: number; densityLabel: string } {
  const v = Math.max(1, Math.min(40, Math.round(Number.isFinite(version) ? version : 1)));
  const dist = Math.max(0.1, Number.isFinite(distanceMeters) ? distanceMeters : 0.3);
  const modules = v * 4 + 17;

  // Regra 10:1 (10cm por metro de distância) escalada pela densidade relativa a V3 (29 módulos),
  // respeitando o piso físico de 2.0 cm e módulo mínimo imprimível de 0.4 mm.
  const densityScale = Math.max(1, modules / 29);
  const opticalMinCm = dist * 10 * densityScale;
  const physicalMinCm = (modules * 0.4) / 10;
  const minCm = Number(Math.max(2.0, opticalMinCm, physicalMinCm).toFixed(1));
  const idealCm = Number((minCm * 1.3).toFixed(1));
  const moduleMm = Number(((idealCm * 10) / modules).toFixed(2));

  let densityLabel = 'Baixa (Leitura Ultra-Rápida)';
  if (v > 14) {
    densityLabel = 'Muito Alta (Impressão Grande Obrigatória)';
  } else if (v > 9) {
    densityLabel = 'Alta (Requer Boa Impressão)';
  } else if (v > 4) {
    densityLabel = 'Moderada (Padrão Comercial)';
  }

  return { minCm, idealCm, moduleMm, densityLabel };
}
