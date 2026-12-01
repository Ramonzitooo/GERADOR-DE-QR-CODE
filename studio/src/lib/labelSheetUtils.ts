/**
 * Gerador de Folha de Etiquetas Adesivas A4 Multi-Página (2×5, 3×7 Pimaco, 4×10 Patrimônio)
 * com sanitização SVG (OWASP), desambiguação de IDs internos, zero scripts inline (CSP)
 * e fallback limpo de impressão caso o navegador bloqueie popups.
 */
import { escapeXml, sanitizeSvg } from '../utils/qrEngine';

export type LabelSheetPresetId = '2x5' | '3x7' | '4x10';

export interface LabelSheetPreset {
  id: LabelSheetPresetId;
  name: string;
  description: string;
  cols: number;
  rows: number;
  widthMm: number;
  heightMm: number;
  perPage: number;
}

export const LABEL_SHEET_PRESETS: LabelSheetPreset[] = [
  {
    id: '2x5',
    name: '2×5 · 10/folha (90×50mm)',
    description: 'Cartões, crachás, mesas e placas compactas',
    cols: 2,
    rows: 5,
    widthMm: 90,
    heightMm: 50,
    perPage: 10,
  },
  {
    id: '3x7',
    name: '3×7 · 21/folha (63,5×38,1mm)',
    description: 'Pimaco A4255 / 6180 · Etiquetas adesivas padrão',
    cols: 3,
    rows: 7,
    widthMm: 63.5,
    heightMm: 38.1,
    perPage: 21,
  },
  {
    id: '4x10',
    name: '4×10 · 40/folha (45×25mm)',
    description: 'Patrimônio, estoque, gôndolas e produtos',
    cols: 4,
    rows: 10,
    widthMm: 45,
    heightMm: 25,
    perPage: 40,
  },
];

export interface PrintableLabelItem {
  label: string;
  svgData: string;
  sublabel?: string;
}

export interface PrintableLabelSheetOptions {
  showCutBorders?: boolean;
  showCaption?: boolean;
  title?: string;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Desambigua todos os atributos id="..." e referências url(#...) / href="#..."
 * dentro de um SVG (como <linearGradient>, <clipPath>, etc.) para evitar colisão
 * quando dezenas de QR Codes são renderizados na mesma página A4.
 */
export function disambiguateSvgIds(svg: string, prefix: string): string {
  if (!svg) return '';
  const ids = new Set<string>();
  const idRe = /\bid="([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = idRe.exec(svg)) !== null) {
    if (match[1]) ids.add(match[1]);
  }
  if (ids.size === 0) return svg;

  let out = svg;
  for (const oldId of ids) {
    const newId = `${prefix}-${oldId}`;
    const escaped = escapeRegExp(oldId);
    out = out
      .replace(new RegExp(`\\bid="${escaped}"`, 'g'), `id="${newId}"`)
      .replace(new RegExp(`url\\(#${escaped}\\)`, 'g'), `url(#${newId})`)
      .replace(new RegExp(`href="#${escaped}"`, 'g'), `href="#${newId}"`);
  }
  return out;
}

function getPresetById(presetId: LabelSheetPresetId): LabelSheetPreset {
  return LABEL_SHEET_PRESETS.find((p) => p.id === presetId) || LABEL_SHEET_PRESETS[1];
}

function getLayoutMetrics(preset: LabelSheetPreset): {
  gapXMm: number;
  gapYMm: number;
  qrBoxMm: number;
  captionPt: number;
  sublabelPt: number;
  paddingMm: number;
  horizontalLayout: boolean;
} {
  if (preset.id === '2x5') {
    return {
      gapXMm: 3,
      gapYMm: 3,
      qrBoxMm: 38,
      captionPt: 9.5,
      sublabelPt: 7.5,
      paddingMm: 3,
      horizontalLayout: true,
    };
  }
  if (preset.id === '3x7') {
    return {
      gapXMm: 1,
      gapYMm: 1,
      qrBoxMm: 27,
      captionPt: 7.5,
      sublabelPt: 6.2,
      paddingMm: 2,
      horizontalLayout: true,
    };
  }
  // 4x10 (45x25mm)
  return {
    gapXMm: 2,
    gapYMm: 1.5,
    qrBoxMm: 19.5,
    captionPt: 6.5,
    sublabelPt: 5.5,
    paddingMm: 1.4,
    horizontalLayout: true,
  };
}

/**
 * Abre uma folha A4 multi-página formatada para impressão de etiquetas adesivas com QR Code.
 * - Sanitiza todo SVG via `sanitizeSvg` e desambigua IDs internos (`linearGradient`, `clipPath`).
 * - Escapa todas as legendas via `escapeXml` (OWASP).
 * - Pagina automaticamente em múltiplas páginas A4 (`break-after: page`).
 * - Zero `<script>` inline (conformidade estrita com CSP).
 * - Fallback limpo para impressão direta na página caso o popup seja bloqueado.
 */
export function openPrintableLabelSheet(
  items: PrintableLabelItem[],
  presetId: LabelSheetPresetId,
  options: PrintableLabelSheetOptions = {}
): boolean {
  if (!Array.isArray(items) || items.length === 0) return false;

  const preset = getPresetById(presetId);
  const showCutBorders = options.showCutBorders ?? true;
  const showCaption = options.showCaption ?? true;
  const safeTitle = escapeXml(options.title || `Folha de Etiquetas A4 · ${preset.name}`);

  const sanitizedItems: Array<{ label: string; sublabel: string; svg: string }> = [];
  for (let i = 0; i < items.length; i++) {
    const raw = items[i];
    if (!raw || !raw.svgData) continue;
    const cleanSvg = sanitizeSvg(raw.svgData);
    if (!cleanSvg) continue;
    sanitizedItems.push({
      label: escapeXml((raw.label || `Item ${i + 1}`).trim()),
      sublabel: raw.sublabel ? escapeXml(raw.sublabel.trim()) : '',
      svg: disambiguateSvgIds(cleanSvg, `lbl-i${i}`),
    });
  }

  if (sanitizedItems.length === 0) return false;

  const pages: Array<Array<{ label: string; sublabel: string; svg: string }>> = [];
  for (let i = 0; i < sanitizedItems.length; i += preset.perPage) {
    pages.push(sanitizedItems.slice(i, i + preset.perPage));
  }

  const metrics = getLayoutMetrics(preset);
  // Garante encaixe exato dentro da área imprimível A4 (190mm úteis com margem de 10mm)
  const effectiveCellWMm = Math.min(
    preset.widthMm,
    Number(((190 - (preset.cols - 1) * metrics.gapXMm) / preset.cols).toFixed(2))
  );
  const effectiveCellHMm = Math.min(
    preset.heightMm,
    Number(((268 - (preset.rows - 1) * metrics.gapYMm) / preset.rows).toFixed(2))
  );

  const pagesHtml = pages
    .map((pageItems, pageIdx) => {
      const cellsHtml = pageItems
        .map((item) => {
          const captionHtml = `
            <div class="label-meta">
              <div class="label-title">${item.label}</div>
              ${item.sublabel ? `<div class="label-sub">${item.sublabel}</div>` : ''}
            </div>
          `;
          return `
            <div class="label-cell">
              <div class="label-qr">${item.svg}</div>
              ${captionHtml}
            </div>
          `;
        })
        .join('');

      return `
        <section class="label-page" aria-label="Página ${pageIdx + 1} de ${pages.length}">
          <div class="label-grid">
            ${cellsHtml}
          </div>
          <footer class="label-footer">
            QR PRO Studio · ${escapeXml(preset.name)} · Página ${pageIdx + 1} de ${pages.length} (${sanitizedItems.length} ${sanitizedItems.length === 1 ? 'etiqueta' : 'etiquetas'}) · Imprimir em Escala 100% (Tamanho Real)
          </footer>
        </section>
      `;
    })
    .join('');

  const sharedStyles = `
    @page {
      size: A4 portrait;
      margin: 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    .label-page {
      width: 190mm;
      min-height: 274mm;
      margin: 0 auto;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      page-break-after: always;
      break-after: page;
    }
    .label-page:last-child {
      page-break-after: auto;
      break-after: auto;
    }
    .label-grid {
      display: grid;
      grid-template-columns: repeat(${preset.cols}, ${effectiveCellWMm}mm);
      grid-auto-rows: ${effectiveCellHMm}mm;
      gap: ${metrics.gapYMm}mm ${metrics.gapXMm}mm;
      justify-content: center;
      align-content: start;
      width: 100%;
    }
    .label-cell {
      width: ${effectiveCellWMm}mm;
      height: ${effectiveCellHMm}mm;
      padding: ${metrics.paddingMm}mm;
      background: #FFFFFF;
      display: flex;
      flex-direction: ${metrics.horizontalLayout ? 'row' : 'column'};
      align-items: center;
      justify-content: center;
      gap: ${metrics.paddingMm}mm;
      overflow: hidden;
      border: 0.25mm dashed transparent;
    }
    .show-borders .label-cell {
      border-color: #71717A;
    }
    .label-qr {
      width: ${metrics.qrBoxMm}mm;
      height: ${metrics.qrBoxMm}mm;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .hide-caption .label-qr {
      width: ${Math.min(effectiveCellWMm, effectiveCellHMm) - metrics.paddingMm * 2}mm;
      height: ${Math.min(effectiveCellWMm, effectiveCellHMm) - metrics.paddingMm * 2}mm;
    }
    .label-qr > svg {
      width: 100% !important;
      height: 100% !important;
      display: block;
    }
    .label-meta {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 0.8mm;
      text-align: left;
      overflow: hidden;
    }
    .hide-caption .label-meta {
      display: none !important;
    }
    .label-title {
      font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: ${metrics.captionPt}pt;
      font-weight: 800;
      line-height: 1.15;
      color: #0C0C0C;
      word-break: break-word;
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .label-sub {
      font-family: 'JetBrains Mono', monospace;
      font-size: ${metrics.sublabelPt}pt;
      font-weight: 600;
      line-height: 1.15;
      color: #52525B;
      word-break: break-all;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    .label-footer {
      width: 100%;
      margin-top: 2mm;
      font-family: 'JetBrains Mono', monospace;
      font-size: 6.5pt;
      color: #525252;
      text-align: center;
    }
  `;

  const initialBodyClasses = [
    showCutBorders ? 'show-borders' : '',
    showCaption ? '' : 'hide-caption',
  ]
    .filter(Boolean)
    .join(' ');

  const popupWin = window.open('', '_blank', 'width=960,height=1100');
  if (popupWin && popupWin.document) {
    const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #E4E4E7;
      color: #0C0C0C;
    }
    .screen-toolbar {
      max-width: 210mm;
      margin: 0 auto 14px auto;
      padding: 12px 16px;
      background: #FFFFFF;
      border: 2px solid #0C0C0C;
      box-shadow: 4px 4px 0 #0C0C0C;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
    }
    .toolbar-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    .toolbar-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 44px;
      padding: 4px 8px;
      cursor: pointer;
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
    }
    .screen-btn {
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
    .screen-btn-primary {
      background: #FACC15;
    }
    @media screen {
      body {
        padding: 16px;
      }
      .label-page {
        background: #FFFFFF;
        padding: 10mm;
        width: 210mm;
        min-height: 297mm;
        margin: 0 auto 16px auto;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
      }
    }
    @media print {
      body {
        background: #FFFFFF !important;
        padding: 0 !important;
      }
      .screen-toolbar {
        display: none !important;
      }
    }
    ${sharedStyles}
  </style>
</head>
<body class="${initialBodyClasses}">
  <div class="screen-toolbar">
    <div>
      <strong>${safeTitle}</strong><br />
      <span>${sanitizedItems.length} ${sanitizedItems.length === 1 ? 'etiqueta' : 'etiquetas'} · ${pages.length} ${pages.length === 1 ? 'página A4' : 'páginas A4'} · Escala 100%</span>
    </div>
    <div class="toolbar-controls">
      <label class="toolbar-toggle">
        <input type="checkbox" id="lbl-toggle-borders" ${showCutBorders ? 'checked' : ''} />
        Bordas de corte
      </label>
      <label class="toolbar-toggle">
        <input type="checkbox" id="lbl-toggle-caption" ${showCaption ? 'checked' : ''} />
        Legenda
      </label>
      <button type="button" id="lbl-btn-print" class="screen-btn screen-btn-primary">Imprimir / Salvar PDF</button>
      <button type="button" id="lbl-btn-close" class="screen-btn">Fechar</button>
    </div>
  </div>
  ${pagesHtml}
</body>
</html>`;

    popupWin.document.open();
    popupWin.document.write(fullHtml);
    popupWin.document.close();

    const bordersInput = popupWin.document.getElementById(
      'lbl-toggle-borders'
    ) as HTMLInputElement | null;
    bordersInput?.addEventListener('change', () => {
      popupWin.document.body.classList.toggle('show-borders', Boolean(bordersInput.checked));
    });

    const captionInput = popupWin.document.getElementById(
      'lbl-toggle-caption'
    ) as HTMLInputElement | null;
    captionInput?.addEventListener('change', () => {
      popupWin.document.body.classList.toggle('hide-caption', !captionInput.checked);
    });

    popupWin.document.getElementById('lbl-btn-print')?.addEventListener('click', () => {
      popupWin.focus();
      popupWin.print();
    });
    popupWin.document.getElementById('lbl-btn-close')?.addEventListener('click', () => {
      popupWin.close();
    });

    popupWin.focus();
    return true;
  }

  // Fallback limpo sem popup (WebViews ou bloqueadores de janela)
  const existingPortal = document.getElementById('qrpro-label-sheet-print-portal');
  const existingStyle = document.getElementById('qrpro-label-sheet-print-style');
  existingPortal?.remove();
  existingStyle?.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'qrpro-label-sheet-print-style';
  styleEl.textContent = `
    @media screen {
      #qrpro-label-sheet-print-portal { display: none !important; }
    }
    @media print {
      body > *:not(#qrpro-label-sheet-print-portal) { display: none !important; }
      html, body { background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
      #qrpro-label-sheet-print-portal { display: block !important; }
      ${sharedStyles}
    }
  `;

  const portalEl = document.createElement('div');
  portalEl.id = 'qrpro-label-sheet-print-portal';
  portalEl.className = initialBodyClasses;
  portalEl.innerHTML = pagesHtml;

  document.head.appendChild(styleEl);
  document.body.appendChild(portalEl);

  const cleanup = () => {
    styleEl.remove();
    portalEl.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  window.setTimeout(cleanup, 60000);
  return true;
}
