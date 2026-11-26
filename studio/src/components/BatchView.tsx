import React, { useRef, useState, useMemo } from 'react';
import { Upload, Sparkles, Download, FileSpreadsheet } from 'lucide-react';
import { QRProtocolType, parseBatchItemsFromText } from '../utils/qrProtocols';
import { PROTOCOL_TABS } from './ProtocolForm';
import { downloadTextFile } from '../lib/exportUtils';

export interface BatchViewProps {
  batchTargetType: QRProtocolType;
  setBatchTargetType: (type: QRProtocolType) => void;
  onImportCsvFile: (file: File, targetProtocol: QRProtocolType) => void;
  onImportRawText: (rawText: string, targetProtocol: QRProtocolType) => void;
}

const BATCH_CSV_SAMPLES: Record<
  string,
  { filename: string; headerComment: string; lines: string[]; hint: string }
> = {
  whatsapp: {
    filename: 'modelo_lote_whatsapp.csv',
    headerComment: 'Telefone_Com_DDD',
    lines: ['5511999998888', '5521988887777', '5531977776666'],
    hint: 'Um número com DDD por linha (mínimo 8 dígitos). O código +55 é aplicado automaticamente.',
  },
  url: {
    filename: 'modelo_lote_links.csv',
    headerComment: 'Endereco_URL',
    lines: [
      'https://suaempresa.com.br/mesa-01',
      'https://suaempresa.com.br/mesa-02',
      'https://suaempresa.com.br/cardapio',
    ],
    hint: 'Um endereço web por linha (ex.: https://seusite.com.br/produto-1).',
  },
  email: {
    filename: 'modelo_lote_emails.csv',
    headerComment: 'Email_Destino',
    lines: [
      'atendimento@suaempresa.com.br',
      'financeiro@suaempresa.com.br',
      'suporte@suaempresa.com.br',
    ],
    hint: 'Um endereço de e-mail válido por linha.',
  },
  sms: {
    filename: 'modelo_lote_sms.csv',
    headerComment: 'Celular_SMS',
    lines: ['5511999998888', '5521988887777', '5541966665555'],
    hint: 'Um número de celular com DDD por linha.',
  },
  tel: {
    filename: 'modelo_lote_telefones.csv',
    headerComment: 'Telefone_Discagem',
    lines: ['551133334444', '5511999998888', '552132221111'],
    hint: 'Um telefone fixo ou celular com DDD por linha.',
  },
  text: {
    filename: 'modelo_lote_patrimonio.csv',
    headerComment: 'Codigo_Ou_Texto',
    lines: ['PATRIMONIO-2026-001', 'PATRIMONIO-2026-002', 'LOTE-EXPEDICAO-003'],
    hint: 'Qualquer código de série, etiqueta de estoque ou texto livre (um por linha).',
  },
};

export const BatchView: React.FC<BatchViewProps> = ({
  batchTargetType,
  setBatchTargetType,
  onImportCsvFile,
  onImportRawText,
}) => {
  const batchFileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawBatchText, setRawBatchText] = useState('');

  const activeTabInfo = PROTOCOL_TABS.find((t) => t.id === batchTargetType);
  const sampleInfo = BATCH_CSV_SAMPLES[batchTargetType] || BATCH_CSV_SAMPLES.text;

  const liveCounts = useMemo(() => {
    const nonEmptyLines = rawBatchText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean).length;
    if (nonEmptyLines === 0) {
      return { rawLines: 0, validItems: 0, skipped: 0 };
    }
    const valid = parseBatchItemsFromText(rawBatchText, batchTargetType).slice(0, 5000);
    return {
      rawLines: nonEmptyLines,
      validItems: valid.length,
      skipped: Math.max(0, nonEmptyLines - valid.length),
    };
  }, [rawBatchText, batchTargetType]);

  const handleDownloadSampleCsv = () => {
    const content = '\uFEFF' + sampleInfo.lines.join('\r\n') + '\r\n';
    downloadTextFile(content, sampleInfo.filename, 'text/csv;charset=utf-8');
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="border-b-2 border-[var(--border-col)] pb-4">
        <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
          Criação em Lote (Planilha CSV ou Lista)
        </h1>
        <p className="text-sm text-[var(--fg-muted)] mt-1 leading-relaxed">
          Transforme dezenas ou milhares de números de WhatsApp, links de mesas, e-mails ou códigos
          de patrimônio em QR Codes prontos para baixar em um único arquivo ZIP (até 5.000 itens).
        </p>
      </div>

      {/* Passo 1: Protocolo + Modelo CSV */}
      <div className="brutal-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="block font-mono-tabular text-xs font-bold uppercase">
            01. Escolha o Tipo de Código do Lote
          </span>
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            Baixar Exemplo .CSV ({activeTabInfo?.label})
          </button>
        </div>

        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Tipo de código de destino do lote"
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

        <p className="text-xs text-[var(--fg-muted)] leading-relaxed">{sampleInfo.hint}</p>
      </div>

      {/* Passo 2: Upload CSV / TXT */}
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
        aria-label="Selecionar ou arrastar arquivo CSV ou TXT para criar lote"
        className="brutal-card p-8 sm:p-10 text-center cursor-pointer hover:bg-[var(--surface-2)] transition-colors border-dashed space-y-3"
      >
        <Upload className="w-10 h-10 mx-auto" />
        <div className="font-display text-lg uppercase">
          Clique para escolher ou solte seu arquivo .CSV ou .TXT aqui
        </div>
        <p className="text-xs text-[var(--fg-muted)] max-w-md mx-auto leading-relaxed">
          Tamanho máximo de 2 MB · até 5.000 códigos por vez. Itens repetidos são removidos
          automaticamente para evitar arquivos duplicados.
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

      {/* Passo 3: Colar Lista Diretamente com Contador ao Vivo */}
      <div className="brutal-card p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="batch_direct_textarea"
            className="block font-mono-tabular text-xs font-bold uppercase"
          >
            02. Ou Cole sua Lista Abaixo (Um item por linha)
          </label>
          <button
            type="button"
            onClick={() => setRawBatchText(sampleInfo.lines.join('\n'))}
            className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
            Preencher Exemplo
          </button>
        </div>

        <textarea
          id="batch_direct_textarea"
          rows={6}
          value={rawBatchText}
          onChange={(e) => setRawBatchText(e.target.value)}
          placeholder={sampleInfo.lines.join('\n')}
          className="brutal-input w-full p-3 text-sm font-mono-tabular"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div
            role="status"
            aria-live="polite"
            className="font-mono-tabular text-xs flex flex-wrap items-center gap-2"
          >
            {liveCounts.rawLines === 0 ? (
              <span className="text-[var(--fg-muted)]">
                0 linhas válidas · Limite de até 5.000 itens únicos
              </span>
            ) : liveCounts.validItems > 0 ? (
              <span className="px-2.5 py-1 bg-emerald-200 dark:bg-emerald-950/70 border border-[var(--border-col)] font-bold">
                {liveCounts.validItems} linha{liveCounts.validItems === 1 ? '' : 's'} válida
                {liveCounts.validItems === 1 ? '' : 's'} pronta
                {liveCounts.validItems === 1 ? '' : 's'}
                {liveCounts.skipped > 0
                  ? ` (${liveCounts.skipped} repetida${liveCounts.skipped === 1 ? '' : 's'}/ignorada${liveCounts.skipped === 1 ? '' : 's'})`
                  : ''}
              </span>
            ) : (
              <span className="px-2.5 py-1 bg-amber-200 dark:bg-amber-950/70 border border-[var(--border-col)] font-bold">
                Nenhum item compatível com {activeTabInfo?.label} encontrado no texto
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={liveCounts.validItems === 0}
            onClick={() => {
              onImportRawText(rawBatchText, batchTargetType);
              setRawBatchText('');
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            Enviar {liveCounts.validItems > 0 ? `(${liveCounts.validItems})` : ''} para o Gerador
          </button>
        </div>
      </div>
    </div>
  );
};
