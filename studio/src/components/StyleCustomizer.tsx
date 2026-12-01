import React, { useRef } from 'react';
import { Upload, Trash2, RotateCcw, ArrowLeftRight, X } from 'lucide-react';
import {
  ErrorCorrectionLevel,
  ModuleStyle,
  EyeStyle,
  FrameStyle,
} from '../utils/qrEngine';

export interface StylePreset {
  id: string;
  name: string;
  fg: string;
  bg: string;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
}

export const STYLE_PRESETS: StylePreset[] = [
  { id: 'classic', name: 'Clássico', fg: '#000000', bg: '#FFFFFF', moduleStyle: 'square', eyeStyle: 'square' },
  { id: 'whatsapp', name: 'Verde Zap', fg: '#075E54', bg: '#FFFFFF', moduleStyle: 'rounded', eyeStyle: 'rounded' },
  { id: 'pix', name: 'PIX Turquesa', fg: '#1B6B63', bg: '#FFFFFF', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'cyber', name: 'Violeta', fg: '#3B0764', bg: '#F3E8FF', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'industrial', name: 'Industrial', fg: '#0C0C0C', bg: '#FACC15', moduleStyle: 'square', eyeStyle: 'square' },
  { id: 'minimal', name: 'Grafite', fg: '#1E293B', bg: '#F8FAFC', moduleStyle: 'rounded', eyeStyle: 'square' },
];

const PROTECTION_OPTIONS: {
  id: ErrorCorrectionLevel;
  shortLabel: string;
  ariaLabel: string;
  description: string;
}[] = [
  {
    id: 'L',
    shortLabel: 'L · 7%',
    ariaLabel: 'Proteção de leitura leve L (recupera até 7%)',
    description:
      'Leve (7%): gera quadrados maiores e menos densos. Indicado para links longos exibidos em telas limpas.',
  },
  {
    id: 'M',
    shortLabel: 'M · 15%',
    ariaLabel: 'Proteção de leitura padrão M (recupera até 15%)',
    description:
      'Padrão recomendado (15%): ótimo equilíbrio entre velocidade de foco na câmera e resistência no papel.',
  },
  {
    id: 'Q',
    shortLabel: 'Q · 25%',
    ariaLabel: 'Proteção de leitura reforçada Q (recupera até 25%)',
    description:
      'Reforçada (25%): recomendada para cardápios de mesa, crachás e adesivos sujeitos a reflexo ou dobra leve.',
  },
  {
    id: 'H',
    shortLabel: 'H · 30%',
    ariaLabel: 'Proteção de leitura máxima H (recupera até 30%, ideal para logotipos)',
    description:
      'Máxima (30%): suporta logotipo central e resiste a riscos ou desgaste em embalagens e placas externas.',
  },
];

export interface StyleCustomizerProps {
  fgColor: string;
  setFgColor: (v: string) => void;
  bgColor: string;
  setBgColor: (v: string) => void;
  transparentBg: boolean;
  setTransparentBg: (v: boolean) => void;
  eyeColor: string;
  setEyeColor: (v: string) => void;
  gradientEnabled: boolean;
  setGradientEnabled: (v: boolean) => void;
  gradientColor2: string;
  setGradientColor2: (v: string) => void;
  gradientAngle: number;
  setGradientAngle: (v: number) => void;
  moduleStyle: ModuleStyle;
  setModuleStyle: (v: ModuleStyle) => void;
  eyeStyle: EyeStyle;
  setEyeStyle: (v: EyeStyle) => void;
  frameStyle: FrameStyle;
  setFrameStyle: (v: FrameStyle) => void;
  frameText: string;
  setFrameText: (v: string) => void;
  ecl: ErrorCorrectionLevel;
  setEcl: (v: ErrorCorrectionLevel) => void;
  logoDataUrl: string | null;
  logoFileName: string;
  onUploadLogoFile: (file: File) => void;
  onRemoveLogo: () => void;
  pngRes: number;
  setPngRes: (v: number) => void;
  contrastRatio: number;
  isInvertedLightOnDark: boolean;
  onResetStyle: () => void;
  onInvertColors: () => void;
}

export const StyleCustomizer: React.FC<StyleCustomizerProps> = ({
  fgColor,
  setFgColor,
  bgColor,
  setBgColor,
  transparentBg,
  setTransparentBg,
  eyeColor,
  setEyeColor,
  gradientEnabled,
  setGradientEnabled,
  gradientColor2,
  setGradientColor2,
  gradientAngle,
  setGradientAngle,
  moduleStyle,
  setModuleStyle,
  eyeStyle,
  setEyeStyle,
  frameStyle,
  setFrameStyle,
  frameText,
  setFrameText,
  ecl,
  setEcl,
  logoDataUrl,
  logoFileName,
  onUploadLogoFile,
  onRemoveLogo,
  pngRes,
  setPngRes,
  contrastRatio,
  isInvertedLightOnDark,
  onResetStyle,
  onInvertColors,
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const activeEcl = logoDataUrl ? 'H' : ecl;
  const activeProtectionInfo =
    PROTECTION_OPTIONS.find((item) => item.id === activeEcl) || PROTECTION_OPTIONS[1];

  return (
    <section className="brutal-card p-5 sm:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-col)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 bg-[var(--accent)] text-[#0C0C0C] font-mono-tabular text-xs font-extrabold border border-[var(--border-col)]">
            02
          </span>
          <h2 className="font-display text-base uppercase">
            Aparência, Cores & Moldura
          </h2>
        </div>

        <button
          type="button"
          onClick={onResetStyle}
          aria-label="Restaurar estilo visual padrão do QR Code"
          className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Restaurar Padrão
        </button>
      </div>

      {/* Combinações Prontas */}
      <div>
        <span className="block font-mono-tabular text-xs font-bold uppercase mb-2">
          Estilos Prontos (1 Clique)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {STYLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setFgColor(p.fg);
                setBgColor(p.bg);
                setModuleStyle(p.moduleStyle);
                setEyeStyle(p.eyeStyle);
                setTransparentBg(false);
                setGradientEnabled(false);
                setEyeColor('');
              }}
              className="brutal-btn min-h-[44px] px-2.5 py-2 bg-[var(--surface)] text-xs font-bold flex items-center gap-2"
            >
              <span
                className="w-3.5 h-3.5 border border-[#0C0C0C] shrink-0"
                style={{ backgroundColor: p.fg }}
              />
              <span className="truncate">{p.name}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Módulos e Olhos */}
      <div className="space-y-4">
        <div>
          <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
            Formato dos Quadrados Internos
          </span>
          <div
            className="grid grid-cols-2 sm:grid-cols-5 gap-1.5"
            role="group"
            aria-label="Formato dos quadrados internos"
          >
            {(
              [
                { id: 'square', label: 'Quadrado' },
                { id: 'rounded', label: 'Arredondado' },
                { id: 'dots', label: 'Círculos' },
                { id: 'diamond', label: 'Losango' },
                { id: 'classy', label: 'Clássico' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={moduleStyle === m.id}
                onClick={() => setModuleStyle(m.id)}
                className={`brutal-btn min-h-[44px] py-2 px-1.5 text-xs font-bold uppercase ${
                  moduleStyle === m.id
                    ? 'bg-[var(--accent)] text-[#0C0C0C]'
                    : 'bg-[var(--surface)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
          <div>
            <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
              Cantos de Alinhamento (Olhos)
            </span>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Cantos de alinhamento do QR Code">
              {(
                [
                  { id: 'square', label: 'Reto' },
                  { id: 'rounded', label: 'Curvo' },
                  { id: 'circle', label: 'Redondo' },
                ] as const
              ).map((e) => (
                <button
                  key={e.id}
                  type="button"
                  aria-pressed={eyeStyle === e.id}
                  onClick={() => setEyeStyle(e.id)}
                  className={`brutal-btn min-h-[44px] py-2 px-1.5 text-xs font-bold uppercase ${
                    eyeStyle === e.id
                      ? 'bg-[var(--accent)] text-[#0C0C0C]'
                      : 'bg-[var(--surface)]'
                  }`}
                >
                  {e.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
              Cor Independente dos Olhos (Opcional)
            </span>
            <div className="flex items-center gap-2">
              <div className="brutal-input px-2.5 py-1.5 flex items-center gap-2.5 flex-1 min-h-[44px]">
                <input
                  id="qr_eye_color"
                  type="color"
                  value={eyeColor || fgColor}
                  onChange={(e) => setEyeColor(e.target.value)}
                  aria-label="Cor independente dos olhos do QR Code"
                  className="w-8 h-8 border border-[var(--border-col)] cursor-pointer bg-transparent shrink-0"
                />
                <label htmlFor="qr_eye_color" className="text-xs font-mono-tabular cursor-pointer truncate">
                  <div className="font-bold uppercase">
                    {eyeColor ? eyeColor.toUpperCase() : 'Igual ao código'}
                  </div>
                </label>
              </div>
              {eyeColor && (
                <button
                  type="button"
                  onClick={() => setEyeColor('')}
                  aria-label="Limpar cor independente dos olhos"
                  title="Voltar olhos para a cor principal"
                  className="brutal-btn min-h-[44px] min-w-[44px] px-2.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Limpar</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Cores + Inverter Cores + Verificador WCAG */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="brutal-input p-2.5 flex items-center gap-3">
            <input
              id="qr_fg_color"
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              aria-label="Cor do código (quadrados)"
              className="w-10 h-10 border border-[var(--border-col)] cursor-pointer bg-transparent shrink-0"
            />
            <label htmlFor="qr_fg_color" className="text-xs font-mono-tabular cursor-pointer">
              <div className="font-bold uppercase">{fgColor.toUpperCase()}</div>
              <div className="text-[var(--fg-muted)]">Cor do Código</div>
            </label>
          </div>

          <div
            className={`brutal-input p-2.5 flex items-center gap-3 ${
              transparentBg ? 'opacity-40 pointer-events-none' : ''
            }`}
          >
            <input
              id="qr_bg_color"
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              aria-label="Cor do fundo do QR Code"
              className="w-10 h-10 border border-[var(--border-col)] cursor-pointer bg-transparent shrink-0"
            />
            <label htmlFor="qr_bg_color" className="text-xs font-mono-tabular cursor-pointer">
              <div className="font-bold uppercase">{bgColor.toUpperCase()}</div>
              <div className="text-[var(--fg-muted)]">Cor do Fundo</div>
            </label>
          </div>
        </div>

        {/* Gradiente Linear */}
        <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-3">
          <label
            htmlFor="qr_gradient_enabled"
            className="flex items-center justify-between gap-2 cursor-pointer min-h-[44px]"
          >
            <span className="flex items-center gap-2.5">
              <input
                id="qr_gradient_enabled"
                type="checkbox"
                checked={gradientEnabled}
                onChange={(e) => setGradientEnabled(e.target.checked)}
                className="w-4 h-4 accent-[#25D366]"
              />
              <span className="font-mono-tabular text-xs font-bold uppercase">
                Ativar Gradiente Linear no Código
              </span>
            </span>
            <span
              className="w-12 h-4 border border-[var(--border-col)] shrink-0"
              aria-hidden="true"
              style={{
                background: gradientEnabled
                  ? `linear-gradient(${gradientAngle}deg, ${fgColor}, ${gradientColor2})`
                  : fgColor,
              }}
            />
          </label>

          {gradientEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="brutal-input p-2 flex items-center gap-3 bg-[var(--surface)]">
                <input
                  id="qr_gradient_color2"
                  type="color"
                  value={gradientColor2}
                  onChange={(e) => setGradientColor2(e.target.value)}
                  aria-label="Segunda cor do gradiente linear"
                  className="w-9 h-9 border border-[var(--border-col)] cursor-pointer bg-transparent shrink-0"
                />
                <label htmlFor="qr_gradient_color2" className="text-xs font-mono-tabular cursor-pointer">
                  <div className="font-bold uppercase">{gradientColor2.toUpperCase()}</div>
                  <div className="text-[var(--fg-muted)]">2ª Cor do Gradiente</div>
                </label>
              </div>

              <div>
                <span className="block font-mono-tabular text-[11px] font-bold uppercase mb-1">
                  Ângulo do Gradiente
                </span>
                <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Ângulo do gradiente linear">
                  {[0, 45, 90, 135].map((angle) => (
                    <button
                      key={angle}
                      type="button"
                      aria-pressed={gradientAngle === angle}
                      onClick={() => setGradientAngle(angle)}
                      className={`brutal-btn min-h-[44px] py-1.5 px-1 text-xs font-mono-tabular font-bold ${
                        gradientAngle === angle
                          ? 'bg-[var(--accent)] text-[#0C0C0C]'
                          : 'bg-[var(--surface)]'
                      }`}
                    >
                      {angle}°
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onInvertColors}
              aria-label="Inverter cor do código com a cor de fundo"
              className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Inverter Cores
            </button>

            <label
              htmlFor="qr_transparent_bg"
              className="flex items-center gap-2 cursor-pointer min-h-[44px]"
            >
              <input
                id="qr_transparent_bg"
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                className="w-4 h-4 accent-[#25D366]"
              />
              <span className="font-mono-tabular text-xs font-bold uppercase">
                Fundo Transparente
              </span>
            </label>
          </div>

          <div className="flex items-center gap-2 font-mono-tabular text-xs">
            <span>Contraste: {contrastRatio.toFixed(1)}:1</span>
            <span aria-hidden="true">·</span>
            <span
              className={`font-bold ${
                contrastRatio >= 4.5
                  ? 'text-[var(--success)]'
                  : contrastRatio >= 3
                  ? 'text-[var(--warn)]'
                  : 'text-[var(--error)]'
              }`}
            >
              {contrastRatio >= 4.5
                ? 'Leitura Ideal'
                : contrastRatio >= 3
                ? 'Atenção no Papel'
                : 'Contraste Fraco'}
            </span>
          </div>
        </div>

        {isInvertedLightOnDark && (
          <div
            role="status"
            className="p-3 bg-amber-100 dark:bg-amber-950/60 border border-[var(--border-col)] text-xs leading-relaxed"
          >
            <strong>Cores invertidas (código claro em fundo escuro):</strong> câmeras modernas leem
            normalmente, mas alguns leitores bancários de PIX exigem código escuro sobre fundo
            claro. Clique em <strong>Inverter Cores</strong> se quiser compatibilidade universal.
          </div>
        )}
      </div>

      {/* Moldura & Chamada para Ação */}
      <div className="space-y-3 pt-2 border-t border-[var(--border-col)]/20">
        <span className="block font-mono-tabular text-xs font-bold uppercase">
          Moldura com Frase de Chamada
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5" role="group" aria-label="Estilo da moldura">
          {(
            [
              { id: 'none', label: 'Sem Moldura' },
              { id: 'badge-bottom', label: 'Faixa Inferior' },
              { id: 'badge-top', label: 'Faixa Superior' },
              { id: 'brutalist-card', label: 'Placa Sólida' },
              { id: 'minimal-card', label: 'Placa Suave' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={frameStyle === f.id}
              onClick={() => setFrameStyle(f.id)}
              className={`brutal-btn min-h-[44px] py-2 px-2 text-xs font-bold uppercase ${
                frameStyle === f.id
                  ? 'bg-[var(--accent)] text-[#0C0C0C]'
                  : 'bg-[var(--surface)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {frameStyle !== 'none' && (
          <div className="space-y-2">
            <label
              htmlFor="qr_frame_text"
              className="block font-mono-tabular text-xs font-bold uppercase"
            >
              Frase da Moldura (Até 32 caracteres)
            </label>
            <input
              id="qr_frame_text"
              type="text"
              maxLength={32}
              value={frameText}
              onChange={(e) => setFrameText(e.target.value)}
              placeholder="ESCANEIE AQUI"
              aria-label="Frase de chamada da moldura"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-xs font-mono-tabular uppercase"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                'ESCANEIE AQUI',
                'PAGUE COM PIX',
                'CHAME NO WHATSAPP',
                'CONECTE AO WI-FI',
                'ACESSE O CARDÁPIO',
                'SALVE MEU CONTATO',
              ].map((cta) => (
                <button
                  key={cta}
                  type="button"
                  onClick={() => setFrameText(cta)}
                  className="min-h-[44px] px-2.5 py-1.5 text-[11px] font-mono-tabular font-bold bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C]"
                >
                  {cta}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Logo Central + Proteção de Leitura + Resolução */}
      <div className="space-y-4 pt-2 border-t border-[var(--border-col)]/20">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="qr_logo_upload_input"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1.5"
            >
              Marca / Logotipo no Centro (Opcional · Máx 2 MB)
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => logoInputRef.current?.click()}
                className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                Enviar Marca
              </button>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={onRemoveLogo}
                  aria-label="Remover logotipo central"
                  title="Remover logotipo central"
                  className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--error)] flex items-center justify-center shrink-0"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
              <span className="text-xs font-mono-tabular text-[var(--fg-muted)] truncate">
                {logoFileName || 'Nenhuma imagem'}
              </span>
            </div>
            <input
              id="qr_logo_upload_input"
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/svg+xml,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onUploadLogoFile(file);
                e.target.value = '';
              }}
            />
          </div>

          <div>
            <label
              htmlFor="qr_png_res_select"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1.5"
            >
              Qualidade da Imagem PNG
            </label>
            <select
              id="qr_png_res_select"
              value={pngRes}
              onChange={(e) => setPngRes(Number(e.target.value))}
              aria-label="Qualidade e tamanho da imagem PNG exportada"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-xs font-mono-tabular font-bold"
            >
              <option value={400}>400 px · Sites e Mensagens Rápidas</option>
              <option value={800}>800 px · Redes Sociais e Slides</option>
              <option value={1200}>1200 px · Impressão Nítida (300 DPI)</option>
              <option value={2400}>2400 px · Placas de Balcão e Adesivos</option>
              <option value={3600}>3600 px · Banners e Gráfica Profissional</option>
            </select>
          </div>
        </div>

        <div>
          <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
            Proteção de Leitura (Correção de Erro)
          </span>
          <div
            className="grid grid-cols-2 sm:grid-cols-4 gap-1.5"
            role="group"
            aria-label="Nível de proteção de leitura do QR Code"
          >
            {PROTECTION_OPTIONS.map((opt) => {
              const isSelected = activeEcl === opt.id;
              const isLockedByLogo = Boolean(logoDataUrl && opt.id !== 'H');
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isLockedByLogo}
                  aria-label={opt.ariaLabel}
                  aria-pressed={isSelected}
                  onClick={() => setEcl(opt.id)}
                  className={`brutal-btn min-h-[44px] px-2.5 py-2 text-xs font-mono-tabular font-bold ${
                    isSelected
                      ? 'bg-[#FACC15] text-[#0C0C0C]'
                      : 'bg-[var(--surface)]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-[var(--fg-muted)] mt-2 leading-relaxed">
            {logoDataUrl
              ? 'Proteção Máxima (H · 30%) ativada automaticamente para garantir leitura instantânea mesmo com sua marca no centro.'
              : activeProtectionInfo.description}
          </p>
        </div>
      </div>
    </section>
  );
};
