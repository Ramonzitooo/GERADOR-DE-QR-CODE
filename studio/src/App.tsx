import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  QrCode,
  ScanLine,
  History,
  CreditCard,
  Layers,
  Sun,
  Moon,
  Copy,
  Download,
  Archive,
  Upload,
  Trash2,
  Check,
  Sparkles,
  Eye,
  EyeOff,
  HelpCircle,
  X,
  MessageSquare,
  Link as LinkIcon,
  Landmark,
  Wifi,
  UserSquare2,
  Calendar,
  Mail,
  MessageCircle,
  Phone,
  MapPin,
  FileText,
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

type AppWorkspaceMode = 'generator' | 'cards' | 'scanner' | 'history' | 'batch';

interface GeneratedBatchItem {
  name: string;
  label: string;
  payload: string;
  svgData: string;
}

const PROTOCOL_TABS: {
  id: QRProtocolType;
  label: string;
  accent: string;
  batch: boolean;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'whatsapp', label: 'WhatsApp', accent: '#25D366', batch: true, icon: MessageSquare },
  { id: 'url', label: 'URL / Link', accent: '#00CFFF', batch: true, icon: LinkIcon },
  { id: 'pix', label: 'PIX Bacen', accent: '#32BCAD', batch: false, icon: Landmark },
  { id: 'vcard', label: 'vCard', accent: '#A78BFA', batch: false, icon: UserSquare2 },
  { id: 'wifi', label: 'Wi-Fi', accent: '#FACC15', batch: false, icon: Wifi },
  { id: 'event', label: 'Evento', accent: '#F43F5E', batch: false, icon: Calendar },
  { id: 'email', label: 'E-mail', accent: '#FB923C', batch: true, icon: Mail },
  { id: 'sms', label: 'SMS', accent: '#F472B6', batch: true, icon: MessageCircle },
  { id: 'tel', label: 'Telefone', accent: '#60A5FA', batch: true, icon: Phone },
  { id: 'geo', label: 'Local / GPS', accent: '#34D399', batch: false, icon: MapPin },
  { id: 'text', label: 'Texto Livre', accent: '#94A3B8', batch: true, icon: FileText },
];

const STYLE_PRESETS: {
  id: string;
  name: string;
  fg: string;
  bg: string;
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
}[] = [
  { id: 'classic', name: 'Clássico', fg: '#000000', bg: '#FFFFFF', moduleStyle: 'square', eyeStyle: 'square' },
  { id: 'whatsapp', name: 'Zap Verde', fg: '#075E54', bg: '#FFFFFF', moduleStyle: 'rounded', eyeStyle: 'rounded' },
  { id: 'pix', name: 'PIX Ciano', fg: '#1B6B63', bg: '#FFFFFF', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'cyber', name: 'Violeta', fg: '#A855F7', bg: '#0C0C0C', moduleStyle: 'dots', eyeStyle: 'circle' },
  { id: 'industrial', name: 'Industrial', fg: '#0C0C0C', bg: '#FACC15', moduleStyle: 'square', eyeStyle: 'square' },
  { id: 'minimal', name: 'Grafite', fg: '#1E293B', bg: '#F8FAFC', moduleStyle: 'rounded', eyeStyle: 'square' },
];

const WHATSAPP_SUGGESTIONS = [
  'Olá! Escaneie seu cartão de visita e gostaria de conversar.',
  'Olá! Vi seu QR Code e gostaria de solicitar um orçamento.',
  'Oi! Gostaria de saber mais informações sobre os seus serviços.',
  'Olá! Salvei seu contato no evento e quero agendar uma reunião.',
];

const HISTORY_STORAGE_KEY = 'qrpro_history_v1';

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

  // Campos de todos os 11 protocolos (com dados iniciais de demonstração prontos para uso imediato)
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
    ev_desc: 'Apresentação oficial e networking.',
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

  // Viewport Preview Mode (2D Vetor vs Mockup Acrílico de Balcão)
  const [previewTab, setPreviewTab] = useState<'2d' | 'acrylic'>('2d');
  const [showWifiPassword, setShowWifiPassword] = useState(false);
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
  const [historyItems, setHistoryItems] = useState<HistoryRecord[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // Toast Notification
  const [toasts, setToasts] = useState<{ id: number; msg: string; type: string }[]>([]);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string, type: 'info' | 'success' | 'warning' | 'error' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, msg, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3500);
  };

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

  const setField = (key: string, value: string) => {
    if (key === 'wifi_pw') {
      try {
        sessionStorage.setItem('qrpro-wifi_pw', value);
      } catch {
        // ignore
      }
    }
    setFields((prev) => ({ ...prev, [key]: value }));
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
      if (prev.length > 0 && prev[0].payload === record.payload && prev[0].source === record.source) {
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
          firstName: fields.vc_firstName,
          lastName: fields.vc_lastName,
          phone: fields.vc_phone,
          email: fields.vc_email,
          org: fields.vc_org,
          title: fields.vc_title,
          url: fields.vc_url,
        });
      }
      case 'event': {
        if (!fields.ev_title.trim()) return null;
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
        return `tel:+${first}`;
      }
      case 'geo': {
        const lat = (fields.geo_lat || '').trim();
        const lng = (fields.geo_lng || '').trim();
        if (!lat || !lng || isNaN(parseFloat(lat)) || isNaN(parseFloat(lng))) return null;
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

  // SVG da Prévia Principal
  const previewSvg = useMemo(() => {
    if (!previewPayload) return null;
    try {
      const rawSvg = generateQrSvgString(previewPayload, {
        width: 240,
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
      return sanitizeSvg(rawSvg);
    } catch {
      return null;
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

  const contrastRatio = useMemo(
    () => calculateContrastRatio(fgColor, bgColor, transparentBg),
    [fgColor, bgColor, transparentBg]
  );

  const isInvertedLightOnDark = useMemo(() => {
    if (transparentBg) return false;
    // Detecta se os módulos são mais claros que o fundo (QR invertido que falha em leitores antigos)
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

  // Coleta todos os itens para geração individual ou em lote
  const collectBatchItems = (): {
    items: { payload: string; label: string; filename: string }[];
    errors: { label: string; msg: string }[];
  } => {
    const items: { payload: string; label: string; filename: string }[] = [];
    const errors: { label: string; msg: string }[] = [];

    if (currentType === 'whatsapp') {
      const raw = (fields.wa_numbers || '').trim();
      if (!raw) {
        errors.push({ label: 'WhatsApp', msg: 'Informe ao menos um número com DDD.' });
        return { items, errors };
      }
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((line) => {
          const digits = line.replace(/\D/g, '');
          if (digits.length < 8) {
            errors.push({ label: line, msg: 'Número incompleto (mínimo 8 dígitos).' });
            return;
          }
          const payload = buildWhatsappUrl(digits, fields.wa_message);
          items.push({
            payload,
            label: formatPhone(digits),
            filename: `whatsapp_qr_${digits}`,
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
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((u) => {
          if (!isSafeUrlScheme(u) || (!u.includes('.') && !u.includes(':'))) {
            errors.push({ label: u, msg: 'Endereço inválido ou protocolo bloqueado.' });
            return;
          }
          const payload = /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(u) ? u : `https://${u}`;
          items.push({
            payload,
            label: u,
            filename: `url_qr_${u.replace(/\W+/g, '_').slice(0, 28)}`,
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
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((em) => {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) {
            errors.push({ label: em, msg: 'Formato de e-mail inválido.' });
            return;
          }
          items.push({
            payload: buildMailto(em, fields.email_subject, fields.email_body),
            label: em,
            filename: `email_qr_${em.replace(/\W+/g, '_')}`,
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
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((n) => {
          const c = n.replace(/\D/g, '');
          if (c.length < 8) {
            errors.push({ label: n, msg: 'Telefone incompleto.' });
            return;
          }
          items.push({
            payload: buildSms(c, fields.sms_msg),
            label: formatPhone(c),
            filename: `sms_qr_${c}`,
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
      raw
        .replace(/[,;]/g, '\n')
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((n) => {
          const c = n.replace(/\D/g, '');
          if (c.length < 8) {
            errors.push({ label: n, msg: 'Telefone incompleto.' });
            return;
          }
          items.push({
            payload: `tel:+${c}`,
            label: formatPhone(c),
            filename: `tel_qr_${c}`,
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
      raw
        .split('\n')
        .map((x) => x.trim())
        .filter(Boolean)
        .forEach((line, i) => {
          items.push({
            payload: line,
            label: line.slice(0, 42),
            filename: `texto_qr_${line.replace(/\W+/g, '_').slice(0, 24) || i + 1}`,
          });
        });
      return { items, errors };
    }

    // Protocolos unitários (PIX, Wi-Fi, vCard, Evento, Geo)
    if (!previewPayload) {
      errors.push({
        label: currentType.toUpperCase(),
        msg: 'Preencha todos os campos obrigatórios para gerar o QR Code.',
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
      filename: `${currentType}_qr_${Date.now()}`,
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

    const results: GeneratedBatchItem[] = [];
    const total = items.length;

    try {
      for (let i = 0; i < total; i++) {
        const item = items[i];
        try {
          const svgData = generateQrSvgString(item.payload, {
            width: 800,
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
          results.push({
            name: item.filename,
            label: item.label,
            payload: item.payload,
            svgData,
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

      showToast(`${results.length} QR Code(s) gerado(s) com sucesso!`, 'success');
    } finally {
      setIsGeneratingBatch(false);
      setBatchProgress(0);
    }
  };

  const svgToPngBlob = (svgString: string, size = 1200): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      let targetW = size;
      let targetH = size;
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
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas indisponível'));

      if (!transparentBg) {
        ctx.fillStyle = bgColor;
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
          else reject(new Error('Falha ao criar PNG'));
        }, 'image/png');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Erro ao desenhar SVG'));
      };
      img.src = url;
    });
  };

  const triggerDownload = (href: string, filename: string) => {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    if (href.startsWith('blob:')) {
      setTimeout(() => URL.revokeObjectURL(href), 1500);
    }
  };

  const handleCopyPreviewImage = async () => {
    if (!previewPayload) {
      showToast('Preencha os dados para copiar a imagem do QR Code.', 'warning');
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
      const blob = await svgToPngBlob(hiSvg, pngRes);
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
    if (!previewPayload) {
      showToast('Preencha os dados primeiro.', 'warning');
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
        const blob = await svgToPngBlob(hiSvg, pngRes);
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
      for (const item of generatedBatch) {
        if (exportFormat === 'svg') {
          zip.file(`${item.name}.svg`, item.svgData);
        } else {
          const blob = await svgToPngBlob(item.svgData, pngRes);
          zip.file(`${item.name}.png`, blob);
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

  const handleImportCsvFile = (file: File, targetProtocol: QRProtocolType) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawText = String(ev.target?.result || '');
      const parsed = parseBatchItemsFromText(rawText, targetProtocol);
      if (parsed.length === 0) {
        showToast(
          `Nenhum item compatível com ${targetProtocol.toUpperCase()} encontrado no arquivo.`,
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
    reader.readAsText(file);
  };

  const handleReopenPayload = (payload: string) => {
    const parsed = parseScannedPayloadToFields(payload);
    setCurrentType(parsed.type);
    setFields((prev) => ({ ...prev, ...parsed.fields }));
    setWorkspaceMode('generator');
    showToast(`Dados carregados no formulário de ${parsed.type.toUpperCase()}!`, 'info');
  };

  const pixValidation = useMemo(() => detectPixKey(fields.pix_key), [fields.pix_key]);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--fg)]">
      {/* TOP BAR CONTRACT (3 Zonas em Desktop; Barra Responsiva em Mobile) */}
      <header className="sticky top-0 z-40 bg-[var(--surface)] border-b-2 border-[var(--border-col)] px-4 sm:px-6 py-2.5 flex flex-wrap md:flex-nowrap items-center justify-between gap-2.5 sm:gap-4">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-8 h-8 sm:w-9 sm:h-9 bg-[var(--accent)] border-2 border-[var(--border-col)] flex items-center justify-center text-[#0C0C0C]">
            <QrCode className="w-4 h-4 sm:w-5 sm:h-5 stroke-[2.5]" />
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
            className="brutal-btn p-2 bg-[var(--surface)] text-[var(--fg)]"
          >
            <Sparkles className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setShowHelpModal(true)}
            title="Guia Rápido e Atalhos"
            aria-label="Abrir ajuda"
            className="brutal-btn p-2 bg-[var(--surface)] text-[var(--fg)]"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
            title="Alternar Tema Claro/Escuro"
            aria-label="Alternar tema claro ou escuro"
            className="brutal-btn p-2 bg-[var(--surface)] text-[var(--fg)]"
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
                onClick={() => setWorkspaceMode(tab.id as AppWorkspaceMode)}
                className={`brutal-btn px-1 sm:px-3 py-1.5 text-[10px] sm:text-xs font-bold uppercase flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap shrink-0 ${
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
              const dataStr =
                'data:text/json;charset=utf-8,' +
                encodeURIComponent(JSON.stringify(historyItems, null, 2));
              triggerDownload(dataStr, `qrpro_historico_${Date.now()}.json`);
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
          <div className="max-w-3xl mx-auto space-y-6">
            <div className="border-b-2 border-[var(--border-col)] pb-4">
              <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
                Importação de Planilhas em Lote (CSV / TXT)
              </h1>
              <p className="text-sm text-[var(--fg-muted)] mt-1">
                Carregue centenas de números de WhatsApp, URLs, e-mails ou textos de uma só vez e
                exporte o pacote ZIP completo.
              </p>
            </div>

            <div className="brutal-card p-6 space-y-4">
              <label className="block font-mono-tabular text-xs font-bold uppercase">
                01. Escolha o Protocolo de Destino do Lote
              </label>
              <div className="flex flex-wrap gap-2">
                {PROTOCOL_TABS.filter((t) => t.batch).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setBatchTargetType(t.id)}
                    className={`brutal-btn px-4 py-2 text-xs font-bold uppercase ${
                      batchTargetType === t.id
                        ? 'bg-[#FACC15] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              onClick={() => batchFileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) handleImportCsvFile(f, batchTargetType);
              }}
              role="button"
              tabIndex={0}
              className="brutal-card p-10 text-center cursor-pointer hover:bg-[var(--surface-2)] transition-colors border-dashed space-y-3"
            >
              <Upload className="w-10 h-10 mx-auto" />
              <div className="font-display text-lg uppercase">
                Selecione ou arraste seu arquivo .CSV ou .TXT
              </div>
              <p className="text-xs text-[var(--fg-muted)] max-w-md mx-auto">
                Um item por linha ou separado por ponto-e-vírgula. Duplicados são filtrados
                automaticamente.
              </p>
              <input
                ref={batchFileInputRef}
                type="file"
                accept=".csv,.txt"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleImportCsvFile(f, batchTargetType);
                  e.target.value = '';
                }}
              />
            </div>
          </div>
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
                    className={`brutal-btn py-2.5 px-2 flex flex-col items-center justify-center gap-1.5 text-[11px] font-mono-tabular font-bold uppercase ${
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
                {/* BLOCO 01: DADOS DO PROTOCOLO */}
                <section className="brutal-card p-5 sm:p-6 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b-2 border-[var(--border-col)] pb-3">
                    <div className="flex items-center gap-2.5">
                      <span className="px-2 py-0.5 bg-[var(--accent)] text-[#0C0C0C] font-mono-tabular text-xs font-extrabold border border-[var(--border-col)]">
                        01
                      </span>
                      <h2 className="font-display text-base uppercase">
                        Configuração · {PROTOCOL_TABS.find((x) => x.id === currentType)?.label}
                      </h2>
                    </div>
                    {PROTOCOL_TABS.find((x) => x.id === currentType)?.batch && (
                      <span className="font-mono-tabular text-xs text-[var(--fg-muted)]">
                        Suporta Múltiplos Itens (1 por linha)
                      </span>
                    )}
                  </div>

                  {/* Formulário Dinâmico por Tipo */}
                  {currentType === 'whatsapp' && (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="wa_numbers"
                          className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                        >
                          Número(s) de WhatsApp (DDD + Número)
                        </label>
                        <textarea
                          id="wa_numbers"
                          rows={3}
                          value={fields.wa_numbers}
                          onChange={(e) => setField('wa_numbers', e.target.value)}
                          placeholder="11999998888&#10;5521988887777"
                          className="brutal-input w-full p-3 text-sm font-mono-tabular"
                        />
                        <p className="text-xs text-[var(--fg-muted)] mt-1">
                          Dica: números brasileiros de 10 ou 11 dígitos recebem o prefixo +55
                          automaticamente.
                        </p>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label
                            htmlFor="wa_message"
                            className="block font-mono-tabular text-xs font-bold uppercase"
                          >
                            Mensagem Pronta (Opcional)
                          </label>
                          <button
                            type="button"
                            onClick={handleSuggestWhatsappWithAi}
                            disabled={isSuggestingAi}
                            className="brutal-btn px-2.5 py-1 bg-[var(--surface)] text-[11px] font-bold uppercase flex items-center gap-1"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {isSuggestingAi ? 'Gerando...' : 'Sugerir com IA'}
                          </button>
                        </div>
                        <input
                          id="wa_message"
                          type="text"
                          value={fields.wa_message}
                          onChange={(e) => setField('wa_message', e.target.value)}
                          placeholder="Olá! Vi seu QR Code e gostaria de atendimento."
                          className="brutal-input w-full px-3 py-2 text-sm"
                        />
                        <div className="flex flex-wrap gap-1.5 mt-2">
                          {whatsappSuggestions.map((sug, i) => (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setField('wa_message', sug)}
                              className="px-2.5 py-1 text-[11px] bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C] transition-colors font-medium text-left"
                            >
                              + &ldquo;{sug.slice(0, 38)}...&rdquo;
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}

                  {currentType === 'url' && (
                    <div className="space-y-3">
                      <label
                        htmlFor="url_list"
                        className="block font-mono-tabular text-xs font-bold uppercase"
                      >
                        Endereço(s) Web (Um por linha para lote)
                      </label>
                      <textarea
                        id="url_list"
                        rows={4}
                        value={fields.url_list}
                        onChange={(e) => setField('url_list', e.target.value)}
                        placeholder="https://seusite.com.br&#10;https://instagram.com/suaempresa"
                        className="brutal-input w-full p-3 text-sm font-mono-tabular"
                      />
                    </div>
                  )}

                  {currentType === 'pix' && (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label
                            htmlFor="pix_key"
                            className="font-mono-tabular text-xs font-bold uppercase"
                          >
                            Chave PIX (CPF, CNPJ, Celular, E-mail ou Aleatória)
                          </label>
                          {fields.pix_key.trim() && (
                            <span
                              className={`font-mono-tabular text-xs font-bold px-2 py-0.5 border border-[var(--border-col)] ${
                                pixValidation.valid
                                  ? 'bg-emerald-500 text-[#0C0C0C]'
                                  : 'bg-amber-400 text-[#0C0C0C]'
                              }`}
                            >
                              {pixValidation.type} {pixValidation.valid ? '✓' : 'Verificar'}
                            </span>
                          )}
                        </div>
                        <input
                          id="pix_key"
                          type="text"
                          value={fields.pix_key}
                          onChange={(e) => setField('pix_key', e.target.value)}
                          placeholder="CPF, CNPJ, e-mail, telefone ou EVP"
                          className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="pix_name"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Nome do Beneficiário (Máx 25)
                          </label>
                          <input
                            id="pix_name"
                            type="text"
                            maxLength={25}
                            value={fields.pix_name}
                            onChange={(e) => setField('pix_name', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pix_city"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Cidade (Sem acentos, Máx 15)
                          </label>
                          <input
                            id="pix_city"
                            type="text"
                            maxLength={15}
                            value={fields.pix_city}
                            onChange={(e) => setField('pix_city', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="pix_amount"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Valor R$ (Opcional)
                          </label>
                          <input
                            id="pix_amount"
                            type="text"
                            value={fields.pix_amount}
                            onChange={(e) => setField('pix_amount', e.target.value)}
                            placeholder="0,00"
                            className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="pix_txid"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Identificador TXID (Opcional)
                          </label>
                          <input
                            id="pix_txid"
                            type="text"
                            maxLength={25}
                            value={fields.pix_txid}
                            onChange={(e) => setField('pix_txid', e.target.value)}
                            placeholder="***"
                            className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {currentType === 'wifi' && (
                    <div className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="wifi_ssid"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Nome da Rede (SSID)
                          </label>
                          <input
                            id="wifi_ssid"
                            type="text"
                            value={fields.wifi_ssid}
                            onChange={(e) => setField('wifi_ssid', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Criptografia
                          </label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['WPA', 'WEP', 'nopass'] as const).map((enc) => (
                              <button
                                key={enc}
                                type="button"
                                onClick={() => setField('wifi_enc', enc)}
                                className={`brutal-btn py-2 text-xs font-bold uppercase ${
                                  fields.wifi_enc === enc
                                    ? 'bg-[var(--accent)] text-[#0C0C0C]'
                                    : 'bg-[var(--surface)]'
                                }`}
                              >
                                {enc === 'nopass' ? 'Aberta' : enc}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      {fields.wifi_enc !== 'nopass' && (
                        <div>
                          <label
                            htmlFor="wifi_pw"
                            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                          >
                            Senha do Wi-Fi
                          </label>
                          <div className="relative">
                            <input
                              id="wifi_pw"
                              type={showWifiPassword ? 'text' : 'password'}
                              value={fields.wifi_pw}
                              onChange={(e) => setField('wifi_pw', e.target.value)}
                              placeholder="Senha da rede"
                              className="brutal-input w-full pl-3 pr-10 py-2 text-sm font-mono-tabular"
                            />
                            <button
                              type="button"
                              onClick={() => setShowWifiPassword((v) => !v)}
                              aria-label="Mostrar ou ocultar senha"
                              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]"
                            >
                              {showWifiPassword ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {currentType === 'vcard' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Nome
                          </label>
                          <input
                            type="text"
                            value={fields.vc_firstName}
                            onChange={(e) => setField('vc_firstName', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Sobrenome
                          </label>
                          <input
                            type="text"
                            value={fields.vc_lastName}
                            onChange={(e) => setField('vc_lastName', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Celular / WhatsApp
                          </label>
                          <input
                            type="text"
                            value={fields.vc_phone}
                            onChange={(e) => setField('vc_phone', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            E-mail
                          </label>
                          <input
                            type="email"
                            value={fields.vc_email}
                            onChange={(e) => setField('vc_email', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Empresa
                          </label>
                          <input
                            type="text"
                            value={fields.vc_org}
                            onChange={(e) => setField('vc_org', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Cargo
                          </label>
                          <input
                            type="text"
                            value={fields.vc_title}
                            onChange={(e) => setField('vc_title', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Site
                          </label>
                          <input
                            type="text"
                            value={fields.vc_url}
                            onChange={(e) => setField('vc_url', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div className="pt-2">
                        <button
                          type="button"
                          onClick={() => setWorkspaceMode('cards')}
                          className="brutal-btn w-full py-2 px-3 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
                        >
                          <CreditCard className="w-4 h-4" />
                          Montar Cartão de Visita 90×50mm com este Contato
                        </button>
                      </div>
                    </div>
                  )}

                  {currentType === 'event' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Título do Evento
                        </label>
                        <input
                          type="text"
                          value={fields.ev_title}
                          onChange={(e) => setField('ev_title', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Início
                          </label>
                          <input
                            type="datetime-local"
                            value={fields.ev_start}
                            onChange={(e) => setField('ev_start', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Término
                          </label>
                          <input
                            type="datetime-local"
                            value={fields.ev_end}
                            onChange={(e) => setField('ev_end', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Localização ou Link
                        </label>
                        <input
                          type="text"
                          value={fields.ev_loc}
                          onChange={(e) => setField('ev_loc', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {currentType === 'email' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Destinatário(s) (Um por linha)
                        </label>
                        <textarea
                          rows={2}
                          value={fields.email_list}
                          onChange={(e) => setField('email_list', e.target.value)}
                          className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Assunto
                          </label>
                          <input
                            type="text"
                            value={fields.email_subject}
                            onChange={(e) => setField('email_subject', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                            Mensagem
                          </label>
                          <input
                            type="text"
                            value={fields.email_body}
                            onChange={(e) => setField('email_body', e.target.value)}
                            className="brutal-input w-full px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {currentType === 'sms' && (
                    <div className="space-y-3">
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Números para SMS (Um por linha)
                        </label>
                        <textarea
                          rows={2}
                          value={fields.sms_numbers}
                          onChange={(e) => setField('sms_numbers', e.target.value)}
                          className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Texto da Mensagem
                        </label>
                        <input
                          type="text"
                          value={fields.sms_msg}
                          onChange={(e) => setField('sms_msg', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {currentType === 'tel' && (
                    <div>
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                        Número(s) de Telefone para Discagem Direta
                      </label>
                      <textarea
                        rows={3}
                        value={fields.tel_numbers}
                        onChange={(e) => setField('tel_numbers', e.target.value)}
                        className="brutal-input w-full p-3 text-sm font-mono-tabular"
                      />
                    </div>
                  )}

                  {currentType === 'geo' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Latitude
                        </label>
                        <input
                          type="text"
                          value={fields.geo_lat}
                          onChange={(e) => setField('geo_lat', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Longitude
                        </label>
                        <input
                          type="text"
                          value={fields.geo_lng}
                          onChange={(e) => setField('geo_lng', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                        />
                      </div>
                      <div>
                        <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                          Rótulo do Local
                        </label>
                        <input
                          type="text"
                          value={fields.geo_label}
                          onChange={(e) => setField('geo_label', e.target.value)}
                          className="brutal-input w-full px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {currentType === 'text' && (
                    <div>
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                        Texto Livre ou Códigos de Série (Um por linha para lote)
                      </label>
                      <textarea
                        rows={4}
                        value={fields.text_content}
                        onChange={(e) => setField('text_content', e.target.value)}
                        className="brutal-input w-full p-3 text-sm font-mono-tabular"
                      />
                    </div>
                  )}
                </section>

                {/* BLOCO 02: PERSONALIZAÇÃO GRÁFICA & MOLDURAS */}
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
                    <label className="block font-mono-tabular text-xs font-bold uppercase mb-2">
                      Presets de Estilo (1 Clique)
                    </label>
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
                          className="brutal-btn px-2.5 py-2 bg-[var(--surface)] text-xs font-bold flex items-center gap-2"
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
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                        Geometria dos Módulos
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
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
                            onClick={() => setModuleStyle(m.id)}
                            className={`brutal-btn py-2 text-xs font-bold uppercase ${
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
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                        Marcadores de Canto (Olhos)
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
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
                            onClick={() => setEyeStyle(e.id)}
                            className={`brutal-btn py-2 text-xs font-bold uppercase ${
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
                          type="color"
                          value={fgColor}
                          onChange={(e) => setFgColor(e.target.value)}
                          aria-label="Cor dos módulos"
                          className="w-8 h-8 border border-[var(--border-col)] cursor-pointer bg-transparent"
                        />
                        <div className="text-xs font-mono-tabular">
                          <div className="font-bold uppercase">{fgColor.toUpperCase()}</div>
                          <div className="text-[var(--fg-muted)]">Cor dos Módulos</div>
                        </div>
                      </div>

                      <div
                        className={`brutal-input p-2.5 flex items-center gap-3 ${
                          transparentBg ? 'opacity-40 pointer-events-none' : ''
                        }`}
                      >
                        <input
                          type="color"
                          value={bgColor}
                          onChange={(e) => setBgColor(e.target.value)}
                          aria-label="Cor de fundo"
                          className="w-8 h-8 border border-[var(--border-col)] cursor-pointer bg-transparent"
                        />
                        <div className="text-xs font-mono-tabular">
                          <div className="font-bold uppercase">{bgColor.toUpperCase()}</div>
                          <div className="text-[var(--fg-muted)]">Cor de Fundo</div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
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
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : contrastRatio >= 3
                              ? 'text-amber-600'
                              : 'text-rose-600'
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
                      <div className="p-2.5 bg-amber-100 dark:bg-amber-950/60 border border-[var(--border-col)] text-xs font-mono-tabular">
                        Atenção: módulos claros sobre fundo escuro (QR invertido) podem não ser lidos
                        por alguns leitores bancários. Prefira módulos escuros sobre fundo claro.
                      </div>
                    )}
                  </div>

                  {/* Moldura & CTA */}
                  <div className="space-y-3 pt-2 border-t border-[var(--border-col)]/20">
                    <label className="block font-mono-tabular text-xs font-bold uppercase">
                      Moldura com Chamada (CTA)
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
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
                          onClick={() => setFrameStyle(f.id)}
                          className={`brutal-btn py-2 px-2 text-xs font-bold uppercase ${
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
                        <input
                          type="text"
                          maxLength={32}
                          value={frameText}
                          onChange={(e) => setFrameText(e.target.value)}
                          placeholder="ESCANEIE AQUI"
                          className="brutal-input w-full px-3 py-2 text-xs font-mono-tabular uppercase"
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
                              className="px-2.5 py-1 text-[11px] font-mono-tabular font-bold bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C]"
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
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                        Logotipo Central (Força ECC H 30%)
                      </label>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="brutal-btn px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          Carregar Logo
                        </button>
                        {logoDataUrl && (
                          <button
                            type="button"
                            onClick={() => {
                              setLogoDataUrl(null);
                              setLogoFileName('');
                            }}
                            className="brutal-btn p-2 bg-[var(--surface)] text-rose-600"
                            title="Remover logo"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                        <span className="text-xs font-mono-tabular text-[var(--fg-muted)] truncate">
                          {logoFileName || 'Sem logo'}
                        </span>
                      </div>
                      <input
                        ref={logoInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/svg+xml,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            setLogoDataUrl(String(ev.target?.result || ''));
                            setLogoFileName(file.name);
                          };
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }}
                      />
                    </div>

                    <div>
                      <label className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                        Correção de Erro (ISO 18004) & Resolução PNG
                      </label>
                      <div className="flex items-center gap-1.5">
                        {(['L', 'M', 'Q', 'H'] as const).map((level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setEcl(level)}
                            className={`brutal-btn px-2.5 py-1.5 text-xs font-mono-tabular font-bold ${
                              (logoDataUrl ? 'H' : ecl) === level
                                ? 'bg-[#FACC15] text-[#0C0C0C]'
                                : 'bg-[var(--surface)]'
                            }`}
                          >
                            {level}
                          </button>
                        ))}
                        <select
                          value={pngRes}
                          onChange={(e) => setPngRes(Number(e.target.value))}
                          aria-label="Resolução PNG"
                          className="brutal-input px-2 py-1.5 text-xs font-mono-tabular font-bold ml-auto"
                        >
                          <option value={800}>800 px</option>
                          <option value={1200}>1200 px (300 DPI)</option>
                          <option value={2400}>2400 px (Alta)</option>
                          <option value={3600}>3600 px (Gráfica)</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </section>
              </div>

              {/* COLUNA DIREITA (5 COLUNAS): VIEWPORT STICKY DE PRÉVIA & EXPORTAÇÃO */}
              <div className="lg:col-span-5 lg:sticky lg:top-20 space-y-5">
                <section className="brutal-card overflow-hidden">
                  <div className="bg-[var(--surface-2)] border-b-2 border-[var(--border-col)] px-4 py-2.5 flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold uppercase">
                      Prévia Vetorial Instantânea
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setPreviewTab('2d')}
                        className={`px-2.5 py-1 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
                          previewTab === '2d'
                            ? 'bg-[var(--accent)] text-[#0C0C0C]'
                            : 'bg-[var(--surface)]'
                        }`}
                      >
                        Vetor 2D
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewTab('acrylic')}
                        className={`px-2.5 py-1 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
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
                    {!previewSvg ? (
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
                      onClick={handleCopyPreviewImage}
                      className="brutal-btn w-full py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center justify-center gap-2"
                    >
                      <Copy className="w-4 h-4" />
                      Copiar Imagem PNG (Ctrl+V)
                    </button>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handleDownloadPreview('svg')}
                        className="brutal-btn py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar SVG Vetor
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadPreview('png')}
                        className="brutal-btn py-2 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Baixar PNG ({pngRes}px)
                      </button>
                    </div>

                    {currentType === 'pix' && previewPayload && (
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(previewPayload);
                          showToast('Código PIX Copia-e-Cola copiado!', 'success');
                        }}
                        className="brutal-btn w-full py-2 px-3 bg-[#32BCAD] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Copiar Chave PIX Copia e Cola
                      </button>
                    )}
                  </div>
                </section>

                {/* Botão de Geração de Lote + Pacote ZIP */}
                <div className="brutal-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono-tabular text-xs font-bold uppercase">
                      Processamento em Lote & ZIP
                    </span>
                    <div className="flex items-center gap-1.5">
                      {(['svg', 'png'] as const).map((fmt) => (
                        <button
                          key={fmt}
                          type="button"
                          onClick={() => setExportFormat(fmt)}
                          className={`px-2 py-0.5 text-[11px] font-mono-tabular font-bold uppercase border border-[var(--border-col)] ${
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
                      onClick={handleGenerateBatch}
                      className="brutal-btn py-2.5 px-4 bg-[#FACC15] text-[#0C0C0C] text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Sparkles className={`w-4 h-4 shrink-0 ${isGeneratingBatch ? 'animate-spin' : ''}`} />
                      {isGeneratingBatch ? `Gerando (${batchProgress}%)...` : 'Gerar Grade em Lote'}
                    </button>
                    <button
                      type="button"
                      disabled={generatedBatch.length === 0 || isExportingZip}
                      onClick={handleDownloadAllZip}
                      className="brutal-btn py-2.5 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <Archive className="w-4 h-4 shrink-0" />
                      Baixar ZIP ({generatedBatch.length})
                    </button>
                  </div>

                  <label className="flex items-center gap-2 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={incognito}
                      onChange={(e) => setIncognito(e.target.checked)}
                      className="w-3.5 h-3.5 accent-[#25D366]"
                    />
                    <span className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
                      Modo Incógnito (Não registrar no histórico local)
                    </span>
                  </label>
                </div>
              </div>
            </div>

            {/* ERROS DE VALIDAÇÃO EM LOTE */}
            {batchErrors.length > 0 && (
              <div className="space-y-2">
                {batchErrors.map((err, idx) => (
                  <div
                    key={idx}
                    className="brutal-card p-3 bg-rose-600 text-white text-xs font-mono-tabular flex items-center gap-2"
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
                    className="brutal-btn px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase"
                  >
                    Limpar Grade
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {generatedBatch.map((item, idx) => (
                    <div key={idx} className="brutal-card p-4 flex flex-col gap-3">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="font-mono-tabular text-xs font-bold truncate"
                          title={item.label}
                        >
                          {item.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(item.payload);
                            showToast('Conteúdo copiado!', 'success');
                          }}
                          title="Copiar payload"
                          className="brutal-btn p-1.5 bg-[var(--surface)]"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div
                        className="p-3 bg-white border border-[#0C0C0C] flex items-center justify-center [&>svg]:w-full [&>svg]:h-auto [&>svg]:max-w-[170px]"
                        dangerouslySetInnerHTML={{ __html: item.svgData }}
                      />

                      <div className="grid grid-cols-2 gap-2 mt-auto">
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([item.svgData], {
                              type: 'image/svg+xml;charset=utf-8',
                            });
                            triggerDownload(URL.createObjectURL(blob), `${item.name}.svg`);
                          }}
                          className="brutal-btn py-1.5 text-xs font-bold uppercase bg-[var(--surface)]"
                        >
                          .SVG
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const blob = await svgToPngBlob(item.svgData, pngRes);
                            triggerDownload(URL.createObjectURL(blob), `${item.name}.png`);
                          }}
                          className="brutal-btn py-1.5 text-xs font-bold uppercase bg-[var(--accent)] text-[#0C0C0C]"
                        >
                          .PNG
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* MODAL DE CHAVE GEMINI IA */}
      {showAiKeyModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="aiKeyModalTitle"
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
        >
          <div className="brutal-card max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-col)] pb-3">
              <h2 id="aiKeyModalTitle" className="font-display text-lg uppercase">
                Assistente IA · Gemini 2.5 Flash
              </h2>
              <button
                type="button"
                onClick={() => setShowAiKeyModal(false)}
                aria-label="Fechar configuração de IA"
                className="brutal-btn p-1.5 bg-[var(--surface)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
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
                className="brutal-input w-full px-3 py-2 text-xs font-mono-tabular"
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
                className="brutal-btn px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
              >
                Limpar
              </button>
              <button
                type="button"
                onClick={() => {
                  setGeminiApiKey(aiKeyInput);
                  setShowAiKeyModal(false);
                  showToast('Chave da API Gemini salva localmente!', 'success');
                }}
                className="brutal-btn px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
              >
                Salvar Chave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL DE AJUDA */}
      {showHelpModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="helpModalTitle"
          className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4"
        >
          <div className="brutal-card max-w-lg w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-col)] pb-3">
              <h2 id="helpModalTitle" className="font-display text-lg uppercase">
                Guia Rápido · QR PRO Studio
              </h2>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                aria-label="Fechar ajuda"
                className="brutal-btn p-1.5 bg-[var(--surface)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs leading-relaxed">
              <p>
                <strong>1. Gerador Universal (11 Protocolos):</strong> Crie QR Codes em vetor puro
                (SVG) ou PNG até 3600px (300 DPI) para WhatsApp, PIX (com cálculo CRC16 oficial do
                Banco Central), Wi-Fi, vCard 4.0, Eventos e mais.
              </p>
              <p>
                <strong>2. Estúdio de Cartões de Visita (90×50mm):</strong> Monte cartões individuais
                ou importe uma planilha CSV da sua equipe inteira, com sangria e marcas de corte para
                gráfica.
              </p>
              <p>
                <strong>3. Privacidade Total:</strong> Todo o processamento gráfico, codificação
                Reed-Solomon ISO 18004 e leitura óptica ocorrem 100% localmente no seu dispositivo.
              </p>
            </div>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="brutal-btn px-5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
              >
                Entendi
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOASTS */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{ backgroundColor: '#0C0C0C', color: '#F4F4EF' }}
            className="pointer-events-auto border-2 border-[#0C0C0C] px-4 py-3 font-mono-tabular text-xs font-bold flex items-center gap-2.5 shadow-[4px_4px_0px_var(--accent)]"
          >
            <Check className="w-4 h-4 text-[#25D366] shrink-0" />
            <span>{t.msg}</span>
          </div>
        ))}
      </div>

      {/* RODAPÉ LIMPO */}
      <footer className="border-t-2 border-[var(--border-col)] bg-[var(--surface)] py-5 px-6 text-center font-mono-tabular text-xs text-[var(--fg-muted)]">
        QR PRO Studio · Motor Vetorial ISO 18004 & Estúdio de Cartões de Visita · Processamento 100%
        Client-Side
      </footer>
    </div>
  );
}
