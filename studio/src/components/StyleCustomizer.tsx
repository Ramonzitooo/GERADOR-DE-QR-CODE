import React, { useRef } from 'react';
import { Upload, Trash2 } from 'lucide-react';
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
  { id: 'whatsapp', name: 'Zap Verde', fg: '#075E54', bg: '#FFFFFF', moduleStyle: 'rounded', eyeStyle: 'rounded' },
  { id: 'pix', name: 'PIX Ciano', fg: '#1B6B63', bg: '#FFFFFF', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'cyber', name: 'Violeta', fg: '#3B0764', bg: '#F3E8FF', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'industrial', name: 'Industrial', fg: '#0C0C0C', bg: '#FACC15', moduleStyle: 'square', eyeStyle: 'square' },
  { id: 'minimal', name: 'Grafite', fg: '#1E293B', bg: '#F8FAFC', moduleStyle: 'rounded', eyeStyle: 'square' },
];

const ECC_LABELS: Record<ErrorCorrectionLevel, string> = {
  L: 'Nível de correção de erro L (Baixo, ~7%)',
  M: 'Nível de correção de erro M (Médio, ~15%)',
  Q: 'Nível de correção de erro Q (Quartil, ~25%)',
  H: 'Nível de correção de erro H (Alto, ~30%)',
};

export interface StyleCustomizerProps {
  fgColor: string;
  setFgColor: (v: string) => void;
  bgColor: string;
  setBgColor: (v: string) => void;
  transparentBg: boolean;
  setTransparentBg: (v: boolean) => void;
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
}

export const StyleCustomizer: React.FC<StyleCustomizerProps> = ({
  fgColor,
  setFgColor,
  bgColor,
  setBgColor,
  transparentBg,
  setTransparentBg,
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
}) => {
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const activeEcl = logoDataUrl ? 'H' : ecl;

  return (
    <section className="brutal-card p-5 sm:p-6 space-y-5">
      <div className="flex items-center justify-between border-b-2 border-[var(--border-col)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 bg-[var(--accent)] text-[#0C0C0C] font-mono-tabular text-xs font-extrabold border border-[var(--border-col)]">
            02
          </span>
          <h2 className="font-display text-base uppercase">
            Estilo Visual, Cores & Moldura CTA
          </h2>
        </div>
      </div>

      {/* Presets Rápidos */}
      <div>
        <span className="block font-mono-tabular text-xs font-bold uppercase mb-2">
          Presets de Estilo (1 Clique)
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
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
            Geometria dos Módulos
          </span>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Geometria dos Módulos">
            {(
              [
                { id: 'square', label: 'Quadrado' },
                { id: 'rounded', label: 'Suave' },
                { id: 'dots', label: 'Pontos' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={moduleStyle === m.id}
                onClick={() => setModuleStyle(m.id)}
                className={`brutal-btn min-h-[44px] py-2 text-xs font-bold uppercase ${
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

        <div>
          <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
            Marcadores de Canto (Olhos)
          </span>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Marcadores de Canto">
            {(
              [
                { id: 'square', label: 'Quadrado' },
                { id: 'rounded', label: 'Curvo' },
                { id: 'circle', label: 'Circular' },
              ] as const
            ).map((e) => (
              <button
                key={e.id}
                type="button"
                aria-pressed={eyeStyle === e.id}
                onClick={() => setEyeStyle(e.id)}
                className={`brutal-btn min-h-[44px] py-2 text-xs font-bold uppercase ${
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
      </div>

      {/* Cores + Verificador WCAG & Alerta de Polaridade Invertida */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="brutal-input p-2.5 flex items-center gap-3">
            <input
              id="qr_fg_color"
              type="color"
              value={fgColor}
              onChange={(e) => setFgColor(e.target.value)}
              aria-label="Cor dos módulos"
              className="w-9 h-9 border border-[var(--border-col)] cursor-pointer bg-transparent"
            />
            <label htmlFor="qr_fg_color" className="text-xs font-mono-tabular cursor-pointer">
              <div className="font-bold uppercase">{fgColor.toUpperCase()}</div>
              <div className="text-[var(--fg-muted)]">Cor dos Módulos</div>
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
              aria-label="Cor de fundo"
              className="w-9 h-9 border border-[var(--border-col)] cursor-pointer bg-transparent"
            />
            <label htmlFor="qr_bg_color" className="text-xs font-mono-tabular cursor-pointer">
              <div className="font-bold uppercase">{bgColor.toUpperCase()}</div>
              <div className="text-[var(--fg-muted)]">Cor de Fundo</div>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
                ? 'Aceitável'
                : 'Baixo Contraste'}
            </span>
          </div>
        </div>

        {isInvertedLightOnDark && (
          <div
            role="status"
            className="p-2.5 bg-amber-100 dark:bg-amber-950/60 border border-[var(--border-col)] text-xs font-mono-tabular"
          >
            Atenção: módulos claros sobre fundo escuro (QR invertido) podem não ser lidos por alguns
            leitores bancários. Prefira módulos escuros sobre fundo claro.
          </div>
        )}
      </div>

      {/* Moldura & CTA */}
      <div className="space-y-3 pt-2 border-t border-[var(--border-col)]/20">
        <span className="block font-mono-tabular text-xs font-bold uppercase">
          Moldura com Chamada (CTA)
        </span>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5" role="group" aria-label="Moldura CTA">
          {(
            [
              { id: 'none', label: 'Sem Moldura' },
              { id: 'badge-bottom', label: 'Faixa Base' },
              { id: 'badge-top', label: 'Faixa Topo' },
              { id: 'brutalist-card', label: 'Card Brutal' },
              { id: 'minimal-card', label: 'Card Minimal' },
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
              Texto da Moldura (Máx 32 caracteres)
            </label>
            <input
              id="qr_frame_text"
              type="text"
              maxLength={32}
              value={frameText}
              onChange={(e) => setFrameText(e.target.value)}
              placeholder="ESCANEIE AQUI"
              aria-label="Texto da moldura CTA"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-xs font-mono-tabular uppercase"
            />
            <div className="flex flex-wrap gap-1.5">
              {[
                'ESCANEIE AQUI',
                'PAGUE COM PIX',
                'CHAME NO WHATSAPP',
                'CONECTE AO WI-FI',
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

      {/* Logo Central + Redundância ECC + Resolução */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--border-col)]/20">
        <div>
          <label
            htmlFor="qr_logo_upload_input"
            className="block font-mono-tabular text-xs font-bold uppercase mb-1.5"
          >
            Logotipo Central (Força ECC H 30% · Máx 2 MB)
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5" />
              Carregar Logo
            </button>
            {logoDataUrl && (
              <button
                type="button"
                onClick={onRemoveLogo}
                aria-label="Remover logotipo central"
                title="Remover logotipo central"
                className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--error)] flex items-center justify-center"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <span className="text-xs font-mono-tabular text-[var(--fg-muted)] truncate">
              {logoFileName || 'Sem logo'}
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
            Correção de Erro (ISO 18004) & Resolução PNG
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['L', 'M', 'Q', 'H'] as const).map((level) => {
              const isSelected = activeEcl === level;
              const isLockedByLogo = Boolean(logoDataUrl && level !== 'H');
              return (
                <button
                  key={level}
                  type="button"
                  disabled={isLockedByLogo}
                  aria-label={ECC_LABELS[level]}
                  aria-pressed={isSelected}
                  onClick={() => setEcl(level)}
                  className={`brutal-btn min-w-[44px] min-h-[44px] px-2.5 py-1.5 text-xs font-mono-tabular font-bold ${
                    isSelected
                      ? 'bg-[#FACC15] text-[#0C0C0C]'
                      : 'bg-[var(--surface)]'
                  }`}
                >
                  {level}
                </button>
              );
            })}
            <select
              id="qr_png_res_select"
              value={pngRes}
              onChange={(e) => setPngRes(Number(e.target.value))}
              aria-label="Resolução de exportação PNG"
              className="brutal-input min-h-[44px] px-2.5 py-1.5 text-xs font-mono-tabular font-bold ml-auto"
            >
              <option value={400}>400 px (Web)</option>
              <option value={800}>800 px</option>
              <option value={1200}>1200 px (300 DPI)</option>
              <option value={2400}>2400 px (Alta)</option>
              <option value={3600}>3600 px (Gráfica)</option>
            </select>
          </div>
        </div>
      </div>
    </section>
  );
};
