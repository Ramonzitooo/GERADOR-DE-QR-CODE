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
} from 'lucide-react';
import JSZip from 'jszip';
import {
  ErrorCorrectionLevel,
  ModuleStyle,
  EyeStyle,
  FrameStyle,
  generateQrSvgString,
  calculateContrastRatio,
  sanitizeSvg,
} from './utils/qrEngine';
import {
  QRProtocolType,
  BusinessCardContact,
  buildWhatsappUrl,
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
} from './utils/qrProtocols';
import {
  getGeminiApiKey,
  setGeminiApiKey,
  hasGeminiApiKey,
  suggestWhatsappMessagesWithAi,
} from './utils/aiHelper';
import { ScannerView } from './components/ScannerView';
import { HistoryView, HistoryRecord } from './components/HistoryView';
import { BusinessCardStudio } from './components/BusinessCardStudio';
import { ModalDialog } from './components/ModalDialog';
import { ProtocolForm, PROTOCOL_TABS } from './components/ProtocolForm';
import { StyleCustomizer } from './components/StyleCustomizer';
import { PreviewStage } from './components/PreviewStage';
import { BatchView } from './components/BatchView';
import { svgToPngBlob, triggerDownload, copyTextSafe } from './lib/exportUtils';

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
const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_BATCH_ITEMS = 5000;

function loadHistoryRecords(): HistoryRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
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
      }));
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
          title="Copiar payload"
          aria-label={`Copiar payload de ${item.label}`}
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
          Carregando vetor...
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
          aria-label={`Baixar SVG de ${item.label}`}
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
          aria-label={`Baixar PNG de ${item.label}`}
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

  // Campos de todos os 11 protocolos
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
  });

  // Personalização Gráfica
  const [fgColor, setFgColor] = useState('#0C0C0C');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [transparentBg, setTransparentBg] = useState(false);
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

  // Contato transferido do vCard para o Estúdio de Cartões
  const [prefilledCardContact, setPrefilledCardContact] = useState<BusinessCardContact | null>(
    null
  );

  // Modais e Assistente IA
  const [showHelpModal, setShowHelpModal] = useState(false);
  const [showAiKeyModal, setShowAiKeyModal] = useState(false);
  const [aiKeyInput, setAiKeyInput] = useState(() => getGeminiApiKey());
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
    }, 3500);
    toastTimersRef.current.set(id, timerId);
  }, []);

  useEffect(() => {
    const timersMap = toastTimersRef.current;
    return () => {
      timersMap.forEach((timerId) => window.clearTimeout(timerId));
      timersMap.clear();
    };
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

  // Ao ativar o modo incógnito, remove senha Wi-Fi salva no sessionStorage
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

  const handleUploadLogoFile = (file: File) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('O logotipo excede o limite máximo de 2 MB.', 'error');
      return;
    }

    const allowedMimes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml'];
    const isSvg =
      file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg');

    if (!allowedMimes.includes(file.type) && !isSvg) {
      showToast('Formato de logotipo não suportado. Use PNG, JPG, WEBP ou SVG.', 'error');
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
          showToast('Logotipo SVG sanitizado e aplicado (ECC H ativado)!', 'success');
        } catch {
          showToast('Erro ao processar e sanitizar logotipo SVG.', 'error');
        }
      };
      reader.onerror = () => {
        showToast('Erro ao ler o arquivo de logotipo.', 'error');
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = String(ev.target?.result || '');
      if (!/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i.test(result)) {
        showToast('Imagem de logotipo inválida.', 'error');
        return;
      }
      setLogoDataUrl(result);
      setLogoFileName(file.name);
      showToast('Logotipo central aplicado (ECC H ativado)!', 'success');
    };
    reader.onerror = () => {
      showToast('Erro ao ler o arquivo de logotipo.', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleSuggestWhatsappWithAi = async () => {
    if (!hasGeminiApiKey()) {
      setShowAiKeyModal(true);
      return;
    }
    setIsSuggestingAi(true);
    try {
      const suggestions = await suggestWhatsappMessagesWithAi(
        fields.wa_message || 'Atendimento comercial e orçamento'
      );
      if (suggestions.length > 0) {
        setWhatsappSuggestions(suggestions);
        showToast('Novas sugestões geradas com Gemini 2.5 Flash!', 'success');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao consultar IA.', 'error');
    } finally {
      setIsSuggestingAi(false);
    }
  };

  const addHistoryRecord = (record: Omit<HistoryRecord, 'id' | 'timestamp'>) => {
    if (incognito || !record.payload.trim()) return;
    setHistoryItems((prev) => {
      if (
        prev.length > 0 &&
        prev[0].payload === record.payload &&
        prev[0].source === record.source
      ) {
        return prev;
      }
      const next: HistoryRecord[] = [
        {
          ...record,
          id: `h_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          timestamp: Date.now(),
        },
        ...prev,
      ].slice(0, 100);
      try {
        localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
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
      default:
        return null;
    }
  }, [currentType, fields]);

  // SVG da Prévia Principal (margin: 3 conforme GEMINI.md §3.3.3, sem silenciar erro de capacidade)
  const previewResult = useMemo((): { svg: string | null; error: string | null } => {
    if (!previewPayload) return { svg: null, error: null };
    try {
      const rawSvg = generateQrSvgString(previewPayload, {
        width: 240,
        margin: 3,
        color: fgColor,
        background: bgColor,
        transparentBg,
        moduleStyle,
        eyeStyle,
        logoDataUrl,
        frameStyle,
        frameText,
        ecl: logoDataUrl ? 'H' : ecl,
      });
      return { svg: sanitizeSvg(rawSvg), error: null };
    } catch (err) {
      return {
        svg: null,
        error:
          err instanceof Error
            ? `O conteúdo informado excede a capacidade máxima da Versão 20 do QR Code (${err.message}). Reduza o texto ou o nível de correção de erro.`
            : 'O conteúdo excede a capacidade máxima do QR Code. Reduza os campos.',
      };
    }
  }, [
    previewPayload,
    fgColor,
    bgColor,
    transparentBg,
    moduleStyle,
    eyeStyle,
    logoDataUrl,
    frameStyle,
    frameText,
    ecl,
  ]);

  const previewSvg = previewResult.svg;
  const previewError = previewResult.error;

  const contrastRatio = useMemo(
    () => calculateContrastRatio(fgColor, bgColor, transparentBg),
    [fgColor, bgColor, transparentBg]
  );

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
        errors.push({ label: 'WhatsApp', msg: 'Informe ao menos um número com DDD.' });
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
            errors.push({ label: line, msg: 'Número incompleto (mínimo 8 dígitos).' });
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
        errors.push({ label: 'URL', msg: 'Insira ao menos um link válido.' });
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
            errors.push({ label: u, msg: 'Endereço inválido ou protocolo bloqueado.' });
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
        errors.push({ label: 'E-mail', msg: 'Insira ao menos um e-mail.' });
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
        errors.push({ label: 'SMS', msg: 'Insira ao menos um telefone.' });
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
            errors.push({ label: n, msg: 'Telefone incompleto.' });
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
        errors.push({ label: 'Telefone', msg: 'Insira ao menos um telefone.' });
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
            errors.push({ label: n, msg: 'Telefone incompleto.' });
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
        errors.push({ label: 'Texto', msg: 'Digite ao menos uma linha de texto.' });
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
            ? 'Informe coordenadas válidas: Latitude entre -90 e 90, Longitude entre -180 e 180.'
            : 'Preencha todos os campos obrigatórios para gerar o QR Code.',
      });
      return { items, errors };
    }

    const labelMap: Record<string, string> = {
      pix: `PIX: ${fields.pix_name}`,
      wifi: `Wi-Fi: ${fields.wifi_ssid}`,
      vcard: `${fields.vc_firstName} ${fields.vc_lastName}`.trim() || 'Contato',
      event: fields.ev_title || 'Evento',
      geo: fields.geo_label || `${fields.geo_lat}, ${fields.geo_lng}`,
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
      showToast(errors[0]?.msg || 'Verifique os campos obrigatórios.', 'warning');
      return;
    }

    setIsGeneratingBatch(true);
    setBatchProgress(0);

    // Congela opções visuais no momento da geração do lote
    const frozenFg = fgColor;
    const frozenBg = bgColor;
    const frozenTransparent = transparentBg;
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
            msg: err instanceof Error ? err.message : 'Erro ao codificar QR Code',
          });
        }

        // Chunk execution asynchronously every 5 items to keep UI responsive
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
        showToast(`${results.length} QR Code(s) gerado(s) com sucesso!`, 'success');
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
      showToast('Preencha dados válidos para copiar a imagem do QR Code.', 'warning');
      return;
    }
    try {
      const hiSvg = generateQrSvgString(previewPayload, {
        width: pngRes,
        margin: 2,
        color: fgColor,
        background: bgColor,
        transparentBg,
        moduleStyle,
        eyeStyle,
        logoDataUrl,
        frameStyle,
        frameText,
        ecl: logoDataUrl ? 'H' : ecl,
      });
      const blob = await svgToPngBlob(hiSvg, {
        width: pngRes,
        backgroundColor: bgColor,
        transparentBg,
      });
      if (navigator.clipboard && window.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        addHistoryRecord({
          type: currentType,
          source: 'gen',
          label: `Cópia ${currentType.toUpperCase()}`,
          payload: previewPayload,
        });
        showToast('Imagem PNG copiada! Cole com Ctrl+V no WhatsApp, Canva ou Figma.', 'success');
      } else {
        triggerDownload(URL.createObjectURL(blob), `qrcode-${currentType}.png`);
        showToast('Download PNG iniciado!', 'info');
      }
    } catch {
      showToast('Não foi possível copiar diretamente; use o botão Baixar PNG.', 'warning');
    }
  };

  const handleDownloadPreview = async (fmt: 'svg' | 'png') => {
    if (!previewPayload || previewError) {
      showToast('Preencha os dados corretamente primeiro.', 'warning');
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
          moduleStyle,
          eyeStyle,
          logoDataUrl,
          frameStyle,
          frameText,
          ecl: logoDataUrl ? 'H' : ecl,
        })
      );
      addHistoryRecord({
        type: currentType,
        source: 'gen',
        label: `Download ${currentType.toUpperCase()}`,
        payload: previewPayload,
      });
      if (fmt === 'svg') {
        const blob = new Blob([hiSvg], { type: 'image/svg+xml;charset=utf-8' });
        triggerDownload(URL.createObjectURL(blob), `qrcode-${currentType}-${Date.now()}.svg`);
        showToast('Vetor SVG baixado com sucesso!', 'success');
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
        showToast(`Imagem PNG (${pngRes}px) baixada!`, 'success');
      }
    } catch {
      showToast('Erro ao exportar arquivo.', 'error');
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
        `Pacote ZIP com ${generatedBatch.length} arquivo(s) ${exportFormat.toUpperCase()} baixado!`,
        'success'
      );
    } catch {
      showToast('Erro ao compactar pacote ZIP.', 'error');
    } finally {
      setIsExportingZip(false);
    }
  };

  const applyBatchTextToGenerator = (rawText: string, targetProtocol: QRProtocolType) => {
    const parsed = parseBatchItemsFromText(rawText, targetProtocol).slice(0, MAX_BATCH_ITEMS);
    if (parsed.length === 0) {
      showToast(
        `Nenhum item compatível com ${targetProtocol.toUpperCase()} encontrado.`,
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
      `${parsed.length} registro(s) importado(s) para ${targetProtocol.toUpperCase()}!`,
      'success'
    );
  };

  const handleImportCsvFile = (file: File, targetProtocol: QRProtocolType) => {
    if (!file) return;
    if (file.size > MAX_UPLOAD_BYTES) {
      showToast('O arquivo excede o limite de segurança de 2 MB.', 'error');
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
      showToast('Formato inválido. Envie um arquivo .CSV ou .TXT.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawText = String(ev.target?.result || '');
      applyBatchTextToGenerator(rawText, targetProtocol);
    };
    reader.onerror = () => {
      showToast('Erro ao ler o arquivo de lote.', 'error');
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
    showToast(`Dados carregados no formulário de ${parsed.type.toUpperCase()}!`, 'info');
  };

  const handlePrefillCardFromVCard = () => {
    const fullName = `${fields.vc_firstName || ''} ${fields.vc_lastName || ''}`.trim();
    setPrefilledCardContact({
      fullName: fullName || 'Contato vCard',
      jobTitle: fields.vc_title || '',
      company: fields.vc_org || '',
      phone: fields.vc_phone || '',
      email: fields.vc_email || '',
      website: fields.vc_url || '',
      cardTheme: 'brutalist-light',
      qrTarget: 'vcard',
    });
    setWorkspaceMode('cards');
    showToast('Contato transferido para o Estúdio de Cartões 90×50mm!', 'success');
  };

  const pixValidation = useMemo(() => detectPixKey(fields.pix_key), [fields.pix_key]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      {/* TOP BAR CONTRACT (3 Zonas em Desktop; Barra Responsiva em Mobile) */}
      <header className="sticky top-0 z-40 bg-[var(--surface)] border-b-2 border-[var(--border-col)] px-4 sm:px-6 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 bg-[var(--accent)] border-2 border-[var(--border-col)] flex items-center justify-center text-[#0C0C0C]">
            <QrCode className="w-5 h-5 stroke-[2.5]" />
          </div>
          <span className="font-display text-base sm:text-lg tracking-tight uppercase whitespace-nowrap">
            QR PRO Studio
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0 md:order-3">
          <button
            type="button"
            onClick={() => {
              setAiKeyInput(getGeminiApiKey());
              setShowAiKeyModal(true);
            }}
            title="Configurar Assistente Gemini IA"
            aria-label="Configurar chave da API Gemini"
            className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            title="Guia Rápido e Atalhos (F1)"
            aria-label="Abrir ajuda e atalhos (F1)"
            className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            title="Alternar Tema Claro/Escuro"
            aria-label="Alternar tema claro ou escuro"
            className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--fg)] flex items-center justify-center"
          >
            {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>
        </div>

        <nav
          aria-label="Modos da Plataforma"
          className="w-full md:w-auto md:order-2 grid grid-cols-5 md:flex items-center gap-1 sm:gap-2 pt-1 md:pt-0"
        >
          {[
            { id: 'generator', label: 'Gerador Universal', shortLabel: 'Gerador', icon: QrCode },
            { id: 'cards', label: 'Cartões de Visita', shortLabel: 'Cartões', icon: CreditCard },
            { id: 'batch', label: 'Importar Lote', shortLabel: 'Lote', icon: Layers },
            { id: 'scanner', label: 'Scanner Óptico', shortLabel: 'Scanner', icon: ScanLine },
            {
              id: 'history',
              label: `Histórico (${historyItems.length})`,
              shortLabel: `Hist (${historyItems.length})`,
              icon: History,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = workspaceMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                aria-current={active ? 'page' : undefined}
                onClick={() => setWorkspaceMode(tab.id as AppWorkspaceMode)}
                className={`brutal-btn min-h-[44px] px-1.5 sm:px-3 py-2 text-[10px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#FACC15] text-[#0C0C0C]'
                    : 'bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                <Icon className="hidden sm:inline w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">{tab.label}</span>
                <span className="lg:hidden">{tab.shortLabel}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* CONTEÚDO PRINCIPAL */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {workspaceMode === 'cards' && (
          <BusinessCardStudio
            moduleStyle={moduleStyle}
            eyeStyle={eyeStyle}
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
              addHistoryRecord({
                type,
                source: 'scan',
                label: `Scan ${type.toUpperCase()}`,
                payload,
              });
            }}
            onReopenInGenerator={handleReopenPayload}
            onConfigureAiKey={() => {
              setAiKeyInput(getGeminiApiKey());
              setShowAiKeyModal(true);
            }}
            showToast={showToast}
          />
        )}

        {workspaceMode === 'history' && (
          <HistoryView
            items={historyItems}
            onReopen={(item) => handleReopenPayload(item.payload)}
            onDelete={(id) => {
              setHistoryItems((prev) => {
                const next = prev.filter((x) => x.id !== id);
                try {
                  localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
                } catch {
                  // ignore
                }
                return next;
              });
              showToast('Registro removido.', 'info');
            }}
            onClearAll={() => {
              setHistoryItems([]);
              try {
                localStorage.removeItem(HISTORY_STORAGE_KEY);
              } catch {
                // ignore
              }
              showToast('Histórico limpo com sucesso!', 'success');
            }}
            onExportJson={() => {
              const blob = new Blob([JSON.stringify(historyItems, null, 2)], {
                type: 'application/json;charset=utf-8',
              });
              triggerDownload(
                URL.createObjectURL(blob),
                `qrpro_historico_${Date.now()}.json`
              );
              showToast('Arquivo JSON exportado!', 'success');
            }}
            onExportCsv={() => {
              const csvContent = formatHistoryCsv(historyItems);
              const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
              triggerDownload(URL.createObjectURL(blob), `qrpro_historico_${Date.now()}.csv`);
              showToast('Planilha CSV exportada com proteção OWASP!', 'success');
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
          />
        )}

        {workspaceMode === 'generator' && (
          <div className="space-y-6">
            {/* Barra de Seleção dos 11 Protocolos */}
            <div
              role="tablist"
              aria-label="Protocolos de QR Code"
              className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-11 gap-1.5"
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
                    className={`brutal-btn min-h-[44px] py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-mono-tabular font-bold uppercase ${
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
                />

                <StyleCustomizer
                  fgColor={fgColor}
                  setFgColor={setFgColor}
                  bgColor={bgColor}
                  setBgColor={setBgColor}
                  transparentBg={transparentBg}
                  setTransparentBg={setTransparentBg}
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
                  }}
                  pngRes={pngRes}
                  setPngRes={setPngRes}
                  contrastRatio={contrastRatio}
                  isInvertedLightOnDark={isInvertedLightOnDark}
                />
              </div>

              {/* COLUNA DIREITA (5 COLUNAS): VIEWPORT STICKY DE PRÉVIA & EXPORTAÇÃO */}
              <PreviewStage
                currentType={currentType}
                previewPayload={previewPayload}
                previewSvg={previewSvg}
                previewError={previewError}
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
                    showToast('Código PIX Copia-e-Cola copiado!', 'success');
                  } else {
                    showToast('Falha ao copiar código PIX.', 'warning');
                  }
                }}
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
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg uppercase">
                    Lote Gerado ({generatedBatch.length} QR Code
                    {generatedBatch.length === 1 ? '' : 's'})
                  </h2>
                  <button
                    type="button"
                    onClick={() => setGeneratedBatch([])}
                    className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
                  >
                    Limpar Grade
                  </button>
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
                          showToast('Conteúdo copiado!', 'success');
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

      {/* MODAL DE CHAVE GEMINI IA */}
      <ModalDialog
        isOpen={showAiKeyModal}
        onClose={() => setShowAiKeyModal(false)}
        titleId="aiKeyModalTitle"
        title="Assistente IA · Gemini 2.5 Flash"
      >
        <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
          Opcional: informe sua chave da API Google Gemini (salva apenas localmente no seu
          navegador) para explicar códigos lidos no Scanner e gerar sugestões de mensagens para
          WhatsApp.
        </p>
        <div>
          <label
            htmlFor="gemini_api_key_input"
            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
          >
            Chave de API (Google AI Studio)
          </label>
          <input
            id="gemini_api_key_input"
            type="password"
            value={aiKeyInput}
            onChange={(e) => setAiKeyInput(e.target.value)}
            placeholder="AIzaSy..."
            className="brutal-input w-full min-h-[44px] px-3 py-2 text-xs font-mono-tabular"
          />
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => {
              setGeminiApiKey('');
              setAiKeyInput('');
              setShowAiKeyModal(false);
              showToast('Chave Gemini removida deste navegador.', 'info');
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
          >
            Limpar
          </button>
          <button
            type="button"
            onClick={() => {
              const trimmed = aiKeyInput.trim();
              setGeminiApiKey(trimmed);
              setShowAiKeyModal(false);
              if (trimmed) {
                showToast('Chave da API Gemini salva localmente!', 'success');
              } else {
                showToast('Chave da API Gemini removida.', 'info');
              }
            }}
            className="brutal-btn min-h-[44px] px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Salvar Chave
          </button>
        </div>
      </ModalDialog>

      {/* MODAL DE AJUDA (Tecla F1) */}
      <ModalDialog
        isOpen={showHelpModal}
        onClose={() => setShowHelpModal(false)}
        titleId="helpModalTitle"
        title="Guia Rápido & Atalhos · QR PRO Studio"
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3 text-xs leading-relaxed">
          <p>
            <strong>1. Gerador Universal (11 Protocolos):</strong> Crie QR Codes em vetor puro (SVG)
            ou PNG até 3600px (300 DPI) para WhatsApp, PIX (com cálculo CRC16 oficial do Banco
            Central), Wi-Fi, vCard 4.0, Eventos iCalendar e mais.
          </p>
          <p>
            <strong>2. Estúdio de Cartões de Visita (90×50mm @ 300 DPI):</strong> Monte cartões
            individuais ou importe uma planilha CSV da sua equipe inteira, com sangria técnica de
            3mm e marcas de corte para pré-impressão gráfica.
          </p>
          <p>
            <strong>3. Scanner Óptico & Câmera Nativa (Google Drive / Offline):</strong> Em
            ambientes restritos sem HTTPS ou dentro do visualizador do Google Drive/Android, utilize
            o botão de <em>Câmera Nativa do Sistema</em> para leitura instantânea.
          </p>
          <p>
            <strong>4. Atalhos de Teclado:</strong> Pressione <kbd className="px-1.5 py-0.5 bg-[var(--surface-2)] border border-[var(--border-col)] font-mono-tabular font-bold">F1</kbd> a qualquer
            momento para abrir ou fechar este guia, e <kbd className="px-1.5 py-0.5 bg-[var(--surface-2)] border border-[var(--border-col)] font-mono-tabular font-bold">Esc</kbd> para fechar janelas
            modais.
          </p>
          <p>
            <strong>5. Privacidade Total:</strong> Todo o processamento gráfico, codificação
            Reed-Solomon ISO 18004 e leitura óptica ocorrem 100% localmente no seu dispositivo.
          </p>
        </div>
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={() => setShowHelpModal(false)}
            className="brutal-btn min-h-[44px] px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Entendi
          </button>
        </div>
      </ModalDialog>

      {/* TOASTS */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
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
        QR PRO Studio · Motor Vetorial ISO 18004 & Estúdio de Cartões de Visita · Processamento 100%
        Client-Side
      </footer>
    </div>
  );
}
