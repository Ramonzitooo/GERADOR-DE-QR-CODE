import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Camera,
  Upload,
  RefreshCw,
  Copy,
  ExternalLink,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  ShieldAlert,
  Info,
  FlipHorizontal,
  Pause,
  Play,
  Contrast,
  Sparkles,
  Share2,
  Wifi,
  Calendar,
  UserPlus,
  Eye,
  EyeOff,
  Lock,
} from 'lucide-react';
import jsQR from 'jsqr';
import {
  detectPayloadType,
  isSafeUrlScheme,
  parseScannedPayloadToFields,
  parsePixAmount,
  analyzePayloadSecurity,
  QRProtocolType,
  PayloadSecurityReport,
  PixInspectionSummary,
  PayloadSecuritySignal,
} from '../utils/qrProtocols';
import {
  explainPayloadWithAi,
  hasGeminiApiKey,
  redactSensitivePayload,
} from '../utils/aiHelper';
import { triggerDownload, copyTextSafe } from '../lib/exportUtils';

export interface ScannerViewProps {
  onScanSuccess: (payload: string, type: QRProtocolType) => void;
  onReopenInGenerator: (payload: string) => void;
  onConfigureAiKey?: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

type BarcodeDetectorInstance = {
  detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]>;
};

type BarcodeDetectorConstructor = {
  new (opts: { formats: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
};

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB
const ALLOWED_IMAGE_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);
const ALLOWED_IMAGE_EXT_RE = /\.(png|jpe?g|webp|svg)$/i;

const PROTOCOL_DISPLAY_LABELS: Record<QRProtocolType, string> = {
  whatsapp: 'Conversa de WhatsApp',
  url: 'Endereço Web (URL)',
  pix: 'PIX · Banco Central',
  wifi: 'Rede Wi-Fi',
  vcard: 'Cartão de Contato (vCard)',
  event: 'Evento na Agenda (iCal)',
  email: 'Mensagem de E-mail',
  sms: 'Mensagem SMS',
  tel: 'Ligação Telefônica',
  geo: 'Localização Geográfica (GPS)',
  text: 'Texto Livre / Código',
  social: 'Perfil em Rede Social',
  review: 'Avaliação no Google',
  utm: 'Link de Campanha (UTM)',
};

function isRestrictedOrInsecureContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.isSecureContext !== 'undefined' && !window.isSecureContext) {
    return true;
  }
  const proto = window.location?.protocol || '';
  return proto === 'file:' || proto.startsWith('content');
}

function getSafeOpenHref(payload: string, type: QRProtocolType): string | null {
  if (
    type !== 'url' &&
    type !== 'whatsapp' &&
    type !== 'social' &&
    type !== 'review' &&
    type !== 'utm'
  ) {
    return null;
  }
  const trimmed = (payload || '').trim();
  if (!trimmed || !isSafeUrlScheme(trimmed)) return null;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function formatPixCurrencyBrl(rawAmount: string): string {
  const numeric = parsePixAmount(rawAmount);
  if (numeric > 0) {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(numeric);
  }
  return 'Valor livre definido no banco';
}

function toSafeFilenameSlug(raw: string, fallback: string): string {
  const normalized = (raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toLowerCase()
    .slice(0, 42);
  return normalized || fallback;
}

function formatWifiSecurityLabel(enc: string): string {
  if (enc === 'nopass') return 'Rede Aberta (Sem Senha)';
  if (enc === 'WEP') return 'WEP (Padrão Antigo — Pouco Seguro)';
  return 'WPA / WPA2 / WPA3 (Protegida)';
}

export const ScannerView: React.FC<ScannerViewProps> = ({
  onScanSuccess,
  onReopenInGenerator,
  onConfigureAiKey,
  showToast,
}) => {
  const [activeTab, setActiveTab] = useState<'camera' | 'file'>('camera');
  const [isScanning, setIsScanning] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [highContrastFilter, setHighContrastFilter] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [cameraError, setCameraError] = useState<{ title: string; message: string } | null>(null);
  const [scannedResult, setScannedResult] = useState<{
    payload: string;
    type: QRProtocolType;
    security: PayloadSecurityReport;
  } | null>(null);
  const [showWifiPassword, setShowWifiPassword] = useState(false);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
  const [aiHadRedactedSecrets, setAiHadRedactedSecrets] = useState(false);
  const [isExplainingAi, setIsExplainingAi] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const runIdRef = useRef<number>(0);
  const highContrastRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeSnapInputRef = useRef<HTMLInputElement | null>(null);
  const detectorRef = useRef<BarcodeDetectorInstance | null>(null);
  const detectorCheckedRef = useRef<boolean>(false);

  useEffect(() => {
    highContrastRef.current = highContrastFilter;
  }, [highContrastFilter]);

  const stopStreamTracks = (stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore
      }
    });
  };

  const stopCamera = () => {
    runIdRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      stopStreamTracks(streamRef.current);
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // ignore
      }
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
  };

  const getOrInitBarcodeDetector = async (): Promise<BarcodeDetectorInstance | null> => {
    if (detectorCheckedRef.current) {
      return detectorRef.current;
    }
    detectorCheckedRef.current = true;
    try {
      const WinBarcodeDetector = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
      ).BarcodeDetector;
      if (!WinBarcodeDetector || typeof WinBarcodeDetector.getSupportedFormats !== 'function') {
        detectorRef.current = null;
        return null;
      }
      const formats = await WinBarcodeDetector.getSupportedFormats();
      if (Array.isArray(formats) && formats.includes('qr_code')) {
        detectorRef.current = new WinBarcodeDetector({ formats: ['qr_code'] });
        return detectorRef.current;
      }
    } catch {
      // Fallback automático para jsQR
    }
    detectorRef.current = null;
    return null;
  };

  const handleDecoded = (text: string) => {
    if (!text) return;
    stopCamera();
    const detected = detectPayloadType(text);
    const security = analyzePayloadSecurity(text);
    setAiExplanation(null);
    setAiHadRedactedSecrets(false);
    setShowWifiPassword(false);
    setScannedResult({ payload: text, type: detected, security });
    onScanSuccess(text, detected);
  };

  const handleExplainWithAi = async () => {
    if (!scannedResult) return;
    if (!hasGeminiApiKey()) {
      if (onConfigureAiKey) {
        onConfigureAiKey();
      } else {
        showToast(
          'Configure sua chave gratuita do Google Gemini no topo da página para usar a explicação por IA.',
          'info'
        );
      }
      return;
    }

    const redactionCheck = redactSensitivePayload(scannedResult.payload);
    setAiHadRedactedSecrets(redactionCheck.hadSecrets);
    setIsExplainingAi(true);
    try {
      const explanation = await explainPayloadWithAi(scannedResult.payload);
      setAiExplanation(explanation);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Não foi possível consultar o assistente de IA agora.',
        'error'
      );
    } finally {
      setIsExplainingAi(false);
    }
  };

  const scheduleNextFrame = (runId: number) => {
    if (runId !== runIdRef.current || !streamRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      void scanFrameLoop(runId);
    });
  };

  const scanFrameLoop = async (runId: number) => {
    if (runId !== runIdRef.current || !streamRef.current) return;

    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      scheduleNextFrame(runId);
      return;
    }

    const useHighContrast = highContrastRef.current;

    if (!useHighContrast) {
      try {
        const detector = await getOrInitBarcodeDetector();
        if (runId !== runIdRef.current || !streamRef.current) return;
        if (detector) {
          const barcodes = await detector.detect(video);
          if (runId !== runIdRef.current || !streamRef.current) return;
          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
            handleDecoded(barcodes[0].rawValue);
            return;
          }
        }
      } catch {
        if (runId !== runIdRef.current || !streamRef.current) return;
        // Continua no fallback jsQR no mesmo quadro
      }
    }

    if (runId !== runIdRef.current || !streamRef.current) return;

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.filter = useHighContrast ? 'contrast(200%) grayscale(100%)' : 'none';
      ctx.drawImage(video, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (runId !== runIdRef.current || !streamRef.current) return;
      if (code && code.data) {
        handleDecoded(code.data);
        return;
      }
    }

    scheduleNextFrame(runId);
  };

  const startCamera = async () => {
    stopCamera();
    const currentRunId = runIdRef.current;
    setCameraError(null);

    if (isRestrictedOrInsecureContext()) {
      setCameraError({
        title: 'Vídeo ao vivo bloqueado neste modo de abertura',
        message:
          'Quando o aplicativo é aberto como arquivo local (file:// ou Google Drive no Android) ou sem HTTPS, o navegador desativa o vídeo contínuo por segurança. Toque em "Fotografar com Câmera Nativa" ao lado para ler o QR Code na hora.',
      });
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError({
        title: 'Vídeo contínuo indisponível neste navegador',
        message:
          'Seu navegador não liberou a câmera ao vivo neste ambiente. Use o botão "Fotografar com Câmera Nativa" para tirar uma foto direta ou envie uma imagem na aba "Ler de Imagem".',
      });
      return;
    }

    let stream: MediaStream | null = null;
    try {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (firstErr) {
        const errName = firstErr instanceof Error ? firstErr.name : '';
        if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
          if (currentRunId !== runIdRef.current) return;
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        } else {
          throw firstErr;
        }
      }

      if (currentRunId !== runIdRef.current || !videoRef.current) {
        stopStreamTracks(stream);
        return;
      }

      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();

      if (currentRunId !== runIdRef.current || !videoRef.current) {
        stopStreamTracks(stream);
        if (streamRef.current === stream) {
          streamRef.current = null;
        }
        return;
      }

      setIsScanning(true);
      scheduleNextFrame(currentRunId);
    } catch (err) {
      stopStreamTracks(stream);
      if (currentRunId !== runIdRef.current) return;

      const errName = err instanceof Error ? err.name : '';
      if (
        errName === 'NotAllowedError' ||
        errName === 'PermissionDeniedError' ||
        errName === 'SecurityError'
      ) {
        setCameraError({
          title: 'Permissão da câmera não autorizada',
          message:
            'O navegador bloqueou o acesso à câmera. Libere a permissão no ícone de cadeado na barra de endereços e clique em "Iniciar Leitor", ou use "Fotografar com Câmera Nativa" sem precisar alterar configurações.',
        });
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError({
          title: 'Nenhuma câmera detectada neste dispositivo',
          message:
            'Não encontramos uma webcam ou câmera conectada. Você pode enviar uma captura de tela ou arquivo PNG, JPG, WEBP ou SVG na aba "Ler de Imagem".',
        });
      } else if (
        errName === 'NotReadableError' ||
        errName === 'TrackStartError' ||
        errName === 'AbortError'
      ) {
        setCameraError({
          title: 'A câmera está sendo usada por outro aplicativo',
          message:
            'Feche outros programas ou abas que estejam usando a câmera (como chamadas de vídeo) e clique em "Iniciar Leitor", ou toque em "Fotografar com Câmera Nativa".',
        });
      } else if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
        setCameraError({
          title: 'Lente selecionada incompatível',
          message:
            'A câmera atual não aceitou o formato de vídeo solicitado. Clique em "Trocar Lente" abaixo ou use "Fotografar com Câmera Nativa".',
        });
      } else {
        setCameraError({
          title: 'Não foi possível iniciar o vídeo ao vivo',
          message:
            'Houve uma falha ao abrir a câmera no navegador. Toque em "Fotografar com Câmera Nativa" ou carregue uma foto do QR Code na aba "Ler de Imagem".',
        });
      }
    }
  };

  useEffect(() => {
    if (activeTab === 'camera' && !scannedResult) {
      void startCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [activeTab, facingMode]);

  const decodeImageFile = (file: File) => {
    if (!file) return;

    if (file.size > MAX_IMAGE_BYTES) {
      showToast(
        'Esta imagem passa do limite de 2 MB. Recorte apenas a área do QR Code ou escolha um arquivo menor.',
        'error'
      );
      return;
    }

    const mimeType = (file.type || '').toLowerCase();
    const hasValidMime = ALLOWED_IMAGE_TYPES.has(mimeType);
    const hasValidExt = ALLOWED_IMAGE_EXT_RE.test(file.name || '');
    if (!hasValidMime && !hasValidExt) {
      showToast(
        'Formato não suportado. Selecione uma imagem PNG, JPG, WEBP ou SVG.',
        'error'
      );
      return;
    }

    let url: string | null = null;
    const revokeUrl = () => {
      if (url) {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // ignore
        }
        url = null;
      }
    };

    try {
      url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 1400;
          let w = img.naturalWidth || img.width || 800;
          let h = img.naturalHeight || img.height || 800;
          if (w > maxDim || h > maxDim) {
            const ratio = Math.min(maxDim / w, maxDim / h);
            w = Math.max(1, Math.round(w * ratio));
            h = Math.max(1, Math.round(h * ratio));
          }
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          if (!ctx) {
            showToast('Não foi possível preparar o leitor gráfico no navegador.', 'error');
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          if (code && code.data) {
            handleDecoded(code.data);
          } else {
            showToast(
              'Nenhum QR Code foi encontrado na imagem. Tente aproximar o enquadramento, evitar reflexos e garantir boa nitidez.',
              'warning'
            );
          }
        } catch {
          showToast('Não foi possível analisar os pixels desta imagem. Tente outra foto.', 'error');
        } finally {
          revokeUrl();
        }
      };

      img.onerror = () => {
        try {
          showToast('Arquivo de imagem corrompido ou ilegível pelo navegador.', 'error');
        } finally {
          revokeUrl();
        }
      };

      img.src = url;
    } catch {
      revokeUrl();
      showToast('Falha ao abrir o arquivo selecionado.', 'error');
    }
  };

  const parsedFields = useMemo(() => {
    if (!scannedResult) return null;
    return parseScannedPayloadToFields(scannedResult.payload);
  }, [scannedResult]);

  const handleCopyText = async (text: string, successMessage: string) => {
    const ok = await copyTextSafe(text);
    if (ok) {
      showToast(successMessage, 'success');
    } else {
      showToast(
        'Não foi possível copiar automaticamente neste navegador. Selecione o texto no quadro e copie manualmente.',
        'warning'
      );
    }
  };

  const handleDownloadVcf = () => {
    if (!scannedResult) return;
    const fullName = [
      parsedFields?.fields.vc_firstName || '',
      parsedFields?.fields.vc_lastName || '',
    ]
      .join(' ')
      .trim();
    const slug = toSafeFilenameSlug(fullName || parsedFields?.fields.vc_org || 'contato', 'contato');
    const blob = new Blob([scannedResult.payload], { type: 'text/vcard;charset=utf-8' });
    triggerDownload(URL.createObjectURL(blob), `contato_${slug}.vcf`);
    showToast('Contato (.VCF) baixado! Abra o arquivo para salvar na sua agenda.', 'success');
  };

  const handleDownloadIcs = () => {
    if (!scannedResult) return;
    const title = parsedFields?.fields.ev_title || 'evento';
    const slug = toSafeFilenameSlug(title, 'evento');
    const blob = new Blob([scannedResult.payload], { type: 'text/calendar;charset=utf-8' });
    triggerDownload(URL.createObjectURL(blob), `evento_${slug}.ics`);
    showToast('Evento (.ICS) baixado! Abra o arquivo para adicionar ao seu calendário.', 'success');
  };

  const handleNativeShare = async () => {
    if (!scannedResult || typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return;
    }
    const safeUrl =
      scannedResult.security.riskLevel !== 'danger'
        ? getSafeOpenHref(scannedResult.payload, scannedResult.type)
        : null;

    try {
      await navigator.share(
        safeUrl
          ? {
              title: 'QR PRO · Link Verificado',
              text: `Conteúdo lido (${PROTOCOL_DISPLAY_LABELS[scannedResult.type]}):`,
              url: safeUrl,
            }
          : {
              title: `QR PRO · ${PROTOCOL_DISPLAY_LABELS[scannedResult.type]}`,
              text: scannedResult.payload,
            }
      );
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      showToast('Não foi possível abrir o menu de compartilhamento do aparelho.', 'warning');
    }
  };

  const renderSecuritySignalItem = (signal: PayloadSecuritySignal, index: number) => {
    const isDanger = signal.level === 'danger';
    const isWarning = signal.level === 'warning';

    const badgeStyle = isDanger
      ? 'bg-[#E53535] text-white'
      : isWarning
      ? 'bg-[#FACC15] text-[#0C0C0C]'
      : 'bg-[var(--surface)] text-[var(--fg)]';

    const badgeText = isDanger ? 'RISCO' : isWarning ? 'ATENÇÃO' : 'INFO';

    return (
      <li
        key={`${signal.code}_${index}`}
        className="p-3 bg-[var(--surface)] border border-[var(--border-col)] flex items-start gap-2.5"
      >
        {isDanger ? (
          <ShieldAlert className="w-4 h-4 text-[var(--error)] shrink-0 mt-0.5" aria-hidden="true" />
        ) : isWarning ? (
          <AlertTriangle className="w-4 h-4 text-[var(--warn)] shrink-0 mt-0.5" aria-hidden="true" />
        ) : (
          <Info className="w-4 h-4 text-[var(--fg)] shrink-0 mt-0.5" aria-hidden="true" />
        )}
        <div className="space-y-1 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-mono-tabular text-[10px] font-bold uppercase px-1.5 py-0.5 border border-[#0C0C0C] ${badgeStyle}`}
            >
              {badgeText}
            </span>
            <strong className="text-xs font-bold text-[var(--fg)]">{signal.title}</strong>
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">{signal.detail}</p>
        </div>
      </li>
    );
  };

  const renderSecurityPanel = (report: PayloadSecurityReport) => {
    const isDanger = report.riskLevel === 'danger';
    const isCaution = report.riskLevel === 'caution';

    const sealConfig = isDanger
      ? {
          label: 'Alerta de Risco / Possível Golpe',
          badgeClass: 'bg-[#E53535] text-white border-[#0C0C0C]',
          borderClass: 'border-l-[#E53535]',
          Icon: ShieldAlert,
        }
      : isCaution
      ? {
          label: 'Atenção Recomendada',
          badgeClass: 'bg-[#FACC15] text-[#0C0C0C] border-[#0C0C0C]',
          borderClass: 'border-l-[#FACC15]',
          Icon: AlertTriangle,
        }
      : {
          label: 'Verificado Localmente · Seguro',
          badgeClass: 'bg-[#25D366] text-[#0C0C0C] border-[#0C0C0C]',
          borderClass: 'border-l-[#25D366]',
          Icon: ShieldCheck,
        };

    const SealIcon = sealConfig.Icon;

    return (
      <div
        role="region"
        aria-label="Diagnóstico de segurança anti-phishing"
        className={`p-4 bg-[var(--surface-2)] border-2 border-[var(--border-col)] border-l-4 ${sealConfig.borderClass} space-y-3`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border-2 font-mono-tabular text-xs font-bold uppercase ${sealConfig.badgeClass}`}
          >
            <SealIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            {sealConfig.label}
          </span>

          {report.hostname && (
            <span className="font-mono-tabular text-xs px-2.5 py-1 bg-[var(--surface)] text-[var(--fg)] border border-[var(--border-col)] break-all">
              Domínio de destino: <strong>{report.hostname}</strong>
            </span>
          )}
        </div>

        <p className="text-xs text-[var(--fg)] leading-relaxed font-medium">{report.summary}</p>

        {report.signals.length > 0 && (
          <ul className="space-y-2" aria-label="Sinais verificados no código">
            {report.signals.map((sig, idx) => renderSecuritySignalItem(sig, idx))}
          </ul>
        )}
      </div>
    );
  };

  const renderPixInspectionCard = (pix: PixInspectionSummary) => {
    const guiValid = pix.gui.toLowerCase() === 'br.gov.bcb.pix';
    const isPixIntact = pix.crcValid && guiValid;

    return (
      <div
        role="region"
        aria-label="Conferência de dados do PIX antes de pagar"
        className="p-4 bg-[var(--surface-2)] border-2 border-[var(--border-col)] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-col)] pb-2.5">
          <div>
            <h3 className="font-display text-sm uppercase tracking-tight">
              Conferência PIX antes de Pagar
            </h3>
            <p className="text-xs text-[var(--fg-muted)]">
              Confirme os dados do recebedor abaixo antes de autenticar no aplicativo do seu banco.
            </p>
          </div>

          <span
            className={`font-mono-tabular text-xs font-bold uppercase px-2.5 py-1 border-2 border-[#0C0C0C] ${
              isPixIntact ? 'bg-[#25D366] text-[#0C0C0C]' : 'bg-[#E53535] text-white'
            }`}
          >
            CRC16-CCITT: {pix.crcValid ? `Íntegro ✓ (${pix.crcProvided})` : 'Adulterado / Inválido ✗'}
          </span>
        </div>

        {!isPixIntact && (
          <div
            role="alert"
            className="p-3 bg-[#E53535] text-white border-2 border-[#0C0C0C] text-xs font-bold leading-relaxed"
          >
            {!pix.crcValid ? (
              <>
                Atenção: a assinatura matemática CRC16-CCITT deste código PIX não confere (recebido:{' '}
                <span className="font-mono-tabular">{pix.crcProvided || 'vazio'}</span> · esperado:{' '}
                <span className="font-mono-tabular">{pix.crcExpected}</span>). O código foi cortado
                ou alterado indevidamente. Não realize o pagamento.
              </>
            ) : (
              <>
                Atenção: o identificador oficial do Banco Central (BR.GOV.BCB.PIX) está ausente ou
                adulterado (<span className="font-mono-tabular">{pix.gui || 'vazio'}</span>). Não
                realize o pagamento.
              </>
            )}
          </div>
        )}

        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
            <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
              Recebedor (Nome no Código)
            </dt>
            <dd className="font-bold text-sm text-[var(--fg)] mt-0.5 break-words">
              {pix.merchantName || 'Não informado'}
            </dd>
          </div>

          <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
            <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
              Valor Configurado
            </dt>
            <dd className="font-mono-tabular font-bold text-sm text-[var(--fg)] mt-0.5">
              {formatPixCurrencyBrl(pix.amount)}
            </dd>
          </div>

          <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
            <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
              Cidade do Recebedor
            </dt>
            <dd className="font-bold text-[var(--fg)] mt-0.5 break-words">
              {pix.merchantCity || 'Não informada'}
            </dd>
          </div>

          <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
            <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
              Identificador (TxID)
            </dt>
            <dd className="font-mono-tabular font-bold text-[var(--fg)] mt-0.5 break-all">
              {pix.txid && pix.txid !== '***' ? pix.txid : '*** (Sem identificador fixo)'}
            </dd>
          </div>

          <div className="sm:col-span-2 p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
            <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
              {pix.isDynamic
                ? 'Cobrança PIX Dinâmica (URL de Liquidação)'
                : 'Chave PIX do Destinatário'}
            </dt>
            <dd className="font-mono-tabular font-bold text-[var(--fg)] mt-0.5 break-all">
              {pix.key || 'Não informada no código'}
            </dd>
          </div>
        </dl>
      </div>
    );
  };

  const safeOpenHref = scannedResult
    ? getSafeOpenHref(scannedResult.payload, scannedResult.type)
    : null;
  const restrictedEnv = isRestrictedOrInsecureContext();
  const canNativeShare =
    typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const wifiSsid = parsedFields?.type === 'wifi' ? parsedFields.fields.wifi_ssid || '' : '';
  const wifiPassword = parsedFields?.type === 'wifi' ? parsedFields.fields.wifi_pw || '' : '';
  const wifiEncryption =
    parsedFields?.type === 'wifi' ? parsedFields.fields.wifi_enc || 'WPA' : 'WPA';
  const wifiHidden =
    parsedFields?.type === 'wifi' && parsedFields.fields.wifi_hidden === 'true';

  const pixCrcInvalid = Boolean(
    scannedResult?.security.pixInspection &&
      (!scannedResult.security.pixInspection.crcValid ||
        scannedResult.security.pixInspection.gui.toLowerCase() !== 'br.gov.bcb.pix')
  );

  const hasRedactedPreviewSecrets = useMemo(() => {
    if (!scannedResult) return false;
    return redactSensitivePayload(scannedResult.payload).hadSecrets;
  }, [scannedResult]);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Scanner Óptico & Escudo Anti-Phishing
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Leia QR Codes pela câmera ou por imagem com verificação instantânea de links suspeitos,
            integridade de PIX (CRC16) e privacidade 100% local.
          </p>
        </div>

        <div
          className="flex items-center gap-2 shrink-0"
          role="group"
          aria-label="Modo de leitura do scanner"
        >
          <button
            type="button"
            aria-pressed={activeTab === 'camera'}
            onClick={() => setActiveTab('camera')}
            className={`brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 text-xs font-bold uppercase flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'camera'
                ? 'bg-[var(--accent)] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
            Câmera ao Vivo
          </button>
          <button
            type="button"
            aria-pressed={activeTab === 'file'}
            onClick={() => setActiveTab('file')}
            className={`brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 text-xs font-bold uppercase flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'file'
                ? 'bg-[var(--accent)] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            Ler de Imagem
          </button>
        </div>
      </div>

      {/* Input e Fallback de Câmera Nativa sempre presente no DOM e acessível em qualquer aba/contexto */}
      <input
        ref={nativeSnapInputRef}
        id="scannerSnapPhotoInput"
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,image/*"
        capture="environment"
        aria-label="Capturar foto do QR Code com a câmera nativa do dispositivo"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) decodeImageFile(f);
          e.target.value = '';
        }}
      />

      {/* Card de diagnóstico e captura nativa instantânea (sempre visível/acessível) */}
      <div
        id="scannerNoticeCard"
        role="status"
        aria-live="polite"
        className={`brutal-card p-4 text-[var(--fg)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 ${
          cameraError || restrictedEnv
            ? 'bg-[var(--surface-2)] border-l-4 border-l-[#FACC15]'
            : 'bg-[var(--surface-2)]'
        }`}
      >
        <div className="flex items-start gap-3">
          {cameraError || restrictedEnv ? (
            <AlertTriangle
              className="w-5 h-5 text-[var(--warn)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
          ) : (
            <Camera className="w-5 h-5 text-[var(--fg)] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="text-xs leading-relaxed text-[var(--fg)]">
            <strong className="block font-bold uppercase mb-0.5">
              {cameraError
                ? cameraError.title
                : restrictedEnv
                ? 'Abertura Local ou Offline Detectada — Use a Câmera Nativa'
                : 'Alternativa Rápida: Câmera Nativa do Aparelho (Funciona Offline)'}
            </strong>
            <span className="text-[var(--fg-muted)]">
              {cameraError
                ? cameraError.message
                : restrictedEnv
                ? 'Em arquivos abertos direto da memória ou do Google Drive sem HTTPS, use o botão ao lado para tirar uma foto nítida e decodificar sem precisar de permissão de vídeo.'
                : 'Se o QR Code for muito pequeno, denso ou o vídeo ao vivo não abrir no seu celular, capture uma foto em foco total usando o aplicativo de câmera do sistema.'}
            </span>
          </div>
        </div>

        <button
          id="scannerSnapPhotoBtn"
          type="button"
          onClick={() => nativeSnapInputRef.current?.click()}
          aria-label="Fotografar QR Code com a câmera nativa do aparelho"
          className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2 whitespace-nowrap shrink-0"
        >
          <Camera className="w-4 h-4 shrink-0" aria-hidden="true" />
          Fotografar com Câmera Nativa
        </button>
      </div>

      {activeTab === 'camera' ? (
        <div className="brutal-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-mono-tabular font-bold uppercase flex items-center gap-2">
              <span
                aria-hidden="true"
                className={`inline-block w-2.5 h-2.5 border border-[#0C0C0C] ${
                  isScanning ? 'bg-[#25D366]' : 'bg-zinc-400'
                }`}
              />
              {isScanning
                ? 'Leitor ativo · Posicione o QR Code no quadrado central'
                : 'Câmera em pausa · Clique em "Iniciar Leitor" para retomar'}
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
              Lente: {facingMode === 'environment' ? 'Traseira (Principal)' : 'Frontal'}
            </span>
          </div>

          <div className="relative w-full max-w-lg mx-auto aspect-video bg-[#0C0C0C] border-2 border-[var(--border-col)] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              aria-label="Pré-visualização da câmera ao vivo para leitura de QR Code"
              style={{
                filter: highContrastFilter ? 'contrast(200%) grayscale(100%)' : 'none',
              }}
              className="w-full h-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {!isScanning && !scannedResult && (
              <div className="absolute inset-0 bg-black/75 flex flex-col items-center justify-center p-6 text-center gap-2">
                <Camera className="w-8 h-8 text-[#F4F4EF] opacity-80" aria-hidden="true" />
                <p className="font-mono-tabular text-xs font-bold uppercase text-[#F4F4EF]">
                  {cameraError
                    ? 'Aguardando permissão ou captura por foto nativa'
                    : 'Transmissão de vídeo pausada'}
                </p>
              </div>
            )}

            {/* Mira Óptica */}
            <div
              className="absolute inset-0 pointer-events-none flex items-center justify-center"
              aria-hidden="true"
            >
              <div className="w-48 h-48 border-2 border-dashed border-[#25D366]/80 relative">
                <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-[#25D366]" />
                <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-[#25D366]" />
                <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-[#25D366]" />
                <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-[#25D366]" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              aria-label={`Trocar lente da câmera (atual: ${
                facingMode === 'environment' ? 'traseira' : 'frontal'
              })`}
              className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
            >
              <FlipHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              Trocar Lente
            </button>

            <button
              type="button"
              onClick={() => (isScanning ? stopCamera() : void startCamera())}
              aria-label={
                isScanning ? 'Pausar leitor de câmera ao vivo' : 'Iniciar leitor de câmera ao vivo'
              }
              aria-pressed={isScanning}
              className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
            >
              {isScanning ? (
                <Pause className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              {isScanning ? 'Pausar Leitor' : 'Iniciar Leitor'}
            </button>

            <button
              id="scannerHighContrastBtn"
              type="button"
              onClick={() => setHighContrastFilter((v) => !v)}
              aria-pressed={highContrastFilter}
              aria-label={`Filtro óptico de alto contraste 200% para impressões apagadas (${
                highContrastFilter ? 'ativo' : 'desativado'
              })`}
              className={`brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 text-xs font-bold uppercase flex items-center gap-2 ${
                highContrastFilter
                  ? 'bg-[#FACC15] text-[#0C0C0C]'
                  : 'bg-[var(--surface)] text-[var(--fg)]'
              }`}
            >
              <Contrast className="w-4 h-4 shrink-0" aria-hidden="true" />
              Alto Contraste: {highContrastFilter ? 'Ativo (200%)' : 'Normal'}
            </button>
          </div>

          <p className="text-xs text-[var(--fg-muted)] text-center leading-relaxed pt-1 border-t border-[var(--border-col)]/20">
            <strong>Dica de leitura rápida:</strong> mantenha de 15 a 25 cm de distância, evite
            reflexos diretos de lâmpadas e ative o <strong>Alto Contraste</strong> para comprovantes
            térmicos desbotados ou ambientes escuros.
          </p>
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDraggingFile) setIsDraggingFile(true);
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const f = e.dataTransfer.files?.[0];
            if (f) decodeImageFile(f);
          }}
          role="button"
          tabIndex={0}
          aria-label="Selecionar ou arrastar arquivo de imagem de QR Code (PNG, JPEG, WEBP ou SVG até 2 MB)"
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`brutal-card p-10 text-center cursor-pointer transition-colors flex flex-col items-center justify-center gap-3 border-dashed ${
            isDraggingFile ? 'bg-[#FACC15]/20 border-[var(--accent)]' : 'hover:bg-[var(--surface-2)]'
          }`}
        >
          <Upload className="w-10 h-10 text-[var(--fg)]" aria-hidden="true" />
          <div className="font-display text-lg uppercase">
            {isDraggingFile
              ? 'Solte a imagem aqui para decodificar'
              : 'Clique ou arraste uma foto ou print de QR Code'}
          </div>
          <p className="text-xs text-[var(--fg-muted)] max-w-md leading-relaxed">
            Aceita capturas de tela e arquivos <strong>PNG, JPG, WEBP ou SVG</strong> (até 2 MB). A
            leitura e a checagem de segurança acontecem inteiramente no seu navegador, sem enviar a
            imagem para servidores.
          </p>
          <span className="brutal-btn min-h-[44px] px-4 py-2.5 mt-1 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase inline-flex items-center gap-2">
            <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
            Escolher Arquivo do Dispositivo
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            aria-label="Selecionar arquivo de imagem de QR Code"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) decodeImageFile(f);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {/* Região aria-live para anunciar resultados de leitura, segurança e explicações IA aos leitores de tela */}
      <div aria-live="polite" aria-atomic="false">
        {scannedResult && (
          <div
            role="region"
            aria-label="Resultado do QR Code decodificado e verificação de segurança"
            className="brutal-card p-5 sm:p-6 space-y-5 border-l-4 border-l-[#25D366]"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap border-b-2 border-[var(--border-col)] pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[var(--fg)] shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base sm:text-lg uppercase">
                  Código Lido com Sucesso
                </h2>
              </div>
              <span className="font-mono-tabular text-xs font-bold uppercase px-2.5 py-1 bg-[var(--surface-2)] text-[var(--fg)] border-2 border-[var(--border-col)]">
                {PROTOCOL_DISPLAY_LABELS[scannedResult.type]}
              </span>
            </div>

            {/* 1. Painel de Diagnóstico de Segurança Anti-Phishing */}
            {renderSecurityPanel(scannedResult.security)}

            {/* 2. Card Especializado de Conferência PIX antes de Pagar */}
            {scannedResult.security.pixInspection &&
              renderPixInspectionCard(scannedResult.security.pixInspection)}

            {/* 3. Card Especializado de Rede Wi-Fi (SSID + Segurança + Senha Separada) */}
            {scannedResult.type === 'wifi' && (
              <div
                role="region"
                aria-label="Dados da rede Wi-Fi identificada"
                className="p-4 bg-[var(--surface-2)] border-2 border-[var(--border-col)] space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wifi className="w-4 h-4 text-[var(--fg)] shrink-0" aria-hidden="true" />
                    <h3 className="font-display text-sm uppercase">Credenciais da Rede Wi-Fi</h3>
                  </div>
                  {wifiHidden && (
                    <span className="font-mono-tabular text-[11px] font-bold uppercase px-2 py-0.5 bg-[var(--surface)] border border-[var(--border-col)]">
                      Rede Oculta
                    </span>
                  )}
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
                    <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
                      Nome da Rede (SSID)
                    </dt>
                    <dd className="font-bold text-sm text-[var(--fg)] mt-0.5 break-all">
                      {wifiSsid || '(SSID não informado)'}
                    </dd>
                  </div>

                  <div className="p-2.5 bg-[var(--surface)] border border-[var(--border-col)]">
                    <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
                      Padrão de Segurança
                    </dt>
                    <dd className="font-bold text-[var(--fg)] mt-0.5">
                      {formatWifiSecurityLabel(wifiEncryption)}
                    </dd>
                  </div>

                  {wifiEncryption !== 'nopass' && (
                    <div className="sm:col-span-2 p-2.5 bg-[var(--surface)] border border-[var(--border-col)] flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <dt className="font-mono-tabular text-[11px] uppercase text-[var(--fg-muted)]">
                          Senha da Rede
                        </dt>
                        <dd className="font-mono-tabular font-bold text-sm text-[var(--fg)] mt-0.5 break-all">
                          {wifiPassword
                            ? showWifiPassword
                              ? wifiPassword
                              : '••••••••••••'
                            : '(Sem senha informada)'}
                        </dd>
                      </div>
                      {wifiPassword && (
                        <button
                          type="button"
                          onClick={() => setShowWifiPassword((v) => !v)}
                          aria-label={
                            showWifiPassword ? 'Ocultar senha do Wi-Fi' : 'Mostrar senha do Wi-Fi'
                          }
                          className="brutal-btn min-h-[44px] min-w-[44px] px-3 py-2 bg-[var(--surface-2)] text-[var(--fg)] text-xs font-bold uppercase inline-flex items-center gap-1.5"
                        >
                          {showWifiPassword ? (
                            <EyeOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4 shrink-0" aria-hidden="true" />
                          )}
                          {showWifiPassword ? 'Ocultar' : 'Mostrar'}
                        </button>
                      )}
                    </div>
                  )}
                </dl>
              </div>
            )}

            {/* 4. Conteúdo Bruto Decodificado */}
            <div className="space-y-1.5">
              <span className="block font-mono-tabular text-[11px] font-bold uppercase text-[var(--fg-muted)]">
                Conteúdo Bruto Decodificado
              </span>
              <div className="p-3.5 bg-[var(--bg)] text-[var(--fg)] border-2 border-[var(--border-col)] font-mono-tabular text-xs break-all max-h-40 overflow-y-auto">
                {scannedResult.payload}
              </div>
            </div>

            {/* 5. Explicação Contextual por IA com Aviso Discreto de Mascaramento */}
            {aiExplanation && (
              <div
                role="status"
                className="p-4 bg-[var(--surface-2)] text-[var(--fg)] border-2 border-[var(--border-col)] text-xs leading-relaxed space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono-tabular uppercase text-[11px] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    Resumo Explicativo (Gemini 2.5 Flash)
                  </strong>
                  {aiHadRedactedSecrets && (
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] px-2 py-0.5 bg-[var(--surface)] border border-[var(--border-col)] text-[var(--fg-muted)]">
                      <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      Dados sensíveis ocultados antes do envio
                    </span>
                  )}
                </div>
                <p>{aiExplanation}</p>
              </div>
            )}

            {/* 6. Ações Contextuais 1-Clique Pós-Leitura */}
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                {/* Ação Contextual: vCard (.VCF) */}
                {scannedResult.type === 'vcard' && (
                  <button
                    type="button"
                    onClick={handleDownloadVcf}
                    aria-label="Salvar contato na agenda baixando arquivo VCF"
                    className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
                  >
                    <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Salvar Contato (.VCF)
                  </button>
                )}

                {/* Ação Contextual: Evento (.ICS) */}
                {scannedResult.type === 'event' && (
                  <button
                    type="button"
                    onClick={handleDownloadIcs}
                    aria-label="Salvar compromisso na agenda baixando arquivo ICS"
                    className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
                  >
                    <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Salvar na Agenda (.ICS)
                  </button>
                )}

                {/* Ação Contextual: PIX Copia e Cola */}
                {scannedResult.type === 'pix' && (
                  <button
                    type="button"
                    disabled={pixCrcInvalid}
                    onClick={() =>
                      void handleCopyText(
                        scannedResult.payload,
                        'PIX Copia e Cola copiado! Confira o nome do recebedor no seu banco antes de concluir.'
                      )
                    }
                    aria-label={
                      pixCrcInvalid
                        ? 'PIX Copia e Cola bloqueado pois o checksum CRC16 está inválido'
                        : 'Copiar código PIX Copia e Cola'
                    }
                    className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
                  >
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {pixCrcInvalid
                      ? 'PIX Bloqueado (CRC16 Inválido)'
                      : 'Copiar PIX Copia e Cola'}
                  </button>
                )}

                {/* Ação Contextual: Senha Wi-Fi Separada */}
                {scannedResult.type === 'wifi' && wifiPassword && wifiEncryption !== 'nopass' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        wifiPassword,
                        `Senha da rede "${wifiSsid || 'Wi-Fi'}" copiada para a área de transferência!`
                      )
                    }
                    aria-label="Copiar apenas a senha da rede Wi-Fi"
                    className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
                  >
                    <Wifi className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Copiar Senha do Wi-Fi
                  </button>
                )}

                {/* Copiar Conteúdo Geral (primário quando não é PIX, secundário nos demais protocolos exceto PIX válido) */}
                {scannedResult.type !== 'pix' && (
                  <button
                    type="button"
                    onClick={() =>
                      void handleCopyText(
                        scannedResult.payload,
                        'Conteúdo copiado para a área de transferência!'
                      )
                    }
                    aria-label="Copiar conteúdo bruto completo do QR Code"
                    className={`brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 text-xs font-bold uppercase flex items-center gap-2 ${
                      scannedResult.type === 'vcard' ||
                      scannedResult.type === 'event' ||
                      (scannedResult.type === 'wifi' && wifiPassword && wifiEncryption !== 'nopass')
                        ? 'bg-[var(--surface)] text-[var(--fg)]'
                        : 'bg-[var(--accent)] text-[#0C0C0C]'
                    }`}
                  >
                    <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {scannedResult.type === 'wifi' ? 'Copiar Código Bruto' : 'Copiar Conteúdo'}
                  </button>
                )}

                {/* Abrir Link Seguro (bloqueado automaticamente se riskLevel === 'danger') */}
                {safeOpenHref && scannedResult.security.riskLevel !== 'danger' && (
                  <a
                    href={safeOpenHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={
                      scannedResult.type === 'whatsapp'
                        ? 'Abrir conversa do WhatsApp em nova aba'
                        : scannedResult.type === 'social'
                        ? 'Abrir perfil de rede social em nova aba'
                        : scannedResult.type === 'review'
                        ? 'Abrir página de avaliação no Google em nova aba'
                        : scannedResult.type === 'utm'
                        ? 'Abrir link da campanha UTM em nova aba'
                        : 'Abrir link verificado em nova aba'
                    }
                    className={`brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 text-xs font-bold uppercase flex items-center gap-2 ${
                      scannedResult.security.riskLevel === 'caution'
                        ? 'bg-[#FACC15] text-[#0C0C0C]'
                        : 'bg-[var(--surface)] text-[var(--fg)]'
                    }`}
                  >
                    <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                    {scannedResult.security.riskLevel === 'caution'
                      ? 'Abrir Link (Com Cautela)'
                      : scannedResult.type === 'whatsapp'
                      ? 'Abrir WhatsApp'
                      : scannedResult.type === 'social'
                      ? 'Abrir Rede Social'
                      : scannedResult.type === 'review'
                      ? 'Abrir Avaliação Google'
                      : scannedResult.type === 'utm'
                      ? 'Abrir Link da Campanha'
                      : 'Abrir Link'}
                  </a>
                )}

                {/* Compartilhar Nativo via Web Share API */}
                {canNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleNativeShare()}
                    aria-label="Compartilhar conteúdo lido usando o menu nativo do dispositivo"
                    className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
                  >
                    <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                    Compartilhar
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onReopenInGenerator(scannedResult.payload)}
                  aria-label="Carregar e editar os campos deste QR Code no Gerador"
                  className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
                >
                  <Edit3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Editar no Gerador
                </button>

                <button
                  type="button"
                  onClick={() => void handleExplainWithAi()}
                  disabled={isExplainingAi}
                  aria-label="Pedir explicação simples do código para a inteligência artificial"
                  className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {isExplainingAi ? 'Analisando...' : 'Explicar com IA'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setScannedResult(null);
                    setAiExplanation(null);
                    setAiHadRedactedSecrets(false);
                    setShowWifiPassword(false);
                    if (activeTab === 'camera') void startCamera();
                  }}
                  aria-label="Limpar resultado atual e iniciar nova leitura de QR Code"
                  className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2 ml-auto"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Nova Leitura
                </button>
              </div>

              {/* Notas contextuais de proteção (PIX inválido, link perigoso bloqueado ou pré-aviso de mascaramento IA) */}
              {pixCrcInvalid && (
                <p className="text-xs text-[var(--error)] font-medium">
                  Por sua segurança, o botão &ldquo;Copiar PIX Copia e Cola&rdquo; foi desativado
                  porque o checksum CRC16 deste código está corrompido ou adulterado. Solicite um
                  novo QR Code ao recebedor.
                </p>
              )}

              {safeOpenHref && scannedResult.security.riskLevel === 'danger' && (
                <p className="text-xs text-[var(--error)] font-medium">
                  O botão de abertura direta foi bloqueado preventivamente pelo Escudo Anti-Phishing
                  devido aos alertas graves listados acima.
                </p>
              )}

              {hasRedactedPreviewSecrets && !aiExplanation && (
                <p className="text-[11px] text-[var(--fg-muted)] flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Proteção de privacidade ativa: caso clique em &ldquo;Explicar com IA&rdquo;,
                  senhas de Wi-Fi e tokens secretos serão mascarados antes do envio.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
