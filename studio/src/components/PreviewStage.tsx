import React, { useState } from 'react';
import {
  QrCode,
  Copy,
  Download,
  Archive,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';
import { QRProtocolType } from '../utils/qrProtocols';

export interface PreviewStageProps {
  currentType: QRProtocolType;
  previewPayload: string | null;
  previewSvg: string | null;
  previewError: string | null;
  transparentBg: boolean;
  frameText: string;
  pngRes: number;
  exportFormat: 'svg' | 'png';
  setExportFormat: (fmt: 'svg' | 'png') => void;
  isGeneratingBatch: boolean;
  batchProgress: number;
  generatedBatchCount: number;
  isExportingZip: boolean;
  incognito: boolean;
  setIncognito: (v: boolean) => void;
  onCopyPreviewImage: () => void;
  onDownloadPreview: (fmt: 'svg' | 'png') => void;
  onCopyPixPayload: () => void;
  onGenerateBatch: () => void;
  onDownloadAllZip: () => void;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  currentType,
  previewPayload,
  previewSvg,
  previewError,
  transparentBg,
  frameText,
  pngRes,
  exportFormat,
  setExportFormat,
  isGeneratingBatch,
  batchProgress,
  generatedBatchCount,
  isExportingZip,
  incognito,
  setIncognito,
  onCopyPreviewImage,
  onDownloadPreview,
  onCopyPixPayload,
  onGenerateBatch,
  onDownloadAllZip,
}) => {
  const [previewTab, setPreviewTab] = useState<'2d' | 'acrylic'>('2d');

  return (
    <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
      <section className="brutal-card overflow-hidden">
        <div className="bg-[var(--surface-2)] border-b-2 border-[var(--border-col)] px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-xs font-bold uppercase">
            Prévia Vetorial Instantânea
          </span>
          <div className="flex items-center gap-1" role="group" aria-label="Modo de visualização">
            <button
              type="button"
              aria-pressed={previewTab === '2d'}
              onClick={() => setPreviewTab('2d')}
              className={`min-h-[44px] px-3 py-1.5 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
                previewTab === '2d'
                  ? 'bg-[var(--accent)] text-[#0C0C0C]'
                  : 'bg-[var(--surface)]'
              }`}
            >
              Vetor 2D
            </button>
            <button
              type="button"
              aria-pressed={previewTab === 'acrylic'}
              onClick={() => setPreviewTab('acrylic')}
              className={`min-h-[44px] px-3 py-1.5 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
                previewTab === 'acrylic'
                  ? 'bg-[var(--accent)] text-[#0C0C0C]'
                  : 'bg-[var(--surface)]'
              }`}
            >
              Display Balcão
            </button>
          </div>
        </div>

        {/* Palco do QR Code */}
        <div className="p-6 min-h-[310px] flex flex-col items-center justify-center bg-[var(--bg)]">
          {previewError ? (
            <div
              role="alert"
              className="brutal-card p-5 max-w-sm text-center space-y-2 border-2 border-[var(--error)]"
            >
              <AlertTriangle className="w-10 h-10 mx-auto text-[var(--error)]" />
              <div className="font-display text-sm uppercase text-[var(--error)]">
                Capacidade do QR Code Excedida
              </div>
              <p className="text-xs font-mono-tabular text-[var(--fg)] leading-relaxed">
                {previewError}
              </p>
            </div>
          ) : !previewSvg ? (
            <div className="text-center space-y-2 text-[var(--fg-muted)] p-6">
              <QrCode className="w-12 h-12 mx-auto opacity-40" />
              <div className="font-display text-sm uppercase">Aguardando Dados</div>
              <p className="text-xs">
                Preencha os campos ao lado para visualizar o QR Code em tempo real.
              </p>
            </div>
          ) : previewTab === '2d' ? (
            <div
              className={`p-3 bg-white border-2 border-[#0C0C0C] shadow-[5px_5px_0px_#0C0C0C] max-w-[240px] w-full [&>svg]:w-full [&>svg]:h-auto [&>svg]:block ${
                transparentBg ? 'checkerboard-bg' : ''
              }`}
              dangerouslySetInnerHTML={{ __html: previewSvg }}
            />
          ) : (
            <div className="relative bg-[var(--surface)] border-2 border-[var(--border-col)] shadow-[6px_6px_0px_var(--shadow-col)] p-5 max-w-[260px] w-full flex flex-col items-center space-y-3">
              <div className="w-full flex items-center justify-between text-[10px] font-mono-tabular font-bold uppercase border-b border-[var(--border-col)] pb-1.5">
                <span>QR PRO DISPLAY</span>
                <span>{currentType.toUpperCase()}</span>
              </div>
              <div
                className="p-2 bg-white border border-[#0C0C0C] w-48 [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                dangerouslySetInnerHTML={{ __html: previewSvg }}
              />
              <div className="w-full py-1.5 px-2 bg-[var(--accent)] text-[#0C0C0C] border border-[#0C0C0C] font-mono-tabular font-extrabold text-xs text-center uppercase">
                {frameText || 'ESCANEIE COM A CÂMERA'}
              </div>
            </div>
          )}
        </div>

        {/* Ações Rápidas Diretas */}
        <div className="p-4 bg-[var(--surface)] border-t-2 border-[var(--border-col)] space-y-2.5">
          <button
            type="button"
            disabled={!previewSvg}
            onClick={onCopyPreviewImage}
            className="brutal-btn min-h-[44px] w-full py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4" />
            Copiar Imagem PNG (Ctrl+V)
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!previewSvg}
              onClick={() => onDownloadPreview('svg')}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar SVG Vetor
            </button>
            <button
              type="button"
              disabled={!previewSvg}
              onClick={() => onDownloadPreview('png')}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              Baixar PNG ({pngRes}px)
            </button>
          </div>

          {currentType === 'pix' && previewPayload && !previewError && (
            <button
              type="button"
              onClick={onCopyPixPayload}
              className="brutal-btn min-h-[44px] w-full py-2 px-3 bg-[#32BCAD] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Copy className="w-3.5 h-3.5" />
              Copiar Chave PIX Copia e Cola
            </button>
          )}
        </div>
      </section>

      {/* Botão de Geração de Lote + Pacote ZIP */}
      <div className="brutal-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-xs font-bold uppercase">
            Processamento em Lote & ZIP
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Formato do pacote ZIP">
            {(['svg', 'png'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                aria-pressed={exportFormat === fmt}
                onClick={() => setExportFormat(fmt)}
                className={`min-h-[44px] px-3 py-1.5 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
                  exportFormat === fmt
                    ? 'bg-[#FACC15] text-[#0C0C0C]'
                    : 'bg-[var(--surface)]'
                }`}
              >
                ZIP .{fmt}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={isGeneratingBatch}
            onClick={onGenerateBatch}
            className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[#FACC15] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Sparkles className={`w-4 h-4 shrink-0 ${isGeneratingBatch ? 'animate-spin' : ''}`} />
            {isGeneratingBatch ? `Gerando (${batchProgress}%)...` : 'Gerar Grade em Lote'}
          </button>
          <button
            type="button"
            disabled={generatedBatchCount === 0 || isExportingZip}
            onClick={onDownloadAllZip}
            className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Archive className="w-4 h-4 shrink-0" />
            Baixar ZIP ({generatedBatchCount})
          </button>
        </div>

        <label
          htmlFor="qr_incognito_toggle"
          className="flex items-center gap-2 cursor-pointer pt-1 min-h-[44px]"
        >
          <input
            id="qr_incognito_toggle"
            type="checkbox"
            checked={incognito}
            onChange={(e) => setIncognito(e.target.checked)}
            className="w-4 h-4 accent-[#25D366]"
          />
          <span className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
            Modo Incógnito (Não registrar no histórico local)
          </span>
        </label>
      </div>
    </div>
  );
};
