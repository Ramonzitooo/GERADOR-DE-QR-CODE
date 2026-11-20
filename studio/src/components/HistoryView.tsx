import React, { useState } from 'react';
import {
  Search,
  Copy,
  Edit3,
  Trash2,
  Download,
  History as HistoryIcon,
} from 'lucide-react';
import { QRProtocolType } from '../utils/qrProtocols';

export interface HistoryRecord {
  id: string;
  type: QRProtocolType;
  source: 'gen' | 'scan';
  label: string;
  payload: string;
  timestamp: number;
}

interface HistoryViewProps {
  items: HistoryRecord[];
  onReopen: (item: HistoryRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => void;
  onExportJson: () => void;
  onExportCsv?: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  onReopen,
  onDelete,
  onClearAll,
  onExportJson,
  onExportCsv,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');

  const filtered = items.filter((item) => {
    if (activeFilter === 'scan' && item.source !== 'scan') return false;
    if (activeFilter === 'gen' && item.source !== 'gen') return false;
    if (
      ['whatsapp', 'pix', 'wifi', 'url', 'vcard'].includes(activeFilter) &&
      item.type !== activeFilter
    ) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        item.payload.toLowerCase().includes(q) ||
        item.label.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filters = [
    { id: 'all', label: `Todos (${items.length})` },
    { id: 'gen', label: `Gerados (${items.filter((x) => x.source === 'gen').length})` },
    { id: 'scan', label: `Lidos (${items.filter((x) => x.source === 'scan').length})` },
    { id: 'whatsapp', label: 'WhatsApp' },
    { id: 'pix', label: 'PIX' },
    { id: 'vcard', label: 'Contato' },
    { id: 'wifi', label: 'Wi-Fi' },
    { id: 'url', label: 'URL' },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Histórico Local
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Registros salvos apenas no seu navegador · {items.length} código(s) armazenado(s)
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onExportJson}
            disabled={items.length === 0}
            className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Exportar JSON
          </button>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              disabled={items.length === 0}
              className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Exportar CSV
            </button>
          )}
          <button
            type="button"
            onClick={onClearAll}
            disabled={items.length === 0}
            className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-rose-600 text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Limpar Tudo
          </button>
        </div>
      </div>

      {/* Busca & Filtros */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por número, chave PIX, nome, link ou protocolo..."
            aria-label="Buscar no histórico"
            className="brutal-input w-full pl-10 pr-4 py-2.5 text-sm font-mono-tabular"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={`brutal-btn px-3 py-1.5 text-xs font-bold uppercase whitespace-nowrap ${
                activeFilter === f.id
                  ? 'bg-[#FACC15] text-[#0C0C0C]'
                  : 'bg-[var(--surface)] text-[var(--fg)]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Lista de Registros */}
      {filtered.length === 0 ? (
        <div className="brutal-card p-12 text-center space-y-2">
          <HistoryIcon className="w-10 h-10 mx-auto text-[var(--fg-muted)] opacity-60" />
          <div className="font-display text-base uppercase">Nenhum registro encontrado</div>
          <p className="text-xs text-[var(--fg-muted)]">
            Os QR Codes gerados ou escaneados ficam disponíveis aqui para reutilização rápida.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => {
            const formattedDate = new Date(item.timestamp).toLocaleString('pt-BR', {
              dateStyle: 'short',
              timeStyle: 'short',
            });
            return (
              <div
                key={item.id}
                className="brutal-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 text-xs font-mono-tabular text-[var(--fg-muted)]">
                    <span className="font-bold text-[var(--fg)] uppercase">
                      {item.source === 'scan' ? 'Leitura Scanner' : 'Gerado'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-semibold">{item.type}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formattedDate}</span>
                  </div>
                  <div className="font-bold text-sm truncate">{item.label}</div>
                  <div className="font-mono-tabular text-xs text-[var(--fg-muted)] truncate">
                    {item.payload}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(item.payload);
                      showToast('Payload copiado!', 'success');
                    }}
                    title="Copiar conteúdo"
                    aria-label={`Copiar ${item.label}`}
                    className="brutal-btn px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Copiar
                  </button>
                  <button
                    type="button"
                    onClick={() => onReopen(item)}
                    title="Reabrir no Gerador"
                    aria-label={`Reabrir ${item.label} no Gerador`}
                    className="brutal-btn px-3 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    Reabrir
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    title="Excluir item"
                    aria-label={`Excluir ${item.label}`}
                    className="brutal-btn p-2 bg-[var(--surface)] text-rose-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
