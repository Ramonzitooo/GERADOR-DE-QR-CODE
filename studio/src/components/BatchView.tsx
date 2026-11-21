import React, { useRef, useState } from 'react';
import { Upload, Sparkles } from 'lucide-react';
import { QRProtocolType } from '../utils/qrProtocols';
import { PROTOCOL_TABS } from './ProtocolForm';

export interface BatchViewProps {
  batchTargetType: QRProtocolType;
  setBatchTargetType: (type: QRProtocolType) => void;
  onImportCsvFile: (file: File, targetProtocol: QRProtocolType) => void;
  onImportRawText: (rawText: string, targetProtocol: QRProtocolType) => void;
}

export const BatchView: React.FC<BatchViewProps> = ({
  batchTargetType,
  setBatchTargetType,
  onImportCsvFile,
  onImportRawText,
}) => {
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawBatchText, setRawBatchText] = useState('');

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="border-b-2 border-[var(--border-col)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
          Importação de Planilhas em Lote (CSV / TXT)
        </h1>
        <p className="text-sm text-[var(--fg-muted)] mt-1">
          Carregue centenas de números de WhatsApp, URLs, e-mails ou textos de uma só vez (até 2 MB
          / 5.000 itens deduplicados) e exporte o pacote ZIP completo.
        </p>
      </div>

      <div className="brutal-card p-6 space-y-4">
        <span className="block font-mono-tabular text-xs font-bold uppercase">
          01. Escolha o Protocolo de Destino do Lote
        </span>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Protocolo de destino do lote"
        >
          {PROTOCOL_TABS.filter((t) => t.batch).map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={batchTargetType === t.id}
              onClick={() => setBatchTargetType(t.id)}
              className={`brutal-btn min-h-[44px] px-4 py-2 text-xs font-bold uppercase ${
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
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            batchFileInputRef.current?.click();
          }
        }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) onImportCsvFile(f, batchTargetType);
        }}
        role="button"
        tabIndex={0}
        aria-label="Selecionar ou arrastar arquivo CSV ou TXT para importação em lote"
        className="brutal-card p-10 text-center cursor-pointer hover:bg-[var(--surface-2)] transition-colors border-dashed space-y-3"
      >
        <Upload className="w-10 h-10 mx-auto" />
        <div className="font-display text-lg uppercase">
          Selecione ou arraste seu arquivo .CSV ou .TXT (Máx 2 MB)
        </div>
        <p className="text-xs text-[var(--fg-muted)] max-w-md mx-auto">
          Um item por linha ou separado por ponto-e-vírgula. Duplicados são filtrados
          automaticamente (limite de 5.000 itens).
        </p>
        <input
          ref={batchFileInputRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportCsvFile(f, batchTargetType);
            e.target.value = '';
          }}
        />
      </div>

      <div className="brutal-card p-6 space-y-3">
        <label
          htmlFor="batch_direct_textarea"
          className="block font-mono-tabular text-xs font-bold uppercase"
        >
          02. Ou Cole sua Lista Diretamente (Um item por linha)
        </label>
        <textarea
          id="batch_direct_textarea"
          rows={5}
          value={rawBatchText}
          onChange={(e) => setRawBatchText(e.target.value)}
          placeholder="Cole aqui números de WhatsApp, URLs, e-mails ou códigos de série..."
          className="brutal-input w-full p-3 text-sm font-mono-tabular"
        />
        <div className="flex justify-end">
          <button
            type="button"
            disabled={!rawBatchText.trim()}
            onClick={() => {
              onImportRawText(rawBatchText, batchTargetType);
              setRawBatchText('');
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Carregar Lista no Gerador ({PROTOCOL_TABS.find((t) => t.id === batchTargetType)?.label})
          </button>
        </div>
      </div>
    </div>
  );
};
