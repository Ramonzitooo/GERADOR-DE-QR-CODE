/**
 * Utilitários compartilhados de exportação (SVG, PNG via Canvas 2D, Download e Clipboard seguro).
 */

export interface SvgToPngOptions {
  width?: number;
  height?: number;
  backgroundColor?: string | null;
  transparentBg?: boolean;
}

export function svgToPngBlob(
  svgString: string,
  sizeOrOptions: number | SvgToPngOptions = 1200
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const opts: SvgToPngOptions =
      typeof sizeOrOptions === 'number' ? { width: sizeOrOptions } : sizeOrOptions;

    let targetW = opts.width || 1200;
    let targetH = opts.height || targetW;

    if (!opts.height) {
      const vbMatch = svgString.match(
        /viewBox="[^"]*?\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)"/
      );
      if (vbMatch) {
        const vbW = parseFloat(vbMatch[3]);
        const vbH = parseFloat(vbMatch[4]);
        if (vbW > 0 && vbH > 0) {
          targetH = Math.round(targetW * (vbH / vbW));
        }
      }
    }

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
      ctx.drawImage(img, 0, 0, targetW, targetH);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => {
        if (b) resolve(b);
        else reject(new Error('Falha ao converter PNG'));
      }, 'image/png');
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
