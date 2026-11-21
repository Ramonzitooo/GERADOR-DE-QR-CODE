import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  RefreshCw,
  Copy,
  ExternalLink,
  Edit3,
  CheckCircle2,
  AlertTriangle,
  FlipHorizontal,
  Pause,
  Play,
  Contrast,
  Sparkles,
} from 'lucide-react';
import jsQR from 'jsqr';
import { detectPayloadType, isSafeUrlScheme, QRProtocolType } from '../utils/qrProtocols';
import { explainPayloadWithAi, hasGeminiApiKey } from '../utils/aiHelper';

interface ScannerViewProps {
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

function isRestrictedOrInsecureContext(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.isSecureContext !== 'undefined' && !window.isSecureContext) {
    return true;
  }
  const proto = window.location?.protocol || '';
  return proto === 'file:' || proto.startsWith('content');
}

function getSafeOpenHref(payload: string, type: QRProtocolType): string | null {
  if (type !== 'url' && type !== 'whatsapp') return null;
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
  const [cameraError, setCameraError] = useState<{ title: string; message: string } | null>(null);
  const [scannedResult, setScannedResult] = useState<{
    payload: string;
    type: QRProtocolType;
  } | null>(null);
  const [aiExplanation, setAiExplanation] = useState<string | null>(null);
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
      // Fallback para jsQR
    }
    detectorRef.current = null;
    return null;
  };

  const handleDecoded = (text: string) => {
    if (!text) return;
    stopCamera();
    const detected = detectPayloadType(text);
    setAiExplanation(null);
    setScannedResult({ payload: text, type: detected });
    onScanSuccess(text, detected);
  };

  const handleExplainWithAi = async () => {
    if (!scannedResult) return;
    if (!hasGeminiApiKey()) {
      if (onConfigureAiKey) {
        onConfigureAiKey();
      } else {
        showToast('Configure a chave da API Gemini no topo para usar o assistente IA.', 'info');
      }
      return;
    }
    setIsExplainingAi(true);
    try {
      const explanation = await explainPayloadWithAi(scannedResult.payload);
      setAiExplanation(explanation);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Falha ao consultar a IA.', 'error');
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

    // Fast-path com BarcodeDetector nativo (instância única validada com getSupportedFormats) quando sem filtro de alto contraste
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
        // Fallback silencioso para jsQR no mesmo frame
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
        title: 'Contexto Local ou Restrito Detectado (HTTPS / file:// / content://)',
        message:
          'Por segurança (W3C), o navegador bloqueia vídeo contínuo em arquivos locais (file:/// ou content:// no Android/Google Drive) e conexões sem HTTPS. Utilize o botão "Fotografar com Câmera Nativa" abaixo para capturar e ler o QR Code instantaneamente.',
      });
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError({
        title: 'Captura de Vídeo ao Vivo Indisponível',
        message:
          'Este navegador não disponibiliza a API de vídeo ao vivo neste ambiente. Ação recomendada: toque em "Fotografar com Câmera Nativa" ou em "Ler de Imagem" para decodificar uma foto do QR Code.',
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
          title: 'Permissão de Câmera Bloqueada',
          message:
            'O acesso à câmera foi negado pelo navegador ou sistema. Ação recomendada: libere a permissão de câmera no ícone de cadeado da barra de endereços ou use o botão "Fotografar com Câmera Nativa" abaixo.',
        });
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError({
          title: 'Nenhuma Câmera Encontrada',
          message:
            'Nenhum dispositivo de câmera foi detectado neste aparelho. Ação recomendada: utilize o botão "Fotografar com Câmera Nativa" ou a aba "Ler de Imagem" para enviar um arquivo PNG, JPG, WEBP ou SVG.',
        });
      } else if (
        errName === 'NotReadableError' ||
        errName === 'TrackStartError' ||
        errName === 'AbortError'
      ) {
        setCameraError({
          title: 'Câmera Ocupada ou Inacessível no Hardware',
          message:
            'A câmera já está em uso por outro aplicativo ou sofreu falha de leitura no sistema. Ação recomendada: feche outros apps que usem a câmera e clique em "Iniciar Leitor", ou use "Fotografar com Câmera Nativa".',
        });
      } else if (errName === 'OverconstrainedError' || errName === 'ConstraintNotSatisfiedError') {
        setCameraError({
          title: 'Restrição de Resolução/Câmera Não Suportada',
          message:
            'A câmera selecionada não suporta os parâmetros solicitados. Ação recomendada: clique em "Inverter Câmera" para alternar a lente ou use "Fotografar com Câmera Nativa".',
        });
      } else {
        setCameraError({
          title: 'Não Foi Possível Iniciar a Câmera ao Vivo',
          message:
            'Ocorreu uma falha ao iniciar a transmissão de vídeo. Ação recomendada: utilize o botão "Fotografar com Câmera Nativa" ou envie uma imagem do QR Code.',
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
        'O arquivo excede o limite de segurança de 2 MB. Escolha uma imagem menor.',
        'error'
      );
      return;
    }

    const mimeType = (file.type || '').toLowerCase();
    const hasValidMime = ALLOWED_IMAGE_TYPES.has(mimeType);
    const hasValidExt = ALLOWED_IMAGE_EXT_RE.test(file.name || '');
    if (!hasValidMime && !hasValidExt) {
      showToast(
        'Formato inválido. Envie apenas arquivos de imagem PNG, JPEG, WEBP ou SVG.',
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
            showToast('Erro ao inicializar o leitor gráfico 2D para a imagem.', 'error');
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
              'Nenhum QR Code identificado na imagem. Certifique-se de que o código está nítido e bem iluminado.',
              'warning'
            );
          }
        } catch {
          showToast('Falha ao decodificar os pixels da imagem selecionada.', 'error');
        } finally {
          revokeUrl();
        }
      };

      img.onerror = () => {
        try {
          showToast('Não foi possível abrir o arquivo de imagem selecionado.', 'error');
        } finally {
          revokeUrl();
        }
      };

      img.src = url;
    } catch {
      revokeUrl();
      showToast('Falha ao processar o arquivo de imagem.', 'error');
    }
  };

  const handleCopyPayload = async () => {
    if (!scannedResult) return;
    const text = scannedResult.payload;

    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(text);
        showToast('Conteúdo copiado para a área de transferência!', 'success');
        return;
      }
    } catch {
      // Prossegue para o fallback com textarea
    }

    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.top = '-9999px';
      textarea.style.left = '-9999px';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      if (copied) {
        showToast('Conteúdo copiado para a área de transferência!', 'success');
      } else {
        showToast(
          'Não foi possível copiar automaticamente. Selecione o texto exibido e copie manualmente.',
          'warning'
        );
      }
    } catch {
      showToast(
        'Acesso à área de transferência indisponível neste contexto. Copie o texto manualmente.',
        'error'
      );
    }
  };

  const safeOpenHref = scannedResult
    ? getSafeOpenHref(scannedResult.payload, scannedResult.type)
    : null;
  const restrictedEnv = isRestrictedOrInsecureContext();

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Scanner Óptico Universal
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Decodifique QR Codes pela câmera ao vivo, câmera nativa do sistema ou enviando arquivos
            PNG, JPG, WEBP ou SVG (até 2 MB).
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0" role="group" aria-label="Modo de leitura do scanner">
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
        className="brutal-card p-4 bg-[var(--surface-2)] text-[var(--fg)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle
            className="w-5 h-5 text-[var(--fg)] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="text-xs leading-relaxed text-[var(--fg)]">
            <strong className="block font-bold uppercase mb-0.5">
              {cameraError
                ? cameraError.title
                : restrictedEnv
                ? 'Modo Local / Contexto Restrito Detectado'
                : 'Captura Instantânea com Câmera Nativa (Offline / Fallback)'}
            </strong>
            <span>
              {cameraError
                ? cameraError.message
                : restrictedEnv
                ? 'Você está em um protocolo local (file:/// ou content://) ou sem HTTPS. Use o botão ao lado para fotografar com a câmera nativa do aparelho sem depender de vídeo contínuo.'
                : 'Se o vídeo ao vivo não abrir no Google Drive/Android ou preferir capturar uma foto direta em alta definição, acione a câmera nativa do sistema.'}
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

            {/* Mira Óptica */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center" aria-hidden="true">
              <div className="w-48 h-48 border-2 border-dashed border-[#25D366]/70 relative">
                <div className="absolute -top-0.5 -left-0.5 w-5 h-5 border-t-4 border-l-4 border-[#25D366]" />
                <div className="absolute -top-0.5 -right-0.5 w-5 h-5 border-t-4 border-r-4 border-[#25D366]" />
                <div className="absolute -bottom-0.5 -left-0.5 w-5 h-5 border-b-4 border-l-4 border-[#25D366]" />
                <div className="absolute -bottom-0.5 -right-0.5 w-5 h-5 border-b-4 border-r-4 border-[#25D366]" />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() =>
                setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))
              }
              aria-label={`Inverter câmera (atual: ${
                facingMode === 'environment' ? 'traseira' : 'frontal'
              })`}
              className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
            >
              <FlipHorizontal className="w-4 h-4 shrink-0" aria-hidden="true" />
              Inverter Câmera
            </button>

            <button
              type="button"
              onClick={() => (isScanning ? stopCamera() : void startCamera())}
              aria-label={isScanning ? 'Pausar leitor de câmera ao vivo' : 'Iniciar leitor de câmera ao vivo'}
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
              aria-label={`Filtro de alto contraste 200% (${
                highContrastFilter ? 'ativo' : 'normal'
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
        </div>
      ) : (
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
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
          className="brutal-card p-10 text-center cursor-pointer hover:bg-[var(--surface-2)] transition-colors flex flex-col items-center justify-center gap-3 border-dashed"
        >
          <Upload className="w-10 h-10 text-[var(--fg)]" aria-hidden="true" />
          <div className="font-display text-lg uppercase">
            Clique ou arraste uma imagem de QR Code
          </div>
          <p className="text-xs text-[var(--fg-muted)] max-w-md">
            Suporta arquivos PNG, JPEG, WEBP ou SVG (máx. 2 MB) gerados em qualquer plataforma.
            Decodificação 100% local.
          </p>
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

      {/* Região aria-live para anunciar resultados de leitura e explicações IA aos leitores de tela */}
      <div aria-live="polite" aria-atomic="false">
        {scannedResult && (
          <div
            role="region"
            aria-label="Resultado do QR Code decodificado"
            className="brutal-card p-6 space-y-4 border-l-4 border-l-[#25D366]"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-[var(--fg)] shrink-0" aria-hidden="true" />
                <h2 className="font-display text-base uppercase">QR Code Decodificado</h2>
              </div>
              <span className="font-mono-tabular text-xs font-bold uppercase px-2.5 py-1 bg-[var(--surface-2)] text-[var(--fg)] border border-[var(--border-col)]">
                Protocolo: {scannedResult.type.toUpperCase()}
              </span>
            </div>

            <div className="p-3.5 bg-[var(--bg)] text-[var(--fg)] border-2 border-[var(--border-col)] font-mono-tabular text-xs break-all max-h-40 overflow-y-auto">
              {scannedResult.payload}
            </div>

            {aiExplanation && (
              <div
                role="status"
                className="p-3.5 bg-[var(--surface-2)] text-[var(--fg)] border-2 border-[var(--border-col)] text-xs leading-relaxed"
              >
                <strong className="block font-mono-tabular uppercase text-[11px] mb-1">
                  Análise Contextual (Gemini 2.5 Flash):
                </strong>
                {aiExplanation}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopyPayload()}
                aria-label="Copiar conteúdo do QR Code para a área de transferência"
                className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
              >
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                Copiar Conteúdo
              </button>

              <button
                type="button"
                onClick={() => onReopenInGenerator(scannedResult.payload)}
                aria-label="Carregar e editar este QR Code no Gerador"
                className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
              >
                <Edit3 className="w-4 h-4 shrink-0" aria-hidden="true" />
                Editar no Gerador
              </button>

              <button
                type="button"
                onClick={() => void handleExplainWithAi()}
                disabled={isExplainingAi}
                aria-label="Explicar conteúdo do QR Code com inteligência artificial"
                className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 shrink-0" aria-hidden="true" />
                {isExplainingAi ? 'Analisando...' : 'Explicar com IA'}
              </button>

              {safeOpenHref && (
                <a
                  href={safeOpenHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={
                    scannedResult.type === 'whatsapp'
                      ? 'Abrir conversa do WhatsApp em nova aba'
                      : 'Abrir link do QR Code em nova aba'
                  }
                  className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2"
                >
                  <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {scannedResult.type === 'whatsapp' ? 'Abrir WhatsApp' : 'Abrir Link'}
                </a>
              )}

              <button
                type="button"
                onClick={() => {
                  setScannedResult(null);
                  setAiExplanation(null);
                  if (activeTab === 'camera') void startCamera();
                }}
                aria-label="Iniciar nova leitura de QR Code"
                className="brutal-btn min-h-[44px] min-w-[44px] px-4 py-2.5 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-2 ml-auto"
              >
                <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                Nova Leitura
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
