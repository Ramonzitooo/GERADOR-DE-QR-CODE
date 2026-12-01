import React, { useState, useEffect } from 'react';
import {
  QrCode,
  Copy,
  Download,
  Archive,
  Sparkles,
  AlertTriangle,
  Share2,
  Printer,
  CheckCircle2,
  ScanSearch,
  Ruler,
  Cpu,
} from 'lucide-react';
import { QREncodingMode, getRecommendedPrintSizeCm } from '../utils/qrEngine';
import { QRProtocolType } from '../utils/qrProtocols';
import { verifyQrSvgReadability, OpticalReadabilityResult } from '../lib/exportUtils';

export interface QrDensityIndicator {
  version: number;
  size: number;
  encodingMode?: QREncodingMode;
  label: string;
  hint: string;
  fillPercent: number;
  tone: 'good' | 'balanced' | 'dense' | 'max';
}

const PRINT_DISTANCE_PRESETS: { meters: number; label: string }[] = [
  { meters: 0.3, label: 'Mesa 30cm' },
  { meters: 1, label: 'Balcão 1m' },
  { meters: 3, label: 'Vitrine 3m' },
  { meters: 5, label: 'Banner 5m' },
];

const ENCODING_MODE_BADGE: Record<QREncodingMode, { label: string; toneClass: string }> = {
  numeric: {
    label: 'Modo Numérico · Ultra-compacto',
    toneClass: 'bg-emerald-200 dark:bg-emerald-950/70 text-[var(--fg)]',
  },
  alphanumeric: {
    label: 'Modo Alfanumérico · -35% módulos',
    toneClass: 'bg-cyan-200 dark:bg-cyan-950/70 text-[var(--fg)]',
  },
  byte: {
    label: 'Modo UTF-8 · Completo',
    toneClass: 'bg-[var(--surface-2)] text-[var(--fg)]',
  },
};

export interface PreviewStageProps {
  currentType: QRProtocolType;
  previewPayload: string | null;
  previewSvg: string | null;
  previewError: string | null;
  qrDensityInfo: QrDensityIndicator | null;
  bgColor: string;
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
  onSharePreview: () => void;
  onPrintSign: () => void;
  onGenerateBatch: () => void;
  onDownloadAllZip: () => void;
}

export const PreviewStage: React.FC<PreviewStageProps> = ({
  currentType,
  previewPayload,
  previewSvg,
  previewError,
  qrDensityInfo,
  bgColor,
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
  onSharePreview,
  onPrintSign,
  onGenerateBatch,
  onDownloadAllZip,
}) => {
  const [previewTab, setPreviewTab] = useState<'2d' | 'acrylic'>('2d');
  const [printDistanceM, setPrintDistanceM] = useState<number>(1);
  const [isTestingOptical, setIsTestingOptical] = useState(false);
  const [opticalResult, setOpticalResult] = useState<OpticalReadabilityResult | null>(null);

  // Limpa o resultado do teste óptico anterior sempre que o desenho do QR muda
  useEffect(() => {
    setOpticalResult(null);
  }, [previewSvg, bgColor, transparentBg]);

  const handleRunOpticalTest = async () => {
    if (!previewSvg || isTestingOptical) return;
    setIsTestingOptical(true);
    try {
      const res = await verifyQrSvgReadability(
        previewSvg,
        transparentBg ? '#FFFFFF' : bgColor
      );
      setOpticalResult(res);
    } finally {
      setIsTestingOptical(false);
    }
  };

  const densityBarColor =
    qrDensityInfo?.tone === 'good'
      ? '#25D366'
      : qrDensityInfo?.tone === 'balanced'
      ? '#00CFFF'
      : qrDensityInfo?.tone === 'dense'
      ? '#FACC15'
      : '#F87171';

  return (
    <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
      <section className="brutal-card overflow-hidden">
        <div className="bg-[var(--surface-2)] border-b-2 border-[var(--border-col)] px-4 py-2.5 flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-xs font-bold uppercase">
            Prévia em Tempo Real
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
              Placa Balcão
            </button>
          </div>
        </div>

        {/* Palco do QR Code */}
        <div className="p-6 min-h-[300px] flex flex-col items-center justify-center bg-[var(--bg)] gap-4">
          {previewError ? (
            <div
              role="alert"
              className="brutal-card p-5 max-w-sm text-center space-y-2 border-2 border-[var(--error)]"
            >
              <AlertTriangle className="w-10 h-10 mx-auto text-[var(--error)]" />
              <div className="font-display text-sm uppercase text-[var(--error)]">
                Texto Muito Longo para um Único QR Code
              </div>
              <p className="text-xs font-mono-tabular text-[var(--fg)] leading-relaxed">
                {previewError}
              </p>
            </div>
          ) : !previewSvg ? (
            <div className="text-center space-y-2 text-[var(--fg-muted)] p-6">
              <QrCode className="w-12 h-12 mx-auto opacity-40" />
              <div className="font-display text-sm uppercase text-[var(--fg)]">
                Seu QR Code Aparece Aqui
              </div>
              <p className="text-xs leading-relaxed max-w-xs mx-auto">
                Complete os dados no painel ao lado para visualizar, testar a câmera e baixar seu
                código na hora.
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
                <span>PLACA DE BALCÃO</span>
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

          {/* Indicador de Densidade, Modo ISO 18004 e Calculadora de Impressão (Regra 10:1) */}
          {previewSvg && qrDensityInfo && !previewError && (() => {
            const modeKey: QREncodingMode = qrDensityInfo.encodingMode || 'byte';
            const modeBadge = ENCODING_MODE_BADGE[modeKey] || ENCODING_MODE_BADGE.byte;
            const printRec = getRecommendedPrintSizeCm(qrDensityInfo.version, printDistanceM);
            return (
              <div className="w-full max-w-[340px] space-y-2">
                <div className="bg-[var(--surface)] border border-[var(--border-col)] px-3 py-2 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1.5 font-mono-tabular text-[11px]">
                    <span
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 border border-[var(--border-col)] font-bold ${modeBadge.toneClass}`}
                    >
                      <Cpu className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {modeBadge.label}
                    </span>
                    <span className="text-[var(--fg-muted)] shrink-0 font-bold">
                      V{qrDensityInfo.version} · {qrDensityInfo.size}×{qrDensityInfo.size}
                    </span>
                  </div>
                  <div className="font-mono-tabular text-[11px] font-bold">
                    {qrDensityInfo.label}
                  </div>
                  <div
                    className="w-full h-1.5 bg-[var(--surface-2)] border border-[var(--border-col)] overflow-hidden"
                    aria-hidden="true"
                  >
                    <div
                      className="h-full transition-all duration-200"
                      style={{
                        width: `${qrDensityInfo.fillPercent}%`,
                        backgroundColor: densityBarColor,
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-[var(--fg-muted)] leading-snug">
                    {qrDensityInfo.hint}
                  </p>
                </div>

                {/* Calculadora de Distância de Impressão (Regra 10:1) */}
                <div className="bg-[var(--surface)] border border-[var(--border-col)] px-3 py-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 font-mono-tabular text-[11px] font-bold uppercase">
                    <span className="flex items-center gap-1.5">
                      <Ruler className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Tamanho para Impressão (10:1)
                    </span>
                    <span className="text-[var(--fg-muted)]">{printRec.densityLabel}</span>
                  </div>

                  <div
                    className="grid grid-cols-2 sm:grid-cols-4 gap-1"
                    role="group"
                    aria-label="Distância estimada de leitura do QR Code"
                  >
                    {PRINT_DISTANCE_PRESETS.map((preset) => (
                      <button
                        key={preset.meters}
                        type="button"
                        aria-pressed={printDistanceM === preset.meters}
                        onClick={() => setPrintDistanceM(preset.meters)}
                        className={`min-h-[44px] px-1.5 py-1 text-[10px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
                          printDistanceM === preset.meters
                            ? 'bg-[#FACC15] text-[#0C0C0C]'
                            : 'bg-[var(--surface-2)] text-[var(--fg)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  <div
                    role="status"
                    aria-live="polite"
                    className="flex flex-wrap items-center justify-between gap-2 pt-0.5 font-mono-tabular text-xs"
                  >
                    <span>
                      Mínimo:{' '}
                      <strong className="text-[var(--fg)]">
                        {printRec.minCm.toFixed(1).replace('.', ',')} cm
                      </strong>
                    </span>
                    <span>
                      Ideal:{' '}
                      <strong className="px-1.5 py-0.5 bg-[var(--accent)] text-[#0C0C0C] border border-[#0C0C0C]">
                        {printRec.idealCm.toFixed(1).replace('.', ',')} cm
                      </strong>
                    </span>
                    <span className="text-[10px] text-[var(--fg-muted)] w-full">
                      Módulo mínimo: {printRec.moduleMm.toFixed(2).replace('.', ',')} mm (quadrado
                      individual)
                    </span>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>

        {/* Diagnóstico do Teste de Leitura Óptica */}
        {opticalResult && (
          <div
            role="status"
            aria-live="polite"
            className={`mx-4 mb-3 p-3 border-2 border-[var(--border-col)] text-xs space-y-1 ${
              opticalResult.readable && !opticalResult.invertedOnly
                ? 'bg-emerald-100 dark:bg-emerald-950/60'
                : opticalResult.readable && opticalResult.invertedOnly
                ? 'bg-amber-100 dark:bg-amber-950/60'
                : 'bg-red-100 dark:bg-red-950/60'
            }`}
          >
            <div className="font-mono-tabular font-extrabold uppercase flex items-center gap-1.5">
              {opticalResult.readable ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[var(--success)]" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-[var(--error)]" />
              )}
              <span>
                {opticalResult.readable && !opticalResult.invertedOnly
                  ? 'Leitura Óptica Confirmada ✓'
                  : opticalResult.readable && opticalResult.invertedOnly
                  ? 'Leitura Confirmada · Cores Invertidas'
                  : 'Falha na Leitura Óptica — Ajuste Recomendado'}
              </span>
            </div>
            <p className="leading-relaxed text-[var(--fg)]">{opticalResult.diagnosis}</p>
          </div>
        )}

        {/* Ações Rápidas Diretas */}
        <div className="p-4 bg-[var(--surface)] border-t-2 border-[var(--border-col)] space-y-2.5">
          <button
            type="button"
            disabled={!previewSvg}
            onClick={onCopyPreviewImage}
            className="brutal-btn min-h-[44px] w-full py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4 shrink-0" />
            Copiar Imagem PNG (Ctrl+V)
          </button>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!previewSvg}
              onClick={() => onDownloadPreview('svg')}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Baixar Vetor .SVG
            </button>
            <button
              type="button"
              disabled={!previewSvg}
              onClick={() => onDownloadPreview('png')}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              Baixar .PNG ({pngRes}px)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!previewSvg || isTestingOptical}
              onClick={handleRunOpticalTest}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface-2)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <ScanSearch className="w-3.5 h-3.5 shrink-0" />
              {isTestingOptical ? 'Verificando...' : 'Testar Leitura Óptica'}
            </button>
            <button
              type="button"
              disabled={!previewSvg}
              onClick={onSharePreview}
              className="brutal-btn min-h-[44px] py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5 shrink-0" />
              Compartilhar
            </button>
          </div>

          <button
            type="button"
            disabled={!previewSvg}
            onClick={onPrintSign}
            className="brutal-btn min-h-[44px] w-full py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
          >
            <Printer className="w-4 h-4 shrink-0" />
            Imprimir Placa Balcão (A5 / A4)
          </button>

          {currentType === 'pix' && previewPayload && !previewError && (
            <button
              type="button"
              onClick={onCopyPixPayload}
              className="brutal-btn min-h-[44px] w-full py-2 px-3 bg-[#32BCAD] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Copy className="w-3.5 h-3.5 shrink-0" />
              Copiar Código PIX Copia e Cola
            </button>
          )}
        </div>
      </section>

      {/* Botão de Geração de Lote + Pacote ZIP */}
      <div className="brutal-card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono-tabular text-xs font-bold uppercase">
            Criação em Lote & Pacote ZIP
          </span>
          <div className="flex items-center gap-1.5" role="group" aria-label="Formato dos arquivos no pacote ZIP">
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
          className="flex items-center gap-2.5 cursor-pointer pt-1 min-h-[44px]"
        >
          <input
            id="qr_incognito_toggle"
            type="checkbox"
            checked={incognito}
            onChange={(e) => setIncognito(e.target.checked)}
            className="w-4 h-4 accent-[#25D366]"
          />
          <span className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
            Modo Privacidade (não salvar histórico neste navegador)
          </span>
        </label>
      </div>
    </div>
  );
};
