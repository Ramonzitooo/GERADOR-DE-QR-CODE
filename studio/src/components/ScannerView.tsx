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
  const [cameraError, setCameraError] = useState<string | null>(null);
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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const nativeSnapInputRef = useRef<HTMLInputElement | null>(null);
  const detectorRef = useRef<{ detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]> } | null>(null);

  const stopCamera = () => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.srcObject = null;
    }
    setIsScanning(false);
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

  const scanFrameLoop = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < 2) {
      rafRef.current = requestAnimationFrame(scanFrameLoop);
      return;
    }

    // Fast-path com BarcodeDetector nativo de hardware quando disponível e sem filtro de contraste
    if (!highContrastFilter) {
      try {
        const WinBarcodeDetector = (window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (source: CanvasImageSource) => Promise<{ rawValue?: string }[]>;
          };
        }).BarcodeDetector;
        if (WinBarcodeDetector && !detectorRef.current) {
          detectorRef.current = new WinBarcodeDetector({ formats: ['qr_code'] });
        }
        if (detectorRef.current) {
          const barcodes = await detectorRef.current.detect(video);
          if (barcodes && barcodes.length > 0 && barcodes[0].rawValue) {
            handleDecoded(barcodes[0].rawValue);
            return;
          }
        }
      } catch {
        // Fallback silencioso para jsQR
      }
    }

    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.filter = highContrastFilter ? 'contrast(200%) grayscale(100%)' : 'none';
      ctx.drawImage(video, 0, 0, width, height);
      const imgData = ctx.getImageData(0, 0, width, height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });
      if (code && code.data) {
        handleDecoded(code.data);
        return;
      }
    }
    rafRef.current = requestAnimationFrame(scanFrameLoop);
  };

  const startCamera = async () => {
    stopCamera();
    setCameraError(null);

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'A captura de vídeo ao vivo não está disponível neste navegador ou contexto. Você pode enviar uma foto ou imagem do QR Code abaixo.'
        );
        return;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        setIsScanning(true);
        rafRef.current = requestAnimationFrame(scanFrameLoop);
      }
    } catch {
      setCameraError(
        'Permissão de câmera não concedida ou dispositivo sem webcam ativa. Utilize o botão de enviar imagem ou fotografar com a câmera do aparelho.'
      );
    }
  };

  useEffect(() => {
    if (activeTab === 'camera' && !scannedResult) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [activeTab, facingMode]);

  const decodeImageFile = async (file: File) => {
    if (!file) return;
    try {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxDim = 1400;
        let w = img.naturalWidth || img.width || 800;
        let h = img.naturalHeight || img.height || 800;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        URL.revokeObjectURL(url);
        if (!ctx) {
          showToast('Erro ao inicializar leitor de imagem.', 'error');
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
            'Nenhum QR Code identificado na imagem. Certifique-se de que o código está nítido.',
            'warning'
          );
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        showToast('Não foi possível abrir o arquivo de imagem selecionado.', 'error');
      };
      img.src = url;
    } catch {
      showToast('Falha ao processar imagem.', 'error');
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Scanner Óptico Universal
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Decodifique QR Codes pela câmera ao vivo ou enviando qualquer arquivo PNG, JPG ou SVG.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`brutal-btn px-4 py-2 text-xs font-bold uppercase flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'camera'
                ? 'bg-[var(--accent)] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Camera className="w-4 h-4" />
            Câmera ao Vivo
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('file')}
            className={`brutal-btn px-4 py-2 text-xs font-bold uppercase flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'file'
                ? 'bg-[var(--accent)] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Upload className="w-4 h-4" />
            Ler de Imagem
          </button>
        </div>
      </div>

      {activeTab === 'camera' ? (
        <div className="brutal-card p-5 space-y-4">
          {cameraError && (
            <div className="p-4 bg-amber-50 dark:bg-amber-950/60 border-2 border-[var(--border-col)] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <div className="text-xs leading-relaxed text-[var(--fg)]">
                  <strong className="block font-bold uppercase mb-0.5">
                    Câmera Contínua Indisponível
                  </strong>
                  {cameraError}
                </div>
              </div>
              <button
                type="button"
                onClick={() => nativeSnapInputRef.current?.click()}
                className="brutal-btn px-3.5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase whitespace-nowrap shrink-0"
              >
                Fotografar ou Escolher Imagem
              </button>
              <input
                ref={nativeSnapInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) decodeImageFile(f);
                  e.target.value = '';
                }}
              />
            </div>
          )}

          <div className="relative w-full max-w-lg mx-auto aspect-video bg-[#0C0C0C] border-2 border-[var(--border-col)] overflow-hidden flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${
                highContrastFilter ? 'contrast-150 grayscale' : ''
              }`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Mira Óptica */}
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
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
              className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2"
            >
              <FlipHorizontal className="w-4 h-4" />
              Inverter Câmera
            </button>

            <button
              type="button"
              onClick={() => (isScanning ? stopCamera() : startCamera())}
              className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2"
            >
              {isScanning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {isScanning ? 'Pausar Leitor' : 'Iniciar Leitor'}
            </button>

            <button
              type="button"
              onClick={() => setHighContrastFilter((v) => !v)}
              className={`brutal-btn px-3.5 py-2 text-xs font-bold uppercase flex items-center gap-2 ${
                highContrastFilter ? 'bg-[#FACC15] text-[#0C0C0C]' : 'bg-[var(--surface)]'
              }`}
            >
              <Contrast className="w-4 h-4" />
              Alto Contraste: {highContrastFilter ? 'Ativo' : 'Normal'}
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
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className="brutal-card p-10 text-center cursor-pointer hover:bg-[var(--surface-2)] transition-colors flex flex-col items-center justify-center gap-3 border-dashed"
        >
          <Upload className="w-10 h-10 text-[var(--fg)]" />
          <div className="font-display text-lg uppercase">
            Clique ou arraste uma imagem de QR Code
          </div>
          <p className="text-xs text-[var(--fg-muted)] max-w-md">
            Suporta arquivos PNG, JPEG, WEBP ou SVG gerados em qualquer plataforma. Decodificação
            100% local.
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) decodeImageFile(f);
              e.target.value = '';
            }}
          />
        </div>
      )}

      {scannedResult && (
        <div className="brutal-card p-6 space-y-4 border-l-4 border-l-[#25D366]">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <h2 className="font-display text-base uppercase">QR Code Decodificado</h2>
            </div>
            <span className="font-mono-tabular text-xs font-bold uppercase px-2.5 py-1 bg-[var(--surface-2)] border border-[var(--border-col)]">
              Protocolo: {scannedResult.type.toUpperCase()}
            </span>
          </div>

          <div className="p-3.5 bg-[var(--bg)] border-2 border-[var(--border-col)] font-mono-tabular text-xs break-all max-h-40 overflow-y-auto">
            {scannedResult.payload}
          </div>

          {aiExplanation && (
            <div className="p-3.5 bg-[var(--surface-2)] border-2 border-[var(--border-col)] text-xs leading-relaxed">
              <strong className="block font-mono-tabular uppercase text-[11px] mb-1">
                Análise Contextual (Gemini 2.5 Flash):
              </strong>
              {aiExplanation}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                navigator.clipboard.writeText(scannedResult.payload);
                showToast('Conteúdo copiado para a área de transferência!', 'success');
              }}
              className="brutal-btn px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
            >
              <Copy className="w-4 h-4" />
              Copiar Conteúdo
            </button>

            <button
              type="button"
              onClick={() => onReopenInGenerator(scannedResult.payload)}
              className="brutal-btn px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2"
            >
              <Edit3 className="w-4 h-4" />
              Editar no Gerador
            </button>

            <button
              type="button"
              onClick={handleExplainWithAi}
              disabled={isExplainingAi}
              className="brutal-btn px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2"
            >
              <Sparkles className="w-4 h-4" />
              {isExplainingAi ? 'Analisando...' : 'Explicar com IA'}
            </button>

            {scannedResult.type === 'url' && isSafeUrlScheme(scannedResult.payload) && (
              <a
                href={
                  /^[a-zA-Z][a-zA-Z0-9+.-]*:/i.test(scannedResult.payload)
                    ? scannedResult.payload
                    : `https://${scannedResult.payload}`
                }
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2"
              >
                <ExternalLink className="w-4 h-4" />
                Abrir Link
              </a>
            )}

            <button
              type="button"
              onClick={() => {
                setScannedResult(null);
                if (activeTab === 'camera') startCamera();
              }}
              className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-2 ml-auto"
            >
              <RefreshCw className="w-4 h-4" />
              Nova Leitura
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
