import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  QrCode,
  ScanLine,
  History,
  CreditCard,
  Layers,
  Sun,
  Moon,
  Copy,
  Check,
  Sparkles,
  HelpCircle,
  AlertTriangle,
  Info,
  XCircle,
  Eye,
  EyeOff,
  ShieldCheck,
  Trash2,
  Lock,
  Printer,
  Tags,
  Zap,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  ErrorCorrectionLevel,
  ModuleStyle,
  EyeStyle,
  FrameStyle,
  makeQR,
  generateQrSvgString,
  calculateContrastRatio,
  sanitizeSvg,
} from './utils/qrEngine';
import {
  QRProtocolType,
  SocialPlatform,
  BusinessCardContact,
  buildWhatsappUrl,
  buildSocialUrl,
  buildGoogleReviewUrl,
  buildUtmUrl,
  isSafeUrlScheme,
  buildPix,
  detectPixKey,
  buildWifi,
  buildVCard,
  buildICalendar,
  buildMailto,
  buildSms,
  formatPhone,
  parseBatchItemsFromText,
  parseScannedPayloadToFields,
  formatHistoryCsv,
  validateHistoryImportJson,
} from './utils/qrProtocols';
import {
  LABEL_SHEET_PRESETS,
  LabelSheetPresetId,
  openPrintableLabelSheet,
} from './lib/labelSheetUtils';
import {
  AiKeyStorageMode,
  getGeminiApiKey,
  getGeminiKeyStorageMode,
  setGeminiApiKey,
  clearGeminiApiKey,
  hasGeminiApiKey,
  suggestWhatsappMessagesWithAi,
  redactSensitivePayload,
} from './utils/aiHelper';
import { ScannerView } from './components/ScannerView';
import { HistoryView, HistoryRecord } from './components/HistoryView';
import { BusinessCardStudio } from './components/BusinessCardStudio';
import { ModalDialog } from './components/ModalDialog';
import { ProtocolForm, PROTOCOL_TABS } from './components/ProtocolForm';
import { StyleCustomizer } from './components/StyleCustomizer';
import { PreviewStage, QrDensityIndicator } from './components/PreviewStage';
import { BatchView } from './components/BatchView';
import {
  svgToPngBlob,
  triggerDownload,
  downloadTextFile,
  copyTextSafe,
  shareQrCode,
  openPrintableQrSign,
  PrintQrSignDetail,
} from './lib/exportUtils';

type AppWorkspaceMode = 'generator' | 'cards' | 'scanner' | 'history' | 'batch';
type ToastType = 'info' | 'success' | 'warning' | 'error';

export interface GeneratedBatchItem {
  name: string;
  label: string;
  payload: string;
  svgData: string;
  bgColor: string;
  transparentBg: boolean;
}

const WHATSAPP_SUGGESTIONS = [
  'Olá! Escaneie seu cartão de visita e gostaria de conversar.',
  'Olá! Vi seu QR Code e gostaria de solicitar um orçamento.',
  'Oi! Gostaria de saber mais informações sobre os seus serviços.',
  'Olá! Salvei seu contato no evento e quero agendar uma reunião.',
];

const HISTORY_STORAGE_KEY = 'qrpro_history_v1';
const HISTORY_MAX_ITEMS = 100;
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_BATCH_ITEMS = 5000;

interface BusinessKitPreset {
  id: string;
  label: string;
  protocol: QRProtocolType;
  fgColor: string;
  bgColor: string;
  eyeColor: string;
  gradientEnabled: boolean;
  gradientColor2: string;
  gradientAngle: number;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
  frameStyle: FrameStyle;
  frameText: string;
  fieldOverrides?: Record<string, string>;
}

const BUSINESS_KITS: BusinessKitPreset[] = [
  {
    id: 'kit-pix',
    label: 'Placa PIX Balcão',
    protocol: 'pix',
    fgColor: '#1B6B63',
    bgColor: '#FFFFFF',
    eyeColor: '#0F4C46',
    gradientEnabled: false,
    gradientColor2: '#0F766E',
    gradientAngle: 45,
    moduleStyle: 'rounded',
    eyeStyle: 'circle',
    frameStyle: 'badge-bottom',
    frameText: 'PAGUE COM PIX',
  },
  {
    id: 'kit-wifi',
    label: 'Wi-Fi Clientes',
    protocol: 'wifi',
    fgColor: '#0C0C0C',
    bgColor: '#FFFFFF',
    eyeColor: '#B45309',
    gradientEnabled: false,
    gradientColor2: '#1E293B',
    gradientAngle: 45,
    moduleStyle: 'rounded',
    eyeStyle: 'rounded',
    frameStyle: 'brutalist-card',
    frameText: 'CONECTE AO WI-FI',
  },
  {
    id: 'kit-review',
    label: 'Avalie no Google 5★',
    protocol: 'review',
    fgColor: '#1E3A8A',
    bgColor: '#FFFFFF',
    eyeColor: '#B45309',
    gradientEnabled: true,
    gradientColor2: '#0369A1',
    gradientAngle: 45,
    moduleStyle: 'classy',
    eyeStyle: 'rounded',
    frameStyle: 'badge-bottom',
    frameText: 'AVALIE NO GOOGLE 5★',
  },
  {
    id: 'kit-instagram',
    label: 'Instagram / Bio',
    protocol: 'social',
    fgColor: '#9D174D',
    bgColor: '#FFFFFF',
    eyeColor: '#6D28D9',
    gradientEnabled: true,
    gradientColor2: '#C2410C',
    gradientAngle: 135,
    moduleStyle: 'dots',
    eyeStyle: 'circle',
    frameStyle: 'minimal-card',
    frameText: 'SIGA NO INSTAGRAM',
    fieldOverrides: { social_platform: 'instagram' },
  },
  {
    id: 'kit-whatsapp',
    label: 'WhatsApp Comercial',
    protocol: 'whatsapp',
    fgColor: '#075E54',
    bgColor: '#FFFFFF',
    eyeColor: '#115E59',
    gradientEnabled: false,
    gradientColor2: '#047857',
    gradientAngle: 45,
    moduleStyle: 'rounded',
    eyeStyle: 'rounded',
    frameStyle: 'badge-bottom',
    frameText: 'CHAME NO WHATSAPP',
  },
];

/**
 * Ordena itens fixados (pinned) no topo e aplica o limite de 100 registros
 * garantindo que códigos fixados nunca sejam descartados por novos itens comuns.
 */
function normalizeAndCapHistory(records: HistoryRecord[]): HistoryRecord[] {
  const pinned = records
    .filter((r) => Boolean(r.pinned))
    .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
  const unpinned = records
    .filter((r) => !r.pinned)
    .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));

  const keptPinned = pinned.slice(0, HISTORY_MAX_ITEMS);
  const remainingSlots = Math.max(0, HISTORY_MAX_ITEMS - keptPinned.length);
  return [...keptPinned, ...unpinned.slice(0, remainingSlots)];
}

function loadHistoryRecords(): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const mapped: HistoryRecord[] = parsed
      .filter(
        (item): item is HistoryRecord =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.payload === 'string' &&
              typeof item.type === 'string'
          )
      )
      .map((item) => ({
        id: item.id,
        type: item.type,
        source: item.source === 'scan' ? 'scan' : 'gen',
        label: String(item.label || item.type),
        payload: item.payload,
        timestamp: Number.isFinite(Number(item.timestamp)) ? Number(item.timestamp) : Date.now(),
        pinned: Boolean(item.pinned),
      }));
    return normalizeAndCapHistory(mapped);
  } catch {
    return [];
  }
}

function parseStrictGeoCoordinate(raw: string, min: number, max: number): number | null {
  const trimmed = (raw || '').trim();
  if (!trimmed || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(trimmed)) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function normalizeTelPayload(rawDigits: string): string {
  const digits = rawDigits.replace(/\D/g, '');
  if ((digits.length === 10 || digits.length === 11) && !digits.startsWith('55')) {
    return `tel:+55${digits}`;
  }
  return `tel:+${digits}`;
}

function toSafeSlug(raw: string, fallback: string): string {
  const clean = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase()
    .slice(0, 32);
  return clean || fallback;
}

const LazyBatchCard: React.FC<{
  item: GeneratedBatchItem;
  pngRes: number;
  eager: boolean;
  onCopy: (payload: string) => void;
  onDownloadPngError: () => void;
}> = ({ item, pngRes, eager, onCopy, onDownloadPngError }) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [isVisible, setIsVisible] = useState(eager);

  useEffect(() => {
    if (isVisible) return;
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isVisible]);

  return (
    <div ref={cardRef} className="brutal-card p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-tabular text-xs font-bold truncate" title={item.label}>
          {item.label}
        </span>
        <button
          type="button"
          onClick={() => onCopy(item.payload)}
          title="Copiar conteúdo do código"
          aria-label={`Copiar código de ${item.label}`}
          className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] flex items-center justify-center shrink-0"
        >
          <Copy className="w-4 h-4" />
        </button>
      </div>

      {isVisible ? (
        <div
          className="p-3 bg-white border border-[#0C0C0C] flex items-center justify-center min-h-[170px] [&>svg]:w-full [&>svg]:h-auto [&>svg]:max-w-[170px]"
          dangerouslySetInnerHTML={{ __html: item.svgData }}
        />
      ) : (
        <div className="p-3 bg-[var(--surface-2)] border border-[#0C0C0C] flex items-center justify-center min-h-[170px] font-mono-tabular text-xs text-[var(--fg-muted)]">
          Preparando vetor...
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 mt-auto">
        <button
          type="button"
          onClick={() => {
            const blob = new Blob([item.svgData], {
              type: 'image/svg+xml;charset=utf-8',
            });
            triggerDownload(URL.createObjectURL(blob), `${item.name}.svg`);
          }}
          aria-label={`Baixar vetor SVG de ${item.label}`}
          className="brutal-btn min-h-[44px] py-2 text-xs font-bold uppercase bg-[var(--surface)]"
        >
          .SVG
        </button>
        <button
          type="button"
          onClick={async () => {
            try {
              const blob = await svgToPngBlob(item.svgData, {
                width: pngRes,
                backgroundColor: item.bgColor,
                transparentBg: item.transparentBg,
              });
              triggerDownload(URL.createObjectURL(blob), `${item.name}.png`);
            } catch {
              onDownloadPngError();
            }
          }}
          aria-label={`Baixar imagem PNG de ${item.label}`}
          className="brutal-btn min-h-[44px] py-2 text-xs font-bold uppercase bg-[var(--accent)] text-[#0C0C0C]"
        >
          .PNG
        </button>
      </div>
    </div>
  );
};

export default function App() {
  // Tema & Modo Principal
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try {
      return (localStorage.getItem('qrpro-theme') as 'light' | 'dark') || 'light';
    } catch {
      return 'light';
    }
  });
  const [workspaceMode, setWorkspaceMode] = useState<AppWorkspaceMode>('generator');
  const [currentType, setCurrentType] = useState<QRProtocolType>('whatsapp');

  // Campos de todos os 14 protocolos
  const [fields, setFields] = useState<Record<string, string>>({
    wa_numbers: '5511999998888',
    wa_message: 'Olá! Vi seu QR Code e gostaria de conversar.',
    url_list: 'https://qrpro.studio',
    pix_key: 'contato@qrpro.studio',
    pix_name: 'RAMON CAVALCANTI',
    pix_city: 'SAO PAULO',
    pix_amount: '150,00',
    pix_txid: 'PEDIDO01',
    wifi_ssid: 'Studio_Fibra_5G',
    wifi_pw: (() => {
      try {
        return sessionStorage.getItem('qrpro-wifi_pw') || '';
      } catch {
        return '';
      }
    })(),
    wifi_enc: 'WPA',
    wifi_hidden: 'false',
    vc_firstName: 'Ramon',
    vc_lastName: 'Cavalcanti',
    vc_phone: '+5511999998888',
    vc_email: 'ramon@qrpro.studio',
    vc_org: 'QR PRO Studio',
    vc_title: 'Product Engineer',
    vc_url: 'https://qrpro.studio',
    ev_title: 'Lançamento QR PRO Studio',
    ev_start: '2026-11-10T14:00',
    ev_end: '2026-11-10T16:00',
    ev_loc: 'Av. Paulista, 1000 - São Paulo',
    ev_desc: '',
    ev_allday: 'false',
    email_list: 'contato@qrpro.studio',
    email_subject: 'Orçamento de Projeto',
    email_body: 'Olá, gostaria de receber mais detalhes.',
    sms_numbers: '5511999998888',
    sms_msg: 'Olá, me retorne quando puder.',
    tel_numbers: '5511999998888',
    geo_lat: '-23.5614',
    geo_lng: '-46.6559',
    geo_label: 'Av. Paulista, São Paulo',
    text_content: 'QR PRO Studio — Vetor ISO 18004 Nativo',
    social_platform: 'instagram',
    social_handle: '@qrpro.studio',
    review_input: 'https://g.page/r/SuaEmpresa/review',
    utm_url: 'https://qrpro.studio',
    utm_source: 'balcao',
    utm_medium: 'qrcode',
    utm_campaign: 'campanha_2026',
    utm_content: '',
  });

  // Personalização Gráfica
  const [fgColor, setFgColor] = useState('#0C0C0C');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [transparentBg, setTransparentBg] = useState(false);
  const [eyeColor, setEyeColor] = useState<string>('');
  const [gradientEnabled, setGradientEnabled] = useState<boolean>(false);
  const [gradientColor2, setGradientColor2] = useState<string>('#0369A1');
  const [gradientAngle, setGradientAngle] = useState<number>(45);
  const [moduleStyle, setModuleStyle] = useState<ModuleStyle>('square');
  const [eyeStyle, setEyeStyle] = useState<EyeStyle>('square');
  const [frameStyle, setFrameStyle] = useState<FrameStyle>('none');
  const [frameText, setFrameText] = useState('ESCANEIE AQUI');
  const [ecl, setEcl] = useState<ErrorCorrectionLevel>('M');
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoFileName, setLogoFileName] = useState<string>('');
  const [exportFormat, setExportFormat] = useState<'svg' | 'png'>('svg');
  const [pngRes, setPngRes] = useState<number>(1200);
  const [incognito, setIncognito] = useState(false);
  const [batchLabelPreset, setBatchLabelPreset] = useState<LabelSheetPresetId>('3x7');

  // Contato transferido do vCard para o Estúdio de Cartões
  const [prefilledCardContact, setPrefilledCardContact] = useState<BusinessCardContact | null>(
    null
  );

  // Modais e Assistente IA
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showAiKeyModal, setShowAiKeyModal] = useState(false);
  const [aiKeyInput, setAiKeyInput] = useState(() => getGeminiApiKey());
  const [aiKeyStorageMode, setAiKeyStorageMode] = useState<AiKeyStorageMode>(() =>
    getGeminiKeyStorageMode()
  );
  const [showAiKeyPlain, setShowAiKeyPlain] = useState(false);
  const [aiKeyConfigured, setAiKeyConfigured] = useState(() => hasGeminiApiKey());
  const [whatsappSuggestions, setWhatsappSuggestions] = useState<string[]>(WHATSAPP_SUGGESTIONS);
  const [isSuggestingAi, setIsSuggestingAi] = useState(false);

  // Lote Gerado e Histórico
  const [generatedBatch, setGeneratedBatch] = useState<GeneratedBatchItem[]>([]);
  const [batchErrors, setBatchErrors] = useState<{ label: string; msg: string }[]>([]);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [isGeneratingBatch, setIsGeneratingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchTargetType, setBatchTargetType] = useState<QRProtocolType>('whatsapp');
  const [historyItems, setHistoryItems] = useState<HistoryRecord[]>(() => loadHistoryRecords());

  // Toast Notification com limpeza segura de timers
  const [toasts, setToasts] = useState<{ id: number; msg: string; type: ToastType }[]>([]);
  const toastTimersRef = useRef<Map<number, number>>(new Map());

  const showToast = useCallback((msg: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, type }]);
    const timerId = window.setTimeout(() => {
      toastTimersRef.current.delete(id);
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
    toastTimersRef.current.set(id, timerId);
  }, []);

  useEffect(() => {
    const timersMap = toastTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
    };
  }, []);

  const openAiKeyConfigModal = useCallback(() => {
    const existing = getGeminiApiKey();
    const currentMode = getGeminiKeyStorageMode();
    setAiKeyInput(existing);
    setAiKeyStorageMode(existing && currentMode === 'local' ? 'local' : 'session');
    setShowAiKeyPlain(false);
    setShowAiKeyModal(true);
  }, []);

  // Atalho Global F1 para Ajuda
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F1') {
        e.preventDefault();
        setShowHelpModal((v) => !v);
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('qrpro-theme', theme);
    } catch {
      // ignore
    }
  }, [theme]);

  useEffect(() => {
    const activeTabObj = PROTOCOL_TABS.find((t) => t.id === currentType);
    if (activeTabObj) {
      document.documentElement.style.setProperty('--accent', activeTabObj.accent);
    }
  }, [currentType]);

  // Ao ativar o modo privacidade, remove senha Wi-Fi salva no sessionStorage
  useEffect(() => {
    if (incognito) {
      try {
        sessionStorage.removeItem('qrpro-wifi_pw');
      } catch {
        // ignore
      }
    }
  }, [incognito]);

  const setField = (key: string, value: string) => {
    if (key === 'wifi_pw') {
      try {
        if (!incognito) {
          sessionStorage.setItem('qrpro-wifi_pw', value);
        } else {
          sessionStorage.removeItem('qrpro-wifi_pw');
        }
      } catch {
        // ignore
      }
    }
    setFields((prev) => ({ ...prev, [key]: value }));
  };

  const handleClearCurrentFields = () => {
    const emptyMap: Record<QRProtocolType, Record<string, string>> = {
      whatsapp: { wa_numbers: '', wa_message: '' },
      url: { url_list: '' },
      pix: { pix_key: '', pix_name: '', pix_city: '', pix_amount: '', pix_txid: '' },
      wifi: { wifi_ssid: '', wifi_pw: '', wifi_enc: 'WPA', wifi_hidden: 'false' },
      vcard: {
        vc_firstName: '',
        vc_lastName: '',
        vc_phone: '',
        vc_email: '',
        vc_org: '',
        vc_title: '',
        vc_url: '',
      },
      event: {
        ev_title: '',
        ev_start: '',
        ev_end: '',
        ev_loc: '',
        ev_desc: '',
        ev_allday: 'false',
      },
      email: { email_list: '', email_subject: '', email_body: '' },
      sms: { sms_numbers: '', sms_msg: '' },
      tel: { tel_numbers: '' },
      geo: { geo_lat: '', geo_lng: '', geo_label: '' },
      text: { text_content: '' },
      social: { social_platform: 'instagram', social_handle: '' },
      review: { review_input: '' },
      utm: { utm_url: '', utm_source: '', utm_medium: '', utm_campaign: '', utm_content: '' },
    };

    if (currentType === 'wifi') {
      try {
        sessionStorage.removeItem('qrpro-wifi_pw');
      } catch {
        // ignore
      }
    }

    setFields((prev) => ({ ...prev, ...emptyMap[currentType] }));
    const tabLabel = PROTOCOL_TABS.find((t) => t.id === currentType)?.label || currentType;
    showToast(`Campos de ${tabLabel} limpos.`, 'info');
  };

  const handleResetStyle = () => {
    setFgColor('#0C0C0C');
    setBgColor('#FFFFFF');
    setTransparentBg(false);
    setEyeColor('');
    setGradientEnabled(false);
    setGradientColor2('#0369A1');
    setGradientAngle(45);
    setModuleStyle('square');
    setEyeStyle('square');
    setFrameStyle('none');
    setFrameText('ESCANEIE AQUI');
    setEcl('M');
    setLogoDataUrl(null);
    setLogoFileName('');
    showToast('Aparência restaurada para o padrão clássico.', 'info');
  };

  const handleApplyBusinessKit = (kit: BusinessKitPreset) => {
    setCurrentType(kit.protocol);
    setFgColor(kit.fgColor);
    setBgColor(kit.bgColor);
    setTransparentBg(false);
    setEyeColor(kit.eyeColor);
    setGradientEnabled(kit.gradientEnabled);
    setGradientColor2(kit.gradientColor2);
    setGradientAngle(kit.gradientAngle);
    setModuleStyle(kit.moduleStyle);
    setEyeStyle(kit.eyeStyle);
    setFrameStyle(kit.frameStyle);
    setFrameText(kit.frameText);
    if (kit.fieldOverrides) {
      setFields((prev) => ({ ...prev, ...kit.fieldOverrides }));
    }
    showToast(`Kit "${kit.label}" aplicado! Ajuste os dados e exporte.`, 'success');
  };

  const handleInvertColors = () => {
    const prevFg = fgColor;
    const prevBg = transparentBg ? '#FFFFFF' : bgColor;
    setFgColor(prevBg);
    setBgColor(prevFg);
    if (transparentBg) {
      setTransparentBg(false);
    }
    showToast('Cores do código e do fundo invertidas.', 'info');
  };

  const handleUploadLogoFile = (file: File) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('A imagem excede o tamanho máximo de 2 MB. Escolha um arquivo menor.', 'error');
      return;
    }

    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    const isSvg =
      file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

    if (!allowedMimes.includes(file.type) && !isSvg) {
      showToast('Formato não aceito. Use uma imagem PNG, JPG, WEBP ou SVG.', 'error');
      return;
    }

    if (isSvg) {
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const rawSvgText = String(ev.target?.result || '');
          const cleanSvg = sanitizeSvg(rawSvgText);
          if (!cleanSvg || !cleanSvg.includes('<svg')) {
            showToast('Arquivo SVG inválido ou bloqueado pela verificação de segurança.', 'error');
            return;
          }
          const utf8Bytes = new TextEncoder().encode(cleanSvg);
          let binary = '';
          for (let i = 0; i < utf8Bytes.length; i++) {
            binary += String.fromCharCode(utf8Bytes[i]);
          }
          const b64 = window.btoa(binary);
          setLogoDataUrl(`data:image/svg+xml;base64,${b64}`);
          setLogoFileName(file.name);
          showToast('Marca SVG verificada e aplicada (Proteção Máxima ativada)!', 'success');
        } catch {
          showToast('Não foi possível processar este arquivo SVG.', 'error');
        }
      };
      reader.onerror = () => {
        showToast('Erro ao ler o arquivo selecionado.', 'error');
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = String(ev.target?.result || '');
      if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(result)) {
        showToast('Arquivo de imagem inválido.', 'error');
        return;
      }
      setLogoDataUrl(result);
      setLogoFileName(file.name);
      showToast('Marca central aplicada (Proteção Máxima H ativada)!', 'success');
    };
    reader.onerror = () => {
      showToast('Erro ao ler o arquivo de imagem.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSuggestWhatsappWithAi = async () => {
    if (incognito) {
      openAiKeyConfigModal();
      showToast(
        'Modo Privacidade ativo: desative-o se quiser consultar sugestões na IA externa.',
        'warning'
      );
      return;
    }
    if (!hasGeminiApiKey()) {
      openAiKeyConfigModal();
      return;
    }
    setIsSuggestingAi(true);
    try {
      const suggestions = await suggestWhatsappMessagesWithAi(
        fields.wa_message || 'Atendimento comercial e orçamento'
      );
      if (suggestions.length > 0) {
        setWhatsappSuggestions(suggestions);
        showToast('Novas ideias de mensagem geradas com sucesso!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar o assistente IA.', 'error');
    } finally {
      setIsSuggestingAi(false);
    }
  };

  const persistHistory = (next: HistoryRecord[]) => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const addHistoryRecord = (record: Omit<HistoryRecord, 'id' | 'timestamp'>) => {
    if (incognito || !record.payload.trim()) return;
    setHistoryItems((prev) => {
      const existingIdx = prev.findIndex(
        (x) => x.payload === record.payload && x.source === record.source
      );
      if (existingIdx === 0) {
        return prev;
      }
      let updated: HistoryRecord[];
      if (existingIdx > 0) {
        const existing = prev[existingIdx];
        const refreshed: HistoryRecord = {
          ...existing,
          label: record.label || existing.label,
          timestamp: Date.now(),
        };
        updated = normalizeAndCapHistory([
          refreshed,
          ...prev.filter((_, idx) => idx !== existingIdx),
        ]);
      } else {
        const created: HistoryRecord = {
          ...record,
          id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
          pinned: false,
        };
        updated = normalizeAndCapHistory([created, ...prev]);
      }
      persistHistory(updated);
      return updated;
    });
  };

  const handleToggleHistoryPin = (id: string) => {
    let becamePinned = false;
    setHistoryItems((prev) => {
      const next = normalizeAndCapHistory(
        prev.map((item) => {
          if (item.id !== id) return item;
          becamePinned = !item.pinned;
          return { ...item, pinned: becamePinned };
        })
      );
      persistHistory(next);
      return next;
    });
    showToast(
      becamePinned
        ? 'Código fixado no topo! Ele não será apagado pelo limite automático.'
        : 'Código removido dos fixados.',
      'info'
    );
  };

  const handleDownloadHistoryPng = async (item: HistoryRecord) => {
    try {
      const rawSvg = generateQrSvgString(item.payload, {
        width: 1200,
        margin: 2,
        color: '#0C0C0C',
        background: '#FFFFFF',
        transparentBg: false,
        ecl: 'M',
      });
      const cleanSvg = sanitizeSvg(rawSvg);
      const blob = await svgToPngBlob(cleanSvg, {
        width: 1200,
        backgroundColor: '#FFFFFF',
        transparentBg: false,
      });
      const slug = toSafeSlug(item.label, item.type);
      triggerDownload(URL.createObjectURL(blob), `qrcode-${slug}-1200px.png`);
      showToast('Imagem PNG (1200px) baixada do histórico!', 'success');
    } catch {
      showToast('Não foi possível gerar a imagem PNG deste registro.', 'error');
    }
  };

  // Constrói o payload de prévia em tempo real conforme o protocolo ativo
  const previewPayload = useMemo((): string | null => {
    switch (currentType) {
      case 'whatsapp': {
        const first = (fields.wa_numbers || '').split(/[\n,;]/)[0]?.trim() || '';
        const digits = first.replace(/\D/g, '');
        if (digits.length < 8) return null;
        return buildWhatsappUrl(digits, fields.wa_message);
      }
      case 'url': {
        const u = (fields.url_list || '').split('\n')[0]?.trim() || '';
        if (!u || !isSafeUrlScheme(u)) return null;
        return /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
      }
      case 'pix': {
        const key = (fields.pix_key || '').trim();
        const name = (fields.pix_name || '').trim();
        const city = (fields.pix_city || '').trim();
        if (!key || !name || !city) return null;
        return buildPix({
          key,
          name,
          city,
          amount: fields.pix_amount,
          txid: fields.pix_txid,
        });
      }
      case 'wifi': {
        const ssid = (fields.wifi_ssid || '').trim();
        if (!ssid) return null;
        return buildWifi({
          ssid,
          password: fields.wifi_pw,
          encryption: (fields.wifi_enc as 'WPA' | 'WEP' | 'nopass') || 'WPA',
          hidden: fields.wifi_hidden === 'true',
        });
      }
      case 'vcard': {
        if (!fields.vc_firstName && !fields.vc_lastName && !fields.vc_phone && !fields.vc_email) {
          return null;
        }
        return buildVCard({
          firstName: fields.vc_firstName || '',
          lastName: fields.vc_lastName,
          phone: fields.vc_phone,
          email: fields.vc_email,
          org: fields.vc_org,
          title: fields.vc_title,
          url: fields.vc_url,
        });
      }
      case 'event': {
        if (!(fields.ev_title || '').trim()) return null;
        return buildICalendar({
          title: fields.ev_title,
          start: fields.ev_start,
          end: fields.ev_end,
          location: fields.ev_loc,
          description: fields.ev_desc,
          allDay: fields.ev_allday === 'true',
        });
      }
      case 'email': {
        const first = (fields.email_list || '').split('\n')[0]?.trim() || '';
        if (!first) return null;
        return buildMailto(first, fields.email_subject, fields.email_body);
      }
      case 'sms': {
        const first = (fields.sms_numbers || '').split('\n')[0]?.trim().replace(/\D/g, '') || '';
        if (!first) return null;
        return buildSms(first, fields.sms_msg);
      }
      case 'tel': {
        const first = (fields.tel_numbers || '').split('\n')[0]?.trim().replace(/\D/g, '') || '';
        if (!first) return null;
        return normalizeTelPayload(first);
      }
      case 'geo': {
        const lat = parseStrictGeoCoordinate(fields.geo_lat, -90, 90);
        const lng = parseStrictGeoCoordinate(fields.geo_lng, -180, 180);
        if (lat === null || lng === null) return null;
        return `geo:${lat},${lng}`;
      }
      case 'text': {
        const first = (fields.text_content || '').split('\n')[0]?.trim() || '';
        return first || null;
      }
      case 'social': {
        const built = buildSocialUrl(
          (fields.social_platform as SocialPlatform) || 'instagram',
          fields.social_handle || ''
        );
        return built || null;
      }
      case 'review': {
        const built = buildGoogleReviewUrl(fields.review_input || '');
        return built || null;
      }
      case 'utm': {
        const built = buildUtmUrl({
          url: fields.utm_url || '',
          source: fields.utm_source || '',
          medium: fields.utm_medium || '',
          campaign: fields.utm_campaign || '',
          content: fields.utm_content || '',
        });
        return built || null;
      }
      default:
        return null;
    }
  }, [currentType, fields]);

  // SVG da Prévia Principal + Indicador de Densidade / Capacidade
  const previewResult = useMemo((): {
    svg: string | null;
    error: string | null;
    density: QrDensityIndicator | null;
  } => {
    if (!previewPayload) return { svg: null, error: null, density: null };
    const effectiveEcl: ErrorCorrectionLevel = logoDataUrl ? 'H' : ecl;
    try {
      const qrMatrix = makeQR(previewPayload, effectiveEcl);
      const rawSvg = generateQrSvgString(previewPayload, {
        width: 240,
        margin: 3,
        color: fgColor,
        background: bgColor,
        transparentBg,
        eyeColor: eyeColor || undefined,
        gradientEnabled,
        gradientColor2,
        gradientAngle,
        moduleStyle,
        eyeStyle,
        logoDataUrl,
        frameStyle,
        frameText,
        ecl: effectiveEcl,
      });

      const v = qrMatrix.version;
      let density: QrDensityIndicator;
      if (v <= 4) {
        density = {
          version: v,
          size: qrMatrix.size,
          encodingMode: qrMatrix.encodingMode,
          label: 'Baixa densidade — leitura ultra-rápida',
          hint: 'Quadrados amplos: foco imediato mesmo de longe ou em etiquetas pequenas.',
          fillPercent: Math.max(18, Math.round((v / 20) * 100)),
          tone: 'good',
        };
      } else if (v <= 9) {
        density = {
          version: v,
          size: qrMatrix.size,
          encodingMode: qrMatrix.encodingMode,
          label: 'Densidade equilibrada — ótima leitura',
          hint: 'Excelente nitidez em telas, cartões de visita, cardápios e embalagens.',
          fillPercent: Math.round((v / 20) * 100),
          tone: 'balanced',
        };
      } else if (v <= 14) {
        density = {
          version: v,
          size: qrMatrix.size,
          encodingMode: qrMatrix.encodingMode,
          label: 'Alta densidade — prefira imprimir maior',
          hint: 'Bastante informação concentrada: imprima com pelo menos 3,5 cm de largura.',
          fillPercent: Math.round((v / 20) * 100),
          tone: 'dense',
        };
      } else {
        density = {
          version: v,
          size: qrMatrix.size,
          encodingMode: qrMatrix.encodingMode,
          label: 'Densidade máxima — imprima com 5 cm ou mais',
          hint: 'Próximo da capacidade limite: imprima grande ou resuma os campos de texto.',
          fillPercent: Math.min(100, Math.round((v / 20) * 100)),
          tone: 'max',
        };
      }

      return { svg: sanitizeSvg(rawSvg), error: null, density };
    } catch {
      return {
        svg: null,
        error:
          'A quantidade de texto ultrapassa o limite máximo de um QR Code (Versão 20). Resuma o conteúdo ou escolha um nível menor de Proteção de Leitura.',
        density: null,
      };
    }
  }, [
    previewPayload,
    fgColor,
    bgColor,
    transparentBg,
    eyeColor,
    gradientEnabled,
    gradientColor2,
    gradientAngle,
    moduleStyle,
    eyeStyle,
    logoDataUrl,
    frameStyle,
    frameText,
    ecl,
  ]);

  const previewSvg = previewResult.svg;
  const previewError = previewResult.error;
  const qrDensityInfo = previewResult.density;

  // Verifica se o payload atual contém segredos que seriam mascarados automaticamente antes da IA
  const previewRedactionCheck = useMemo(
    () => (previewPayload ? redactSensitivePayload(previewPayload) : { redacted: '', hadSecrets: false }),
    [previewPayload]
  );

  const contrastRatio = useMemo(() => {
    const c1 = calculateContrastRatio(fgColor, bgColor, transparentBg);
    if (gradientEnabled && gradientColor2) {
      const c2 = calculateContrastRatio(gradientColor2, bgColor, transparentBg);
      return Math.min(c1, c2);
    }
    return c1;
  }, [fgColor, bgColor, transparentBg, gradientEnabled, gradientColor2]);

  const isInvertedLightOnDark = useMemo(() => {
    if (transparentBg) return false;
    const hexToLum = (h: string) => {
      const c = h.replace('#', '');
      if (c.length !== 6) return 0;
      return (
        parseInt(c.slice(0, 2), 16) * 0.299 +
        parseInt(c.slice(2, 4), 16) * 0.587 +
        parseInt(c.slice(4, 6), 16) * 0.114
      );
    };
    return hexToLum(fgColor) > hexToLum(bgColor);
  }, [fgColor, bgColor, transparentBg]);

  const handleDownloadVcf = () => {
    if (currentType !== 'vcard' || !previewPayload) {
      showToast('Preencha nome, telefone ou e-mail antes de baixar o contato.', 'warning');
      return;
    }
    const fullName = `${fields.vc_firstName || ''} ${fields.vc_lastName || ''}`.trim();
    const filename = `contato-${toSafeSlug(fullName, 'vcard')}.vcf`;
    downloadTextFile(previewPayload, filename, 'text/vcard;charset=utf-8');
    addHistoryRecord({
      type: 'vcard',
      source: 'gen',
      label: fullName || 'Contato (.VCF)',
      payload: previewPayload,
    });
    showToast('Contato (.VCF) baixado! Abra o arquivo para salvar direto na agenda.', 'success');
  };

  const handleDownloadIcs = () => {
    if (currentType !== 'event' || !previewPayload) {
      showToast('Informe o nome do evento antes de baixar o arquivo de agenda.', 'warning');
      return;
    }
    const filename = `evento-${toSafeSlug(fields.ev_title, 'agenda')}.ics`;
    downloadTextFile(previewPayload, filename, 'text/calendar;charset=utf-8');
    addHistoryRecord({
      type: 'event',
      source: 'gen',
      label: fields.ev_title || 'Evento (.ICS)',
      payload: previewPayload,
    });
    showToast(
      'Evento (.ICS) baixado! Compatível com Google Agenda, Apple Calendar e Outlook.',
      'success'
    );
  };

  const handleSharePreview = async () => {
    if (!previewPayload || previewError) {
      showToast('Preencha os dados do código antes de compartilhar.', 'warning');
      return;
    }
    try {
      const hiSvg = sanitizeSvg(
        generateQrSvgString(previewPayload, {
          width: pngRes,
          margin: 2,
          color: fgColor,
          background: bgColor,
          transparentBg,
          eyeColor: eyeColor || undefined,
          gradientEnabled,
          gradientColor2,
          gradientAngle,
          moduleStyle,
          eyeStyle,
          logoDataUrl,
          frameStyle,
          frameText,
          ecl: logoDataUrl ? 'H' : ecl,
        })
      );
      const tabLabel = PROTOCOL_TABS.find((t) => t.id === currentType)?.label || 'QR Code';
      const outcome = await shareQrCode(hiSvg, {
        title: `QR Code · ${tabLabel}`,
        text: frameText && frameStyle !== 'none' ? frameText : `QR Code (${tabLabel})`,
        url:
          (currentType === 'url' ||
            currentType === 'whatsapp' ||
            currentType === 'social' ||
            currentType === 'review' ||
            currentType === 'utm') &&
          /^https?:\/\//i.test(previewPayload)
            ? previewPayload
            : undefined,
        filename: `qrcode-${currentType}.png`,
        width: pngRes,
        backgroundColor: bgColor,
        transparentBg,
      });

      if (outcome === 'cancelled') return;

      addHistoryRecord({
        type: currentType,
        source: 'gen',
        label: `Compartilhado · ${tabLabel}`,
        payload: previewPayload,
      });

      if (outcome === 'shared-file' || outcome === 'shared-text') {
        showToast('QR Code enviado para o menu de compartilhamento!', 'success');
      } else if (outcome === 'copied-image') {
        showToast(
          'Imagem PNG copiada para a área de transferência! Cole com Ctrl+V onde preferir.',
          'success'
        );
      } else {
        showToast('Imagem PNG baixada para você enviar!', 'info');
      }
    } catch {
      showToast('Não foi possível compartilhar agora. Tente usar o botão Baixar .PNG.', 'warning');
    }
  };

  const handlePrintSign = () => {
    if (!previewPayload || previewError) {
      showToast('Complete os dados do QR Code antes de gerar a placa para impressão.', 'warning');
      return;
    }
    try {
      const signSvg = sanitizeSvg(
        generateQrSvgString(previewPayload, {
          width: 1200,
          margin: 2,
          color: fgColor,
          background: transparentBg ? '#FFFFFF' : bgColor,
          transparentBg: false,
          eyeColor: eyeColor || undefined,
          gradientEnabled,
          gradientColor2,
          gradientAngle,
          moduleStyle,
          eyeStyle,
          logoDataUrl,
          frameStyle: 'none',
          ecl: logoDataUrl ? 'H' : ecl,
        })
      );

      const activeTabObj = PROTOCOL_TABS.find((t) => t.id === currentType);
      const details: PrintQrSignDetail[] = [];
      let defaultHeadline = frameText && frameStyle !== 'none' ? frameText : 'ESCANEIE COM A CÂMERA';
      let subtitle = 'Aponte a câmera do seu celular para acessar rapidamente';

      if (currentType === 'pix') {
        if (frameStyle === 'none') defaultHeadline = 'PAGUE COM PIX';
        subtitle = 'Abra o aplicativo do seu banco, escolha Ler QR Code e confira os dados abaixo';
        if (fields.pix_name) details.push({ label: 'Recebedor', value: fields.pix_name });
        if (fields.pix_city) details.push({ label: 'Cidade', value: fields.pix_city });
        details.push({
          label: 'Valor',
          value: fields.pix_amount?.trim() ? `R$ ${fields.pix_amount.trim()}` : 'Livre no app do banco',
        });
        if (fields.pix_key) details.push({ label: 'Chave PIX', value: fields.pix_key });
        if (fields.pix_txid) details.push({ label: 'Identificador', value: fields.pix_txid });
      } else if (currentType === 'wifi') {
        if (frameStyle === 'none') defaultHeadline = 'CONECTE-SE AO WI-FI';
        subtitle = 'Aponte a câmera do celular para entrar na rede automaticamente';
        if (fields.wifi_ssid) details.push({ label: 'Rede (SSID)', value: fields.wifi_ssid });
        details.push({
          label: 'Segurança',
          value: fields.wifi_enc === 'nopass' ? 'Rede Aberta (Sem Senha)' : fields.wifi_enc,
        });
        if (fields.wifi_enc !== 'nopass' && fields.wifi_pw) {
          details.push({ label: 'Senha', value: fields.wifi_pw });
        }
      } else if (currentType === 'whatsapp') {
        if (frameStyle === 'none') defaultHeadline = 'FALE CONOSCO NO WHATSAPP';
        subtitle = 'Aponte a câmera do celular para iniciar a conversa imediatamente';
        const firstNum = (fields.wa_numbers || '').split(/[\n,;]/)[0]?.replace(/\D/g, '') || '';
        if (firstNum) details.push({ label: 'WhatsApp', value: formatPhone(firstNum) });
      } else if (currentType === 'url') {
        if (frameStyle === 'none') defaultHeadline = 'ACESSE PELO CELULAR';
        const firstUrl = (fields.url_list || '').split('\n')[0]?.trim() || '';
        if (firstUrl) details.push({ label: 'Endereço', value: firstUrl });
      } else if (currentType === 'vcard') {
        if (frameStyle === 'none') defaultHeadline = 'SALVE ESTE CONTATO';
        const fullName = `${fields.vc_firstName || ''} ${fields.vc_lastName || ''}`.trim();
        if (fullName) details.push({ label: 'Nome', value: fullName });
        if (fields.vc_org) details.push({ label: 'Empresa', value: fields.vc_org });
        if (fields.vc_phone) details.push({ label: 'Telefone', value: fields.vc_phone });
      } else if (currentType === 'event') {
        if (frameStyle === 'none') defaultHeadline = 'SALVE NA SUA AGENDA';
        if (fields.ev_title) details.push({ label: 'Evento', value: fields.ev_title });
        if (fields.ev_loc) details.push({ label: 'Local', value: fields.ev_loc });
      } else if (currentType === 'social') {
        if (frameStyle === 'none') defaultHeadline = 'SIGA NOSSAS REDES';
        if (fields.social_handle) details.push({ label: 'Perfil', value: fields.social_handle });
      } else if (currentType === 'review') {
        if (frameStyle === 'none') defaultHeadline = 'AVALIE-NOS NO GOOGLE 5★';
        subtitle = 'Sua avaliação ajuda muito o nosso negócio — aponte a câmera e conte sua experiência';
      } else if (currentType === 'utm') {
        if (frameStyle === 'none') defaultHeadline = 'ACESSE A CAMPANHA';
        if (fields.utm_campaign) details.push({ label: 'Campanha', value: fields.utm_campaign });
        if (fields.utm_source) details.push({ label: 'Origem', value: fields.utm_source });
      }

      const opened = openPrintableQrSign({
        svgString: signSvg,
        protocolLabel: activeTabObj?.label || currentType.toUpperCase(),
        headline: defaultHeadline,
        subtitle,
        details,
        accentColor: activeTabObj?.accent || '#25D366',
      });

      if (!opened) {
        showToast(
          'O navegador bloqueou a abertura da folha de impressão. Permita pop-ups para este site.',
          'warning'
        );
      } else {
        addHistoryRecord({
          type: currentType,
          source: 'gen',
          label: `Placa · ${activeTabObj?.label || currentType.toUpperCase()}`,
          payload: previewPayload,
        });
      }
    } catch {
      showToast('Erro ao preparar a placa para impressão.', 'error');
    }
  };

  // Coleta todos os itens para geração individual ou em lote (limite de 5.000 itens deduplicados)
  const collectBatchItems = (): {
    items: { payload: string; label: string; filename: string }[];
    errors: { label: string; msg: string }[];
  } => {
    const items: { payload: string; label: string; filename: string }[] = [];
    const errors: { label: string; msg: string }[] = [];
    const usedFilenames = new Map<string, number>();

    const makeUniqueFilename = (base: string): string => {
      const clean =
        base.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'qrcode';
      const count = usedFilenames.get(clean) || 0;
      usedFilenames.set(clean, count + 1);
      return count === 0 ? clean : `${clean}_${count + 1}`;
    };

    if (currentType === 'whatsapp') {
      const raw = (fields.wa_numbers || '').trim();
      if (!raw) {
        errors.push({ label: 'WhatsApp', msg: 'Informe pelo menos um número com DDD.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((line) => {
          const digits = line.replace(/\D/g, '');
          if (digits.length < 8) {
            errors.push({ label: line, msg: 'Número incompleto (mínimo de 8 dígitos).' });
            return;
          }
          if (seen.has(digits)) return;
          seen.add(digits);
          const payload = buildWhatsappUrl(digits, fields.wa_message);
          items.push({
            payload,
            label: formatPhone(digits),
            filename: makeUniqueFilename(`whatsapp_qr_${digits}`),
          });
        });
      return { items, errors };
    }

    if (currentType === 'url') {
      const raw = (fields.url_list || '').trim();
      if (!raw) {
        errors.push({ label: 'Site / Link', msg: 'Informe ao menos um endereço web válido.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((u) => {
          if (!isSafeUrlScheme(u) || (!u.includes('.') && !u.includes(':'))) {
            errors.push({
              label: u,
              msg: 'Endereço inválido ou bloqueado por segurança.',
            });
            return;
          }
          const payload = /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
          if (seen.has(payload)) return;
          seen.add(payload);
          items.push({
            payload,
            label: u,
            filename: makeUniqueFilename(`url_qr_${u.replace(/\W+/g, '_').slice(0, 28)}`),
          });
        });
      return { items, errors };
    }

    if (currentType === 'email') {
      const raw = (fields.email_list || '').trim();
      if (!raw) {
        errors.push({ label: 'E-mail', msg: 'Informe ao menos um endereço de e-mail.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((em) => {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
            errors.push({ label: em, msg: 'Formato de e-mail inválido.' });
            return;
          }
          const lower = em.toLowerCase();
          if (seen.has(lower)) return;
          seen.add(lower);
          items.push({
            payload: buildMailto(em, fields.email_subject, fields.email_body),
            label: em,
            filename: makeUniqueFilename(`email_qr_${em.replace(/\W+/g, '_')}`),
          });
        });
      return { items, errors };
    }

    if (currentType === 'sms') {
      const raw = (fields.sms_numbers || '').trim();
      if (!raw) {
        errors.push({ label: 'SMS', msg: 'Informe ao menos um celular com DDD.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((n) => {
          const c = n.replace(/\D/g, '');
          if (c.length < 8) {
            errors.push({ label: n, msg: 'Telefone incompleto (mínimo de 8 dígitos).' });
            return;
          }
          if (seen.has(c)) return;
          seen.add(c);
          items.push({
            payload: buildSms(c, fields.sms_msg),
            label: formatPhone(c),
            filename: makeUniqueFilename(`sms_qr_${c}`),
          });
        });
      return { items, errors };
    }

    if (currentType === 'tel') {
      const raw = (fields.tel_numbers || '').trim();
      if (!raw) {
        errors.push({ label: 'Telefone', msg: 'Informe ao menos um telefone com DDD.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((n) => {
          const c = n.replace(/\D/g, '');
          if (c.length < 8) {
            errors.push({ label: n, msg: 'Telefone incompleto (mínimo de 8 dígitos).' });
            return;
          }
          if (seen.has(c)) return;
          seen.add(c);
          items.push({
            payload: normalizeTelPayload(c),
            label: formatPhone(c),
            filename: makeUniqueFilename(`tel_qr_${c}`),
          });
        });
      return { items, errors };
    }

    if (currentType === 'text') {
      const raw = (fields.text_content || '').trim();
      if (!raw) {
        errors.push({ label: 'Texto Livre', msg: 'Digite ao menos uma linha de texto.' });
        return { items, errors };
      }
      const seen = new Set<string>();
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .slice(0, MAX_BATCH_ITEMS)
        .forEach((line, i) => {
          if (seen.has(line)) return;
          seen.add(line);
          items.push({
            payload: line,
            label: line.slice(0, 42),
            filename: makeUniqueFilename(
              `texto_qr_${line.replace(/\W+/g, '_').slice(0, 24) || i + 1}`
            ),
          });
        });
      return { items, errors };
    }

    // Protocolos unitários (PIX, Wi-Fi, vCard, Evento, Geo)
    if (!previewPayload) {
      errors.push({
        label: currentType.toUpperCase(),
        msg:
          currentType === 'geo'
            ? 'Informe coordenadas válidas: Latitude entre -90 e 90 e Longitude entre -180 e 180.'
            : 'Preencha os campos obrigatórios para gerar o QR Code.',
      });
      return { items, errors };
    }

    const labelMap: Record<string, string> = {
      pix: `PIX · ${fields.pix_name}`,
      wifi: `Wi-Fi · ${fields.wifi_ssid}`,
      vcard: `${fields.vc_firstName} ${fields.vc_lastName}`.trim() || 'Contato',
      event: fields.ev_title || 'Evento',
      geo: fields.geo_label || `${fields.geo_lat}, ${fields.geo_lng}`,
      social: `${(fields.social_platform || 'social').toUpperCase()} · ${fields.social_handle || ''}`.trim(),
      review: 'Avaliação Google',
      utm: fields.utm_campaign ? `UTM · ${fields.utm_campaign}` : 'Campanha UTM',
    };

    items.push({
      payload: previewPayload,
      label: labelMap[currentType] || currentType.toUpperCase(),
      filename: makeUniqueFilename(`${currentType}_qr_${Date.now()}`),
    });
    return { items, errors };
  };

  const handleGenerateBatch = async () => {
    if (isGeneratingBatch) return;
    const { items, errors } = collectBatchItems();
    setBatchErrors(errors);

    if (items.length === 0) {
      showToast(errors[0]?.msg || 'Preencha os campos obrigatórios antes de gerar.', 'warning');
      return;
    }

    setIsGeneratingBatch(true);
    setBatchProgress(0);

    // Congela opções visuais no momento da geração do lote
    const frozenFg = fgColor;
    const frozenBg = bgColor;
    const frozenTransparent = transparentBg;
    const frozenEyeColor = eyeColor || undefined;
    const frozenGradientEnabled = gradientEnabled;
    const frozenGradientColor2 = gradientColor2;
    const frozenGradientAngle = gradientAngle;
    const frozenModule = moduleStyle;
    const frozenEye = eyeStyle;
    const frozenLogo = logoDataUrl;
    const frozenFrame = frameStyle;
    const frozenFrameText = frameText;
    const frozenEcl = logoDataUrl ? 'H' : ecl;

    const results: GeneratedBatchItem[] = [];
    const total = items.length;

    try {
      for (let i = 0; i < total; i++) {
        const item = items[i];
        try {
          const rawSvg = generateQrSvgString(item.payload, {
            width: 800,
            margin: 2,
            color: frozenFg,
            background: frozenBg,
            transparentBg: frozenTransparent,
            eyeColor: frozenEyeColor,
            gradientEnabled: frozenGradientEnabled,
            gradientColor2: frozenGradientColor2,
            gradientAngle: frozenGradientAngle,
            moduleStyle: frozenModule,
            eyeStyle: frozenEye,
            logoDataUrl: frozenLogo,
            frameStyle: frozenFrame,
            frameText: frozenFrameText,
            ecl: frozenEcl,
          });
          const svgData = sanitizeSvg(rawSvg);
          results.push({
            name: item.filename,
            label: item.label,
            payload: item.payload,
            svgData,
            bgColor: frozenBg,
            transparentBg: frozenTransparent,
          });
        } catch (err) {
          errors.push({
            label: item.label,
            msg: err instanceof Error ? err.message : 'Conteúdo excede o limite do QR Code.',
          });
        }

        // Cede o loop de eventos a cada 5 itens para manter a interface fluida
        if (i % 5 === 0 || i === total - 1) {
          setBatchProgress(Math.round(((i + 1) / total) * 100));
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      setGeneratedBatch(results);
      setBatchErrors([...errors]);

      results.slice(0, 10).forEach((r) => {
        addHistoryRecord({
          type: currentType,
          source: 'gen',
          label: r.label,
          payload: r.payload,
        });
      });

      if (results.length > 0) {
        showToast(`${results.length} QR Code(s) prontos na grade abaixo!`, 'success');
      } else if (errors.length > 0) {
        showToast(errors[0].msg, 'error');
      }
    } finally {
      setIsGeneratingBatch(false);
      setBatchProgress(0);
    }
  };

  const handleCopyPreviewImage = async () => {
    if (!previewPayload || previewError) {
      showToast('Complete os dados do formulário antes de copiar a imagem.', 'warning');
      return;
    }
    try {
      const hiSvg = sanitizeSvg(
        generateQrSvgString(previewPayload, {
          width: pngRes,
          margin: 2,
          color: fgColor,
          background: bgColor,
          transparentBg,
          eyeColor: eyeColor || undefined,
          gradientEnabled,
          gradientColor2,
          gradientAngle,
          moduleStyle,
          eyeStyle,
          logoDataUrl,
          frameStyle,
          frameText,
          ecl: logoDataUrl ? 'H' : ecl,
        })
      );
      const blob = await svgToPngBlob(hiSvg, {
        width: pngRes,
        backgroundColor: bgColor,
        transparentBg,
      });
      const tabLabel = PROTOCOL_TABS.find((t) => t.id === currentType)?.label || currentType.toUpperCase();
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        addHistoryRecord({
          type: currentType,
          source: 'gen',
          label: `${tabLabel}`,
          payload: previewPayload,
        });
        showToast(
          'Imagem PNG copiada! Pressione Ctrl+V para colar no WhatsApp, Canva ou Word.',
          'success'
        );
      } else {
        triggerDownload(URL.createObjectURL(blob), `qrcode-${currentType}.png`);
        showToast('Seu navegador baixou a imagem PNG diretamente.', 'info');
      }
    } catch {
      showToast('Não foi possível copiar a imagem automaticamente; use Baixar .PNG.', 'warning');
    }
  };

  const handleDownloadPreview = async (fmt: 'svg' | 'png') => {
    if (!previewPayload || previewError) {
      showToast('Preencha os dados válidos primeiro para baixar o arquivo.', 'warning');
      return;
    }
    try {
      const hiSvg = sanitizeSvg(
        generateQrSvgString(previewPayload, {
          width: pngRes,
          margin: 2,
          color: fgColor,
          background: bgColor,
          transparentBg,
          eyeColor: eyeColor || undefined,
          gradientEnabled,
          gradientColor2,
          gradientAngle,
          moduleStyle,
          eyeStyle,
          logoDataUrl,
          frameStyle,
          frameText,
          ecl: logoDataUrl ? 'H' : ecl,
        })
      );
      const tabLabel = PROTOCOL_TABS.find((t) => t.id === currentType)?.label || currentType.toUpperCase();
      addHistoryRecord({
        type: currentType,
        source: 'gen',
        label: `${tabLabel}`,
        payload: previewPayload,
      });
      if (fmt === 'svg') {
        const blob = new Blob([hiSvg], { type: 'image/svg+xml;charset=utf-8' });
        triggerDownload(URL.createObjectURL(blob), `qrcode-${currentType}-${Date.now()}.svg`);
        showToast('Arquivo vetorial .SVG baixado com sucesso!', 'success');
      } else {
        const blob = await svgToPngBlob(hiSvg, {
          width: pngRes,
          backgroundColor: bgColor,
          transparentBg,
        });
        triggerDownload(
          URL.createObjectURL(blob),
          `qrcode-${currentType}-${pngRes}px-${Date.now()}.png`
        );
        showToast(`Imagem .PNG (${pngRes}px) baixada com sucesso!`, 'success');
      }
    } catch {
      showToast('Não foi possível exportar o arquivo agora.', 'error');
    }
  };

  const handleDownloadAllZip = async () => {
    if (isExportingZip || generatedBatch.length === 0) return;
    setIsExportingZip(true);
    try {
      const zip = new JSZip();
      const usedZipNames = new Map<string, number>();

      for (const item of generatedBatch) {
        const baseName =
          item.name.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'qrcode';
        const count = usedZipNames.get(baseName) || 0;
        usedZipNames.set(baseName, count + 1);
        const uniqueName = count === 0 ? baseName : `${baseName}_${count + 1}`;

        if (exportFormat === 'svg') {
          zip.file(`${uniqueName}.svg`, item.svgData);
        } else {
          const blob = await svgToPngBlob(item.svgData, {
            width: pngRes,
            backgroundColor: item.bgColor,
            transparentBg: item.transparentBg,
          });
          zip.file(`${uniqueName}.png`, blob);
        }
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      triggerDownload(
        URL.createObjectURL(zipBlob),
        `qrpro_lote_${generatedBatch.length}_${exportFormat}.zip`
      );
      showToast(
        `Pacote ZIP com ${generatedBatch.length} arquivo(s) .${exportFormat.toUpperCase()} baixado!`,
        'success'
      );
    } catch {
      showToast('Erro ao montar o pacote ZIP.', 'error');
    } finally {
      setIsExportingZip(false);
    }
  };

  const applyBatchTextToGenerator = (rawText: string, targetProtocol: QRProtocolType) => {
    const parsed = parseBatchItemsFromText(rawText, targetProtocol).slice(0, MAX_BATCH_ITEMS);
    const tabLabel =
      PROTOCOL_TABS.find((t) => t.id === targetProtocol)?.label || targetProtocol.toUpperCase();
    if (parsed.length === 0) {
      showToast(
        `Nenhum item válido para ${tabLabel} foi encontrado. Confira o modelo de exemplo.`,
        'warning'
      );
      return;
    }
    const fieldKeyMap: Partial<Record<QRProtocolType, string>> = {
      whatsapp: 'wa_numbers',
      url: 'url_list',
      email: 'email_list',
      sms: 'sms_numbers',
      tel: 'tel_numbers',
      text: 'text_content',
    };
    const fk = fieldKeyMap[targetProtocol] || 'text_content';
    setField(fk, parsed.join('\n'));
    setCurrentType(targetProtocol);
    setWorkspaceMode('generator');
    showToast(
      `${parsed.length} item(ns) carregado(s) em ${tabLabel}! Clique em "Gerar Grade em Lote".`,
      'success'
    );
  };

  const handleImportCsvFile = (file: File, targetProtocol: QRProtocolType) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('O arquivo ultrapassa o limite de segurança de 2 MB.', 'error');
      return;
    }
    const lowerName = file.name.toLowerCase();
    const validType =
      file.type === 'text/csv' ||
      file.type === 'text/plain' ||
      file.type === 'application/vnd.ms-excel' ||
      lowerName.endsWith('.csv') ||
      lowerName.endsWith('.txt');
    if (!validType) {
      showToast('Formato não suportado. Selecione um arquivo .CSV ou .TXT.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawText = String(ev.target?.result || '');
      applyBatchTextToGenerator(rawText, targetProtocol);
    };
    reader.onerror = () => {
      showToast('Erro ao ler o arquivo selecionado.', 'error');
    };
    reader.readAsText(file);
  };

  const handleReopenPayload = (payload: string) => {
    const parsed = parseScannedPayloadToFields(payload);
    setCurrentType(parsed.type);
    setFields((prev) => {
      const next = { ...prev, ...parsed.fields };
      if (parsed.type === 'geo' && !parsed.fields.geo_label) {
        next.geo_label = '';
      }
      return next;
    });
    if (parsed.fields.wifi_pw !== undefined) {
      try {
        if (!incognito) {
          sessionStorage.setItem('qrpro-wifi_pw', parsed.fields.wifi_pw);
        }
      } catch {
        // ignore
      }
    }
    setWorkspaceMode('generator');
    const tabLabel =
      PROTOCOL_TABS.find((t) => t.id === parsed.type)?.label || parsed.type.toUpperCase();
    showToast(`Dados preenchidos automaticamente na aba ${tabLabel}!`, 'info');
  };

  const handlePrefillCardFromVCard = () => {
    const fullName = `${fields.vc_firstName || ''} ${fields.vc_lastName || ''}`.trim();
    setPrefilledCardContact({
      fullName: fullName || 'Contato Profissional',
      jobTitle: fields.vc_title || '',
      company: fields.vc_org || '',
      phone: fields.vc_phone || '',
      email: fields.vc_email || '',
      website: fields.vc_url || '',
      cardTheme: 'brutalist-light',
      qrTarget: 'vcard',
    });
    setWorkspaceMode('cards');
    showToast('Contato enviado para o Estúdio de Cartões 90×50mm!', 'success');
  };

  const handleImportHistoryJson = (rawJson: string) => {
    const validation = validateHistoryImportJson(rawJson);
    if (!validation.valid) {
      showToast(validation.error || 'Arquivo de backup JSON inválido.', 'error');
      return;
    }
    if (validation.items.length === 0) {
      showToast('O arquivo JSON não contém registros válidos para importar.', 'warning');
      return;
    }

    let addedCount = 0;
    let updatedPinCount = 0;

    setHistoryItems((prev) => {
      const byKey = new Map<string, HistoryRecord>();
      prev.forEach((item) => {
        byKey.set(`${item.source}::${item.payload}`, item);
      });

      validation.items.forEach((imp) => {
        const key = `${imp.source}::${imp.payload}`;
        const existing = byKey.get(key);
        if (existing) {
          if (imp.pinned && !existing.pinned) {
            byKey.set(key, { ...existing, pinned: true });
            updatedPinCount++;
          }
        } else {
          byKey.set(key, {
            id: imp.id || `h_imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            type: imp.type,
            source: imp.source,
            label: imp.label,
            payload: imp.payload,
            timestamp: imp.timestamp,
            pinned: Boolean(imp.pinned),
          });
          addedCount++;
        }
      });

      const merged = normalizeAndCapHistory(Array.from(byKey.values()));
      persistHistory(merged);
      return merged;
    });

    if (addedCount > 0) {
      showToast(
        `${addedCount} registro(s) restaurado(s) do backup JSON (sem duplicar existentes)!`,
        'success'
      );
    } else if (updatedPinCount > 0) {
      showToast(
        `Todos os códigos já estavam no histórico (${updatedPinCount} favorito(s) atualizado(s)).`,
        'info'
      );
    } else {
      showToast('Todos os registros deste backup já existem no seu histórico.', 'info');
    }
  };

  // Atalhos de produtividade (Ctrl+Shift+C copiar PNG, Ctrl+S baixar SVG/PNG)
  const shortcutHandlersRef = useRef<{
    canAct: boolean;
    copyPng: () => void;
    downloadActive: () => void;
  }>({
    canAct: false,
    copyPng: () => {},
    downloadActive: () => {},
  });

  shortcutHandlersRef.current = {
    canAct: workspaceMode === 'generator' && Boolean(previewSvg) && !previewError,
    copyPng: () => {
      void handleCopyPreviewImage();
    },
    downloadActive: () => {
      void handleDownloadPreview(exportFormat);
    },
  };

  useEffect(() => {
    const handleProductivityShortcuts = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const key = e.key.toLowerCase();
      if (e.shiftKey && key === 'c') {
        if (!shortcutHandlersRef.current.canAct) return;
        e.preventDefault();
        shortcutHandlersRef.current.copyPng();
        return;
      }
      if (!e.shiftKey && key === 's') {
        if (!shortcutHandlersRef.current.canAct) return;
        e.preventDefault();
        shortcutHandlersRef.current.downloadActive();
      }
    };
    window.addEventListener('keydown', handleProductivityShortcuts);
    return () => window.removeEventListener('keydown', handleProductivityShortcuts);
  }, []);

  const pixValidation = useMemo(() => detectPixKey(fields.pix_key), [fields.pix_key]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      {/* BARRA SUPERIOR (Marca · 5 Modos Responsivos · Controles Globais) */}
      <header className="sticky top-0 z-40 bg-[var(--surface)] border-b-2 border-[var(--border-col)] px-3 sm:px-6 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 bg-[var(--accent)] border-2 border-[var(--border-col)] flex items-center justify-center text-[#0C0C0C]">
            <QrCode className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div className="flex items-center gap-2">
            <span className="font-display text-base sm:text-lg tracking-tight uppercase whitespace-nowrap">
              QR PRO Studio
            </span>
            {incognito && (
              <span
                title="Modo Privacidade ativo: histórico local pausado"
                className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 bg-[#FACC15] text-[#0C0C0C] border border-[#0C0C0C] font-mono-tabular text-[10px] font-extrabold uppercase"
              >
                <EyeOff className="w-3 h-3" />
                Privado
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 md:order-3">
          <button
            type="button"
            aria-pressed={incognito}
            onClick={() => {
              setIncognito((prev) => {
                const next = !prev;
                showToast(
                  next
                    ? 'Modo Privacidade ativado: nenhum código será salvo no histórico.'
                    : 'Modo Privacidade desativado.',
                  'info'
                );
                return next;
              });
            }}
            title={
              incognito
                ? 'Modo Privacidade ativo (clique para desativar)'
                : 'Ativar Modo Privacidade (não salvar histórico)'
            }
            aria-label={
              incognito ? 'Desativar Modo Privacidade' : 'Ativar Modo Privacidade'
            }
            className={`brutal-btn min-w-[44px] min-h-[44px] p-2.5 flex items-center justify-center ${
              incognito
                ? 'bg-[#FACC15] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <EyeOff className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={openAiKeyConfigModal}
            title="Configurar Assistente opcional Google Gemini"
            aria-label="Configurar chave da API Google Gemini"
            className="brutal-btn relative min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            <Sparkles className="w-4 h-4" />
            {aiKeyConfigured && !incognito && (
              <span
                aria-hidden="true"
                className="w-2 h-2 bg-[#25D366] border border-[#0C0C0C] absolute top-1.5 right-1.5"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            title="Guia Rápido e Dicas de Segurança (F1)"
            aria-label="Abrir guia rápido e atalhos (F1)"
            className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            title={theme === 'light' ? 'Mudar para modo escuro' : 'Mudar para modo claro'}
            aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'}
            className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>

        <nav
          aria-label="Modos da plataforma"
          className="w-full md:w-auto md:order-2 grid grid-cols-5 md:flex items-center gap-1.5 sm:gap-2 pt-1 md:pt-0"
        >
          {[
            { id: 'generator', label: 'Gerador', fullLabel: 'Gerador', icon: QrCode },
            { id: 'cards', label: 'Cartões', fullLabel: 'Cartões 300 DPI', icon: CreditCard },
            { id: 'scanner', label: 'Scanner', fullLabel: 'Scanner Seguro', icon: ScanLine },
            {
              id: 'history',
              label: 'Histórico',
              fullLabel: `Histórico (${historyItems.length})`,
              icon: History,
            },
            { id: 'batch', label: 'Lote', fullLabel: 'Lote CSV', icon: Layers },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = workspaceMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.fullLabel}
                aria-current={active ? 'page' : undefined}
                onClick={() => setWorkspaceMode(tab.id as AppWorkspaceMode)}
                className={`brutal-btn min-h-[46px] px-1 sm:px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FACC15] text-[#0C0C0C]'
                    : 'bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">{tab.fullLabel}</span>
                <span className="xl:hidden leading-tight">{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* AVISO CLARO QUANDO MODO PRIVACIDADE ESTÁ ATIVO */}
      {incognito && (
        <div
          role="status"
          className="no-print bg-[#FACC15] text-[#0C0C0C] border-b-2 border-[#0C0C0C] px-4 sm:px-6 py-2"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
            <div className="flex items-center gap-2 font-bold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Modo Privacidade ativo: nenhum código gerado ou escaneado está sendo salvo no
                histórico e o envio externo de IA está pausado.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIncognito(false)}
              className="min-h-[44px] px-3 py-1 bg-[#0C0C0C] text-[#F4F4EF] font-extrabold uppercase text-[11px]"
            >
              Desativar Modo Privacidade
            </button>
          </div>
        </div>
      )}

      {/* CONTEÚDO PRINCIPAL */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {workspaceMode === 'cards' && (
          <BusinessCardStudio
            moduleStyle={moduleStyle}
            eyeStyle={eyeStyle}
            eyeColor={eyeColor || undefined}
            gradientEnabled={gradientEnabled}
            gradientColor2={gradientColor2}
            gradientAngle={gradientAngle}
            logoDataUrl={logoDataUrl}
            incognito={incognito}
            initialContact={prefilledCardContact}
            onInitialContactConsumed={() => setPrefilledCardContact(null)}
            showToast={showToast}
          />
        )}

        {workspaceMode === 'scanner' && (
          <ScannerView
            onScanSuccess={(payload, type) => {
              const tabLabel =
                PROTOCOL_TABS.find((t) => t.id === type)?.label || type.toUpperCase();
              addHistoryRecord({
                type,
                source: 'scan',
                label: `Leitura · ${tabLabel}`,
                payload,
              });
            }}
            onReopenInGenerator={handleReopenPayload}
            onConfigureAiKey={openAiKeyConfigModal}
            showToast={showToast}
          />
        )}

        {workspaceMode === 'history' && (
          <HistoryView
            items={historyItems}
            onReopen={(item) => handleReopenPayload(item.payload)}
            onTogglePin={handleToggleHistoryPin}
            onDownloadPng={handleDownloadHistoryPng}
            onDelete={(id) => {
              setHistoryItems((prev) => {
                const next = prev.filter((x) => x.id !== id);
                persistHistory(next);
                return next;
              });
              showToast('Item removido do histórico.', 'info');
            }}
            onClearAll={(keepPinned) => {
              if (keepPinned) {
                setHistoryItems((prev) => {
                  const kept = prev.filter((x) => Boolean(x.pinned));
                  persistHistory(kept);
                  return kept;
                });
                showToast('Histórico limpo! Seus códigos fixados foram mantidos.', 'success');
              } else {
                setHistoryItems([]);
                try {
                  localStorage.removeItem(HISTORY_STORAGE_KEY);
                } catch {
                  // ignore
                }
                showToast('Todo o histórico local foi apagado.', 'success');
              }
            }}
            onExportJson={() => {
              const blob = new Blob([JSON.stringify(historyItems, null, 2)], {
                type: 'application/json;charset=utf-8',
              });
              triggerDownload(
                URL.createObjectURL(blob),
                `qrpro_historico_${Date.now()}.json`
              );
              showToast('Backup em JSON baixado com sucesso!', 'success');
            }}
            onImportJson={handleImportHistoryJson}
            onExportCsv={() => {
              const csvContent = formatHistoryCsv(historyItems);
              const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
              triggerDownload(URL.createObjectURL(blob), `qrpro_historico_${Date.now()}.csv`);
              showToast('Planilha .CSV exportada com sucesso!', 'success');
            }}
            showToast={showToast}
          />
        )}

        {workspaceMode === 'batch' && (
          <BatchView
            batchTargetType={batchTargetType}
            setBatchTargetType={setBatchTargetType}
            onImportCsvFile={handleImportCsvFile}
            onImportRawText={applyBatchTextToGenerator}
            generatedItems={generatedBatch}
          />
        )}

        {workspaceMode === 'generator' && (
          <div className="space-y-6">
            {/* Kits Prontos de Negócio (1 Clique) */}
            <div
              role="region"
              aria-label="Kits prontos de negócio em 1 clique"
              className="brutal-card p-3 sm:p-3.5 bg-[var(--surface)] flex flex-wrap items-center gap-2"
            >
              <span className="font-mono-tabular text-[11px] font-extrabold uppercase flex items-center gap-1.5 pr-1 text-[var(--fg-muted)]">
                <Zap className="w-3.5 h-3.5 shrink-0 text-[var(--fg)]" aria-hidden="true" />
                Kits Prontos (1 Clique):
              </span>
              {BUSINESS_KITS.map((kit) => (
                <button
                  key={kit.id}
                  type="button"
                  onClick={() => handleApplyBusinessKit(kit)}
                  className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface-2)] hover:bg-[#FACC15] hover:text-[#0C0C0C] text-xs font-bold flex items-center gap-1.5"
                >
                  <span
                    className="w-2.5 h-2.5 border border-[#0C0C0C] shrink-0"
                    aria-hidden="true"
                    style={{
                      background: kit.gradientEnabled
                        ? `linear-gradient(${kit.gradientAngle}deg, ${kit.fgColor}, ${kit.gradientColor2})`
                        : kit.fgColor,
                    }}
                  />
                  <span>{kit.label}</span>
                </button>
              ))}
            </div>

            {/* Barra de Seleção dos 14 Protocolos */}
            <div
              role="tablist"
              aria-label="Tipos de QR Code"
              className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-1.5"
            >
              {PROTOCOL_TABS.map((t) => {
                const Icon = t.icon;
                const active = currentType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setCurrentType(t.id)}
                    style={active ? { backgroundColor: t.accent, color: '#0C0C0C' } : undefined}
                    className={`brutal-btn min-h-[46px] py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-mono-tabular font-bold uppercase ${
                      active ? '' : 'bg-[var(--surface)] text-[var(--fg)]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate max-w-full">{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* WORKSPACE SPLIT 2 COLUNAS */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* COLUNA ESQUERDA (7 COLUNAS): DADOS + PERSONALIZAÇÃO */}
              <div className="lg:col-span-7 space-y-6">
                <ProtocolForm
                  currentType={currentType}
                  fields={fields}
                  setField={setField}
                  pixValidation={pixValidation}
                  whatsappSuggestions={whatsappSuggestions}
                  isSuggestingAi={isSuggestingAi}
                  onSuggestWhatsappWithAi={handleSuggestWhatsappWithAi}
                  onPrefillCardFromVCard={handlePrefillCardFromVCard}
                  onClearCurrentFields={handleClearCurrentFields}
                  onDownloadVcf={handleDownloadVcf}
                  onDownloadIcs={handleDownloadIcs}
                  canDownloadVcf={Boolean(currentType === 'vcard' && previewPayload && !previewError)}
                  canDownloadIcs={Boolean(currentType === 'event' && previewPayload && !previewError)}
                />

                <StyleCustomizer
                  fgColor={fgColor}
                  setFgColor={setFgColor}
                  bgColor={bgColor}
                  setBgColor={setBgColor}
                  transparentBg={transparentBg}
                  setTransparentBg={setTransparentBg}
                  eyeColor={eyeColor}
                  setEyeColor={setEyeColor}
                  gradientEnabled={gradientEnabled}
                  setGradientEnabled={setGradientEnabled}
                  gradientColor2={gradientColor2}
                  setGradientColor2={setGradientColor2}
                  gradientAngle={gradientAngle}
                  setGradientAngle={setGradientAngle}
                  moduleStyle={moduleStyle}
                  setModuleStyle={setModuleStyle}
                  eyeStyle={eyeStyle}
                  setEyeStyle={setEyeStyle}
                  frameStyle={frameStyle}
                  setFrameStyle={setFrameStyle}
                  frameText={frameText}
                  setFrameText={setFrameText}
                  ecl={ecl}
                  setEcl={setEcl}
                  logoDataUrl={logoDataUrl}
                  logoFileName={logoFileName}
                  onUploadLogoFile={handleUploadLogoFile}
                  onRemoveLogo={() => {
                    setLogoDataUrl(null);
                    setLogoFileName('');
                    showToast('Marca central removida.', 'info');
                  }}
                  pngRes={pngRes}
                  setPngRes={setPngRes}
                  contrastRatio={contrastRatio}
                  isInvertedLightOnDark={isInvertedLightOnDark}
                  onResetStyle={handleResetStyle}
                  onInvertColors={handleInvertColors}
                />
              </div>

              {/* COLUNA DIREITA (5 COLUNAS): PRÉVIA, TESTE ÓPTICO & EXPORTAÇÃO */}
              <PreviewStage
                currentType={currentType}
                previewPayload={previewPayload}
                previewSvg={previewSvg}
                previewError={previewError}
                qrDensityInfo={qrDensityInfo}
                bgColor={bgColor}
                transparentBg={transparentBg}
                frameText={frameText}
                pngRes={pngRes}
                exportFormat={exportFormat}
                setExportFormat={setExportFormat}
                isGeneratingBatch={isGeneratingBatch}
                batchProgress={batchProgress}
                generatedBatchCount={generatedBatch.length}
                isExportingZip={isExportingZip}
                incognito={incognito}
                setIncognito={setIncognito}
                onCopyPreviewImage={handleCopyPreviewImage}
                onDownloadPreview={handleDownloadPreview}
                onCopyPixPayload={async () => {
                  if (!previewPayload) return;
                  const ok = await copyTextSafe(previewPayload);
                  if (ok) {
                    showToast(
                      'Código PIX Copia e Cola copiado para a área de transferência!',
                      'success'
                    );
                  } else {
                    showToast('Não foi possível copiar o código PIX automaticamente.', 'warning');
                  }
                }}
                onSharePreview={handleSharePreview}
                onPrintSign={handlePrintSign}
                onGenerateBatch={handleGenerateBatch}
                onDownloadAllZip={handleDownloadAllZip}
              />
            </div>

            {/* ERROS DE VALIDAÇÃO EM LOTE */}
            {batchErrors.length > 0 && (
              <div className="space-y-2" role="alert">
                {batchErrors.map((err, idx) => (
                  <div
                    key={idx}
                    className="brutal-card p-3 bg-[var(--error)] text-white text-xs font-mono-tabular flex items-center gap-2"
                  >
                    <strong>{err.label}:</strong>
                    <span>{err.msg}</span>
                  </div>
                ))}
              </div>
            )}

            {/* GRADE DE QR CODES GERADOS EM LOTE */}
            {generatedBatch.length > 0 && (
              <section className="space-y-4 pt-4 border-t-2 border-[var(--border-col)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-lg uppercase">
                    Grade Gerada ({generatedBatch.length} QR Code
                    {generatedBatch.length === 1 ? '' : 's'})
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <label htmlFor="batch_label_preset_select" className="sr-only">
                      Formato da folha de etiquetas A4
                    </label>
                    <select
                      id="batch_label_preset_select"
                      value={batchLabelPreset}
                      onChange={(e) => setBatchLabelPreset(e.target.value as LabelSheetPresetId)}
                      aria-label="Formato da folha de etiquetas adesivas A4"
                      className="brutal-input min-h-[44px] px-3 py-2 text-xs font-mono-tabular font-bold"
                    >
                      {LABEL_SHEET_PRESETS.map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.name}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const opened = openPrintableLabelSheet(
                          generatedBatch.map((item) => ({
                            label: item.label,
                            svgData: item.svgData,
                          })),
                          batchLabelPreset,
                          {
                            showCutBorders: true,
                            showCaption: true,
                            title: `Etiquetas QR PRO (${generatedBatch.length} itens)`,
                          }
                        );
                        if (!opened) {
                          showToast(
                            'Não foi possível abrir a folha de etiquetas. Permita pop-ups para este site.',
                            'warning'
                          );
                        }
                      }}
                      className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[#FACC15] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center gap-1.5"
                    >
                      <Tags className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Imprimir Etiquetas A4
                    </button>
                    <button
                      type="button"
                      onClick={() => setGeneratedBatch([])}
                      className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
                    >
                      Limpar Grade
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {generatedBatch.map((item, idx) => (
                    <LazyBatchCard
                      key={`${item.name}_${idx}`}
                      item={item}
                      pngRes={pngRes}
                      eager={generatedBatch.length <= 50 || idx < 16}
                      onCopy={async (payload) => {
                        const ok = await copyTextSafe(payload);
                        if (ok) {
                          showToast('Código copiado para a área de transferência.', 'success');
                        } else {
                          showToast('Não foi possível copiar para a área de transferência.', 'warning');
                        }
                      }}
                      onDownloadPngError={() =>
                        showToast('Erro ao converter item do lote para PNG.', 'error')
                      }
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* MODAL DE CHAVE GEMINI IA (Isolamento em Sessão por Padrão + Aviso de Privacidade) */}
      <ModalDialog
        isOpen={showAiKeyModal}
        onClose={() => setShowAiKeyModal(false)}
        titleId="aiKeyModalTitle"
        title="Assistente Opcional · Google Gemini"
        maxWidthClass="max-w-lg"
      >
        {incognito && (
          <div
            role="alert"
            className="p-3.5 bg-[#FACC15] text-[#0C0C0C] border-2 border-[#0C0C0C] space-y-2 text-xs"
          >
            <div className="font-mono-tabular font-extrabold uppercase flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>Modo Privacidade Ativo — Consulta Externa Bloqueada</span>
            </div>
            <p className="leading-relaxed">
              Enquanto o Modo Privacidade estiver ligado, o QR PRO bloqueia qualquer conexão com a
              API externa do Gemini e impede o salvamento de chaves para proteger seus dados.
            </p>
            <button
              type="button"
              onClick={() => setIncognito(false)}
              className="brutal-btn min-h-[44px] px-3.5 py-1.5 bg-[#0C0C0C] text-[#F4F4EF] font-mono-tabular text-xs font-bold uppercase"
            >
              Desativar Modo Privacidade Agora
            </button>
          </div>
        )}

        <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
          Todos os recursos principais do QR PRO funcionam <strong>100% offline</strong> sem chave.
          Se desejar, conecte sua chave gratuita do Google AI Studio para criar frases de WhatsApp e
          explicar códigos lidos no Scanner.
        </p>

        <div>
          <label
            htmlFor="gemini_api_key_input"
            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
          >
            Chave de API (Google AI Studio)
          </label>
          <div className="relative">
            <input
              id="gemini_api_key_input"
              type={showAiKeyPlain ? 'text' : 'password'}
              disabled={incognito}
              value={aiKeyInput}
              onChange={(e) => setAiKeyInput(e.target.value)}
              placeholder="AIzaSy..."
              autoComplete="off"
              spellCheck={false}
              className="brutal-input w-full min-h-[44px] pl-3 pr-12 py-2 text-xs font-mono-tabular"
            />
            <button
              type="button"
              onClick={() => setShowAiKeyPlain((v) => !v)}
              aria-label={showAiKeyPlain ? 'Ocultar chave da API' : 'Mostrar chave da API'}
              className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              {showAiKeyPlain ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-2">
          <div className="font-mono-tabular text-xs font-bold uppercase flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[var(--success)] shrink-0" />
            <span>
              {aiKeyStorageMode === 'session'
                ? 'Padrão Seguro: Salvar apenas nesta sessão (apaga ao fechar a aba)'
                : 'Persistente: Lembrar chave neste navegador (localStorage)'}
            </span>
          </div>

          <label
            htmlFor="ai_key_remember_local"
            className={`flex items-center gap-2.5 cursor-pointer min-h-[44px] ${
              incognito ? 'opacity-50 pointer-events-none' : ''
            }`}
          >
            <input
              id="ai_key_remember_local"
              type="checkbox"
              disabled={incognito}
              checked={!incognito && aiKeyStorageMode === 'local'}
              onChange={(e) => setAiKeyStorageMode(e.target.checked ? 'local' : 'session')}
              className="w-4 h-4 accent-[#25D366]"
            />
            <span className="text-xs font-medium">
              Lembrar neste navegador (<code>localStorage</code>) — desmarque em computadores
              compartilhados
            </span>
          </label>
        </div>

        <div className="p-3 border border-[var(--border-col)] bg-[var(--bg)] text-xs space-y-1.5 leading-relaxed">
          <div className="font-mono-tabular font-bold uppercase text-[11px]">
            Proteção Automática de Credenciais
          </div>
          <p className="text-[var(--fg-muted)]">
            Antes de qualquer análise pela IA, senhas de redes Wi-Fi (<code>P:...</code>) e tokens
            ou chaves em links (<code>token=</code>, <code>key=</code>, <code>password=</code>,{' '}
            <code>secret=</code>) são <strong>mascarados automaticamente</strong> no seu navegador.
          </p>
          {previewRedactionCheck.hadSecrets && (
            <p className="font-mono-tabular text-[11px] font-bold text-[var(--success)]">
              ✓ Segredo detectado no código atual: ele será ocultado automaticamente antes de
              qualquer envio externo.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              clearGeminiApiKey();
              setAiKeyInput('');
              setAiKeyStorageMode('session');
              setAiKeyConfigured(false);
              setShowAiKeyModal(false);
              showToast('Chave da API Gemini removida deste navegador.', 'info');
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-[var(--error)] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remover Chave
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={() => setShowAiKeyModal(false)}
              className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={incognito}
              onClick={() => {
                const trimmed = aiKeyInput.trim();
                const targetMode: AiKeyStorageMode = incognito ? 'session' : aiKeyStorageMode;
                setGeminiApiKey(trimmed, targetMode);
                setAiKeyConfigured(hasGeminiApiKey());
                setShowAiKeyModal(false);
                if (trimmed) {
                  showToast(
                    targetMode === 'local'
                      ? 'Chave Gemini salva neste navegador.'
                      : 'Chave Gemini salva apenas para esta sessão!',
                    'success'
                  );
                } else {
                  showToast('Chave da API Gemini removida.', 'info');
                }
              }}
              className="brutal-btn min-h-[44px] px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
            >
              Salvar Chave
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* MODAL DE AJUDA & DICAS DE SEGURANÇA (Tecla F1) */}
      <ModalDialog
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        titleId="helpModalTitle"
        title="Guia Rápido & Atalhos · QR PRO Studio v4.2"
        maxWidthClass="max-w-xl"
      >
        <div className="space-y-3 text-xs leading-relaxed">
          <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-1">
            <div className="font-mono-tabular font-extrabold uppercase">
              1. 14 Protocolos & Kits Prontos de Negócio (1 Clique)
            </div>
            <p className="text-[var(--fg-muted)]">
              Crie códigos para <strong>14 formatos</strong> (WhatsApp, PIX oficial com CRC16,
              Wi-Fi, Contato <strong>.VCF</strong>, Evento <strong>.ICS</strong>,{' '}
              <strong>Redes Sociais</strong>, <strong>Avaliação Google 5★</strong>,{' '}
              <strong>Campanha UTM</strong> e mais). Use os <strong>Kits Prontos</strong> no topo
              do Gerador para aplicar protocolo, cores e moldura em 1 clique.
            </p>
          </div>

          <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-1">
            <div className="font-mono-tabular font-extrabold uppercase">
              2. Motor ISO Multi-Modo, Estilização Avançada & Regra 10:1
            </div>
            <p className="text-[var(--fg-muted)]">
              O motor escolhe automaticamente <strong>Numérico</strong>,{' '}
              <strong>Alfanumérico (-35% módulos)</strong> ou <strong>UTF-8</strong>. Personalize
              com <strong>Gradiente Linear</strong>, <strong>Cor Independente dos Olhos</strong> e
              módulos <strong>Losango</strong> ou <strong>Clássico</strong>, conferindo o tamanho
              mínimo em cm na <strong>Calculadora de Impressão (10:1)</strong> e no{' '}
              <strong>Teste de Leitura Óptica</strong>.
            </p>
          </div>

          <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-1">
            <div className="font-mono-tabular font-extrabold uppercase">
              3. Scanner com Escudo Anti-Golpe & Conferência PIX
            </div>
            <p className="text-[var(--fg-muted)]">
              Ao ler um QR Code, verificamos localmente a integridade matemática do PIX (CRC16),
              alertamos sobre domínios disfarçados (<em>punycode</em>) ou redes abertas e mantemos o
              botão de <strong>Câmera do Sistema</strong> para uso offline ou no Google Drive.
            </p>
          </div>

          <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-1">
            <div className="font-mono-tabular font-extrabold uppercase">
              4. Cartões Frente & Verso, Etiquetas A4 & Backup JSON
            </div>
            <p className="text-[var(--fg-muted)]">
              Monte cartões 90×50mm <strong>Frente & Verso</strong> a 300 DPI (com alvo vCard,
              WhatsApp, Site ou PIX), imprima lotes em{' '}
              <strong>Folhas de Etiquetas Adesivas A4</strong> (2×5, 3×7 Pimaco, 4×10 Patrimônio) e
              use <strong>Importar / Exportar Backup .JSON</strong> no Histórico para migrar seus
              favoritos com segurança.
            </p>
          </div>

          <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] space-y-1">
            <div className="font-mono-tabular font-extrabold uppercase">
              5. Privacidade & Atalhos de Teclado
            </div>
            <p className="text-[var(--fg-muted)]">
              Tudo roda localmente no seu navegador. Ative o <strong>Modo Privacidade</strong> no
              topo para pausar o histórico. Atalhos no Gerador:{' '}
              <kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border-col)] font-mono-tabular font-bold text-[var(--fg)]">
                Ctrl+Shift+C
              </kbd>{' '}
              copia imagem PNG,{' '}
              <kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border-col)] font-mono-tabular font-bold text-[var(--fg)]">
                Ctrl+S
              </kbd>{' '}
              baixa o arquivo ativo,{' '}
              <kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border-col)] font-mono-tabular font-bold text-[var(--fg)]">
                F1
              </kbd>{' '}
              abre esta ajuda e{' '}
              <kbd className="px-1.5 py-0.5 bg-[var(--surface)] border border-[var(--border-col)] font-mono-tabular font-bold text-[var(--fg)]">
                Esc
              </kbd>{' '}
              fecha janelas.
            </p>
          </div>
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => setShowHelpModal(false)}
            className="brutal-btn min-h-[44px] px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Entendi, Vamos Criar
          </button>
        </div>
      </ModalDialog>

      {/* NOTIFICAÇÕES RÁPIDAS (TOASTS) */}
      <div
        aria-live="polite"
        className="no-print fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => {
          const toastConfig: Record<
            ToastType,
            { borderCol: string; iconColor: string; IconComp: React.FC<{ className?: string }> }
          > = {
            success: { borderCol: '#25D366', iconColor: '#4ADE80', IconComp: Check },
            info: { borderCol: '#00CFFF', iconColor: '#00CFFF', IconComp: Info },
            warning: { borderCol: '#FACC15', iconColor: '#FACC15', IconComp: AlertTriangle },
            error: { borderCol: '#F87171', iconColor: '#F87171', IconComp: XCircle },
          };
          const cfg = toastConfig[t.type] || toastConfig.info;
          const ToastIcon = cfg.IconComp;
          return (
            <div
              key={t.id}
              style={{
                backgroundColor: '#0C0C0C',
                color: '#F4F4EF',
                borderColor: cfg.borderCol,
                boxShadow: `4px 4px 0px ${cfg.borderCol}`,
              }}
              className="pointer-events-auto border-2 px-4 py-3 font-mono-tabular text-xs font-bold flex items-center gap-2.5"
            >
              <ToastIcon className="w-4 h-4 shrink-0" />
              <span>{t.msg}</span>
            </div>
          );
        })}
      </div>

      {/* RODAPÉ LIMPO */}
      <footer className="border-t-2 border-[var(--border-col)] bg-[var(--surface)] py-5 px-6 text-center font-mono-tabular text-xs text-[var(--fg-muted)]">
        QR PRO Studio · Vetor ISO/IEC 18004, Cartões 300 DPI & Escudo Local de Segurança · 100% no
        Seu Navegador
      </footer>
    </div>
  );
}
