/**
 * Utilitários compartilhados de exportação (SVG, PNG via Canvas 2D, Download,
 * Clipboard seguro, Verificador Óptico real via jsQR, Web Share API e Impressão de Placa A5/A4).
 */
import jsQR from 'jsqr';
import { escapeXml, sanitizeSvg } from '../utils/qrEngine';

export interface SvgToPngOptions {
  width?: number;
  height?: number;
  backgroundColor?: string | null;
  transparentBg?: boolean;
}

export interface OpticalReadabilityResult {
  readable: boolean;
  decodedText: string | null;
  invertedOnly: boolean;
  diagnosis: string;
}

export type ShareQrOutcome =
  | 'shared-file'
  | 'shared-text'
  | 'copied-image'
  | 'downloaded'
  | 'cancelled';

export interface ShareQrOptions {
  title: string;
  text?: string;
  url?: string;
  filename?: string;
  width?: number;
  backgroundColor?: string | null;
  transparentBg?: boolean;
}

export interface PrintQrSignDetail {
  label: string;
  value: string;
}

export interface PrintQrSignOptions {
  svgString: string;
  protocolLabel: string;
  headline: string;
  subtitle?: string;
  details?: PrintQrSignDetail[];
  accentColor?: string;
  footerHint?: string;
}

function getSvgAspectRatio(svgString: string): number {
  const vbMatch = svgString.match(
    /viewBox="[^"]*?\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)"/
  );
  if (vbMatch) {
    const vbW = parseFloat(vbMatch[3]);
    const vbH = parseFloat(vbMatch[4]);
    if (vbW > 0 && vbH > 0) {
      return vbH / vbW;
    }
  }
  return 1;
}

export function svgToPngBlob(
  svgString: string,
  sizeOrOptions: number | SvgToPngOptions = 1200
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const opts: SvgToPngOptions =
      typeof sizeOrOptions === 'number' ? { width: sizeOrOptions } : sizeOrOptions;

    const targetW = opts.width || 1200;
    const targetH = opts.height || Math.round(targetW * getSvgAspectRatio(svgString));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      reject(new Error('Canvas 2D indisponível'));
      return;
    }

    if (!opts.transparentBg && opts.backgroundColor) {
      ctx.fillStyle = opts.backgroundColor;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        ctx.drawImage(img, 0, 0, targetW, targetH);
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error('Falha ao converter imagem para PNG'));
        }, 'image/png');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Erro ao desenhar SVG no Canvas'));
    };
    img.src = url;
  });
}

export function triggerDownload(href: string, filename: string): void {
  const a = document.createElement('a');
  a.href = href;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  if (href.startsWith('blob:')) {
    setTimeout(() => URL.revokeObjectURL(href), 1500);
  }
}

export function downloadSvgString(svgStr: string, filename: string): void {
  const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
}

export function downloadTextFile(
  content: string,
  filename: string,
  mimeType = 'text/plain;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  triggerDownload(url, filename);
}

export async function copyTextSafe(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback para textarea temporário abaixo
  }

  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', 'true');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Rasteriza o SVG customizado em um canvas offscreen e executa o decodificador óptico real (jsQR),
 * verificando se as cores, moldura e logotipo preservam a leitura em câmeras reais.
 */
export async function verifyQrSvgReadability(
  svgString: string,
  bgColor?: string | null
): Promise<OpticalReadabilityResult> {
  if (!svgString || !svgString.includes('<svg')) {
    return {
      readable: false,
      decodedText: null,
      invertedOnly: false,
      diagnosis: 'Preencha os campos do formulário para testar a leitura óptica do QR Code.',
    };
  }

  const safeBg =
    bgColor && /^#[0-9A-Fa-f]{3,8}$/.test(bgColor.trim()) ? bgColor.trim() : '#FFFFFF';
  const ratio = getSvgAspectRatio(svgString);

  const loadSvgImage = (): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Falha ao renderizar o SVG para verificação óptica.'));
      };
      img.src = url;
    });

  try {
    const img = await loadSvgImage();

    const tryDecodeAtSize = (
      drawWidth: number,
      outerPad: number,
      padFill: string
    ): { data: string; invertedOnly: boolean } | null => {
      const drawHeight = Math.max(120, Math.round(drawWidth * ratio));
      const canvas = document.createElement('canvas');
      canvas.width = drawWidth + outerPad * 2;
      canvas.height = drawHeight + outerPad * 2;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return null;

      ctx.fillStyle = padFill;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = safeBg;
      ctx.fillRect(outerPad, outerPad, drawWidth, drawHeight);
      ctx.drawImage(img, outerPad, outerPad, drawWidth, drawHeight);

      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);

      const standardHit = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });
      if (standardHit && standardHit.data) {
        return { data: standardHit.data, invertedOnly: false };
      }

      const invertedHit = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'onlyInvert',
      });
      if (invertedHit && invertedHit.data) {
        return { data: invertedHit.data, invertedOnly: true };
      }

      return null;
    };

    const hit =
      tryDecodeAtSize(640, 24, safeBg) ||
      tryDecodeAtSize(880, 48, '#FFFFFF') ||
      tryDecodeAtSize(440, 32, '#FFFFFF');

    if (hit) {
      if (hit.invertedOnly) {
        return {
          readable: true,
          decodedText: hit.data,
          invertedOnly: true,
          diagnosis:
            'Leitura confirmada com cores invertidas (quadrados claros em fundo escuro). Celulares modernos leem normalmente, mas prefira quadrados escuros em fundo claro para apps de banco.',
        };
      }
      return {
        readable: true,
        decodedText: hit.data,
        invertedOnly: false,
        diagnosis:
          'Leitura óptica confirmada! Câmeras de celular e aplicativos bancários conseguem ler este QR Code com rapidez.',
      };
    }

    return {
      readable: false,
      decodedText: null,
      invertedOnly: false,
      diagnosis:
        'A câmera simulada não conseguiu ler o código com este estilo. Aumente o contraste entre os quadrados e o fundo, use módulos escuros em fundo claro ou teste o formato Quadrado.',
    };
  } catch {
    return {
      readable: false,
      decodedText: null,
      invertedOnly: false,
      diagnosis:
        'Não foi possível concluir o teste óptico neste navegador. Confira se o contraste está marcado como "Leitura Ideal".',
    };
  }
}

/**
 * Compartilha o QR Code como imagem PNG nativa via Web Share API quando disponível,
 * ou faz fallback seguro para cópia de imagem na área de transferência / download direto.
 */
export async function shareQrCode(
  svgString: string,
  options: ShareQrOptions
): Promise<ShareQrOutcome> {
  const filename = options.filename || 'qrcode-qrpro.png';
  const pngBlob = await svgToPngBlob(svgString, {
    width: options.width || 1200,
    backgroundColor: options.backgroundColor || '#FFFFFF',
    transparentBg: Boolean(options.transparentBg),
  });

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const pngFile = new File([pngBlob], filename, { type: 'image/png' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [pngFile] })) {
        await navigator.share({
          files: [pngFile],
          title: options.title,
          text: options.text,
        });
        return 'shared-file';
      }
      if (options.url && /^https?:\/\//i.test(options.url)) {
        await navigator.share({
          title: options.title,
          text: options.text,
          url: options.url,
        });
        return 'shared-text';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Continua para fallback de cópia/download caso o compartilhamento falhe
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof ClipboardItem !== 'undefined') {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      return 'copied-image';
    } catch {
      // Fallback para download direto
    }
  }

  triggerDownload(URL.createObjectURL(pngBlob), filename);
  return 'downloaded';
}

/**
 * Abre uma folha limpa e formatada para impressão de Placa de Balcão (A5) ou Cartaz (A4),
 * sem scripts inline e com sanitização completa de SVG e textos (OWASP).
 */
export function openPrintableQrSign(options: PrintQrSignOptions): boolean {
  const cleanSvg = sanitizeSvg(options.svgString);
  if (!cleanSvg) return false;

  const printWin = window.open('', '_blank');
  if (!printWin) return false;

  const safeProtocol = escapeXml(options.protocolLabel || 'QR CODE');
  const safeHeadline = escapeXml(options.headline || 'ESCANEIE COM A CÂMERA');
  const safeSubtitle = escapeXml(
    options.subtitle || 'Aponte a câmera do seu celular para o código abaixo'
  );
  const safeFooter = escapeXml(
    options.footerHint || '1. Abra a câmera do celular · 2. Aponte para o QR Code · 3. Toque no aviso na tela'
  );
  const safeAccent =
    options.accentColor && /^#[0-9A-Fa-f]{6}$/.test(options.accentColor.trim())
      ? options.accentColor.trim()
      : '#25D366';

  const detailsHtml = (options.details || [])
    .filter((d) => d.value && d.value.trim())
    .slice(0, 5)
    .map(
      (d) => `
        <div class="detail-row">
          <span class="detail-label">${escapeXml(d.label)}</span>
          <span class="detail-value">${escapeXml(d.value)}</span>
        </div>`
    )
    .join('');

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Placa para Impressão — ${safeHeadline}</title>
  <style id="page-size-style">
    @page { size: A5 portrait; margin: 10mm; }
  </style>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 40px;
      font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      background: #F4F4EF;
      color: #0C0C0C;
      display: flex;
      flex-direction: column;
      align-items: center;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .toolbar {
      width: 100%;
      max-width: 680px;
      background: #FFFFFF;
      border: 2px solid #0C0C0C;
      box-shadow: 4px 4px 0 #0C0C0C;
      padding: 12px 16px;
      margin-bottom: 24px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .toolbar-group {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .btn {
      min-height: 44px;
      padding: 8px 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      border: 2px solid #0C0C0C;
      background: #FFFFFF;
      color: #0C0C0C;
      box-shadow: 3px 3px 0 #0C0C0C;
      cursor: pointer;
    }
    .btn.active {
      background: #FACC15;
    }
    .btn.primary {
      background: ${safeAccent};
    }
    .sheet {
      background: #FFFFFF;
      border: 4px solid #0C0C0C;
      box-shadow: 8px 8px 0 #0C0C0C;
      width: 128mm;
      min-height: 186mm;
      padding: 10mm 9mm;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      text-align: center;
      gap: 14px;
    }
    body[data-size="a4"] .sheet {
      width: 186mm;
      min-height: 270mm;
      padding: 16mm 14mm;
      gap: 20px;
    }
    .top-badge {
      display: inline-block;
      padding: 6px 14px;
      background: ${safeAccent};
      border: 2px solid #0C0C0C;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 1px;
      text-transform: uppercase;
    }
    .headline {
      margin: 6px 0 0;
      font-size: 24px;
      font-weight: 900;
      line-height: 1.15;
      text-transform: uppercase;
      letter-spacing: -0.02em;
    }
    body[data-size="a4"] .headline {
      font-size: 34px;
    }
    .subtitle {
      margin: 4px 0 0;
      font-size: 13px;
      color: #3A3A3A;
      max-width: 90%;
    }
    body[data-size="a4"] .subtitle {
      font-size: 16px;
    }
    .qr-frame {
      padding: 14px;
      background: #FFFFFF;
      border: 3px solid #0C0C0C;
      box-shadow: 5px 5px 0 #0C0C0C;
      width: 76mm;
      max-width: 100%;
    }
    body[data-size="a4"] .qr-frame {
      width: 112mm;
      padding: 18px;
    }
    .qr-frame svg {
      width: 100%;
      height: auto;
      display: block;
    }
    .details-box {
      width: 100%;
      border: 2px solid #0C0C0C;
      background: #F4F4EF;
      padding: 10px 12px;
      text-align: left;
      font-family: 'JetBrains Mono', monospace;
      font-size: 11px;
    }
    body[data-size="a4"] .details-box {
      font-size: 13px;
      padding: 14px 16px;
    }
    .detail-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 4px 0;
      border-bottom: 1px dashed #9E9E96;
    }
    .detail-row:last-child {
      border-bottom: none;
    }
    .detail-label {
      color: #545450;
      font-weight: 700;
      text-transform: uppercase;
      flex-shrink: 0;
    }
    .detail-value {
      font-weight: 700;
      text-align: right;
      word-break: break-all;
    }
    .steps-footer {
      width: 100%;
      border-top: 2px solid #0C0C0C;
      padding-top: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 10.5px;
      font-weight: 700;
      color: #3A3A3A;
    }
    body[data-size="a4"] .steps-footer {
      font-size: 12.5px;
    }
    @media print {
      body {
        background: #FFFFFF !important;
        padding: 0 !important;
      }
      .toolbar {
        display: none !important;
      }
      .sheet {
        box-shadow: none !important;
        margin: 0 auto !important;
      }
    }
  </style>
</head>
<body data-size="a5">
  <div class="toolbar">
    <div class="toolbar-group" role="group" aria-label="Tamanho da placa">
      <button type="button" id="btn-a5" class="btn active">Placa Balcão A5 (148×210mm)</button>
      <button type="button" id="btn-a4" class="btn">Cartaz Parede A4 (210×297mm)</button>
    </div>
    <div class="toolbar-group">
      <button type="button" id="btn-print" class="btn primary">Imprimir / Salvar PDF</button>
      <button type="button" id="btn-close" class="btn">Fechar</button>
    </div>
  </div>

  <main class="sheet">
    <div>
      <span class="top-badge">${safeProtocol}</span>
      <h1 class="headline">${safeHeadline}</h1>
      <p class="subtitle">${safeSubtitle}</p>
    </div>

    <div class="qr-frame">
      ${cleanSvg}
    </div>

    ${detailsHtml ? `<div class="details-box">${detailsHtml}</div>` : ''}

    <div class="steps-footer">
      ${safeFooter}
    </div>
  </main>
</body>
</html>`;

  printWin.document.open();
  printWin.document.write(html);
  printWin.document.close();

  const setSize = (mode: 'a5' | 'a4') => {
    printWin.document.body.setAttribute('data-size', mode);
    const styleEl = printWin.document.getElementById('page-size-style');
    if (styleEl) {
      styleEl.textContent =
        mode === 'a4'
          ? '@page { size: A4 portrait; margin: 10mm; }'
          : '@page { size: A5 portrait; margin: 10mm; }';
    }
    printWin.document.getElementById('btn-a5')?.classList.toggle('active', mode === 'a5');
    printWin.document.getElementById('btn-a4')?.classList.toggle('active', mode === 'a4');
  };

  printWin.document.getElementById('btn-a5')?.addEventListener('click', () => setSize('a5'));
  printWin.document.getElementById('btn-a4')?.addEventListener('click', () => setSize('a4'));
  printWin.document.getElementById('btn-print')?.addEventListener('click', () => {
    printWin.focus();
    printWin.print();
  });
  printWin.document.getElementById('btn-close')?.addEventListener('click', () => {
    printWin.close();
  });

  printWin.focus();
  return true;
}
