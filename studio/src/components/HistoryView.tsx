import React, { useState, useMemo } from 'react';
import {
  Search,
  Copy,
  Edit3,
  Trash2,
  Download,
  History as HistoryIcon,
  AlertTriangle,
  Star,
  ImageDown,
} from 'lucide-react';
import { QRProtocolType } from '../utils/qrProtocols';
import { ModalDialog } from './ModalDialog';
import { copyTextSafe } from '../lib/exportUtils';

export interface HistoryRecord {
  id: string;
  type: QRProtocolType;
  source: 'gen' | 'scan';
  label: string;
  payload: string;
  timestamp: number;
  pinned?: boolean;
}

interface HistoryViewProps {
  items: HistoryRecord[];
  onReopen: (item: HistoryRecord) => void;
  onTogglePin: (id: string) => void;
  onDownloadPng: (item: HistoryRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: (keepPinned?: boolean) => void;
  onExportJson: () => void;
  onExportCsv?: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const PROTOCOL_HUMAN_NAMES: Record<QRProtocolType, string> = {
  whatsapp: 'WhatsApp',
  url: 'Site / Link',
  pix: 'PIX',
  wifi: 'Wi-Fi',
  vcard: 'Contato',
  event: 'Evento',
  email: 'E-mail',
  sms: 'SMS',
  tel: 'Telefone',
  geo: 'Local / Mapa',
  text: 'Texto',
};

export const HistoryView: React.FC<HistoryViewProps> = ({
  items,
  onReopen,
  onTogglePin,
  onDownloadPng,
  onDelete,
  onClearAll,
  onExportJson,
  onExportCsv,
  showToast,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [showConfirmClearModal, setShowConfirmClearModal] = useState(false);
  const [keepPinnedOnClear, setKeepPinnedOnClear] = useState(true);

  const pinnedCount = useMemo(() => items.filter((x) => Boolean(x.pinned)).length, [items]);

  const sortedAndFiltered = useMemo(() => {
    const matching = items.filter((item) => {
      if (activeFilter === 'pinned' && !item.pinned) return false;
      if (activeFilter === 'scan' && item.source !== 'scan') return false;
      if (activeFilter === 'gen' && item.source !== 'gen') return false;
      if (
        ['whatsapp', 'pix', 'wifi', 'url', 'vcard', 'event'].includes(activeFilter) &&
        item.type !== activeFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          String(item.payload || '').toLowerCase().includes(q) ||
          String(item.label || '').toLowerCase().includes(q) ||
          String(item.type || '').toLowerCase().includes(q) ||
          String(PROTOCOL_HUMAN_NAMES[item.type] || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...matching].sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return Number(b.timestamp || 0) - Number(a.timestamp || 0);
    });
  }, [items, activeFilter, searchQuery]);

  const filters = [
    { id: 'all', label: `Todos (${items.length})` },
    { id: 'pinned', label: `★ Fixados (${pinnedCount})` },
    { id: 'gen', label: `Criados (${items.filter((x) => x.source === 'gen').length})` },
    { id: 'scan', label: `Escaneados (${items.filter((x) => x.source === 'scan').length})` },
    { id: 'whatsapp', label: 'WhatsApp' },
    { id: 'pix', label: 'PIX' },
    { id: 'vcard', label: 'Contato' },
    { id: 'event', label: 'Evento' },
    { id: 'wifi', label: 'Wi-Fi' },
    { id: 'url', label: 'Site / Link' },
  ];

  const handleCopyPayload = async (payload: string) => {
    const ok = await copyTextSafe(payload);
    if (ok) {
      showToast('Código copiado para a área de transferência.', 'success');
    } else {
      showToast('Não foi possível copiar automaticamente neste navegador.', 'warning');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Histórico e Favoritos
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Salvo apenas neste navegador · {items.length} código(s) registrado(s)
            {pinnedCount > 0 ? ` · ${pinnedCount} fixado(s) no topo` : ''}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onExportJson}
            disabled={items.length === 0}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Backup .JSON
          </button>
          {onExportCsv && (
            <button
              type="button"
              onClick={onExportCsv}
              disabled={items.length === 0}
              className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Planilha .CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setKeepPinnedOnClear(pinnedCount > 0);
              setShowConfirmClearModal(true);
            }}
            disabled={items.length === 0}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-[var(--error)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Trash2 className="w-4 h-4" />
            Limpar Histórico
          </button>
        </div>
      </div>

      {/* Busca & Filtros */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--fg-muted)]" />
          <label htmlFor="history_search_input" className="sr-only">
            Buscar códigos no histórico
          </label>
          <input
            id="history_search_input"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por nome, chave PIX, telefone, evento, rede Wi-Fi ou link..."
            aria-label="Buscar códigos no histórico"
            className="brutal-input w-full min-h-[44px] pl-10 pr-4 py-2.5 text-sm font-mono-tabular"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Filtros do histórico">
          {filters.map((f) => {
            const isActive = activeFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(f.id)}
                className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase whitespace-nowrap ${
                  isActive
                    ? 'bg-[#FACC15] text-[#0C0C0C]'
                    : 'bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Lista de Registros */}
      {sortedAndFiltered.length === 0 ? (
        <div className="brutal-card p-10 sm:p-12 text-center space-y-2">
          <HistoryIcon className="w-10 h-10 mx-auto text-[var(--fg-muted)] opacity-60" />
          <div className="font-display text-base uppercase">
            {items.length === 0
              ? 'Seu histórico ainda está vazio'
              : 'Nenhum código corresponde a este filtro'}
          </div>
          <p className="text-xs text-[var(--fg-muted)] max-w-md mx-auto leading-relaxed">
            {items.length === 0
              ? 'Os QR Codes que você baixar, copiar ou escanear aparecerão aqui. Fixe com estrela os mais usados (como seu PIX ou Wi-Fi) para tê-los sempre à mão.'
              : 'Tente limpar o campo de busca ou selecionar o filtro "Todos".'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {sortedAndFiltered.map((item) => {
            const ts = Number(item.timestamp);
            const formattedDate = Number.isFinite(ts)
              ? new Date(ts).toLocaleString('pt-BR', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                })
              : 'Data indisponível';
            const isPinned = Boolean(item.pinned);

            return (
              <div
                key={item.id}
                className={`brutal-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                  isPinned ? 'border-l-8 border-l-[#FACC15]' : ''
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono-tabular text-[var(--fg-muted)]">
                    {isPinned && (
                      <span className="px-1.5 py-0.5 bg-[#FACC15] text-[#0C0C0C] border border-[#0C0C0C] font-extrabold uppercase text-[10px]">
                        ★ Fixado
                      </span>
                    )}
                    <span className="font-bold text-[var(--fg)] uppercase">
                      {item.source === 'scan' ? 'Escaneado' : 'Criado'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="uppercase font-semibold">
                      {PROTOCOL_HUMAN_NAMES[item.type] || item.type}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formattedDate}</span>
                  </div>
                  <div className="font-bold text-sm truncate" title={item.label}>
                    {item.label}
                  </div>
                  <div
                    className="font-mono-tabular text-xs text-[var(--fg-muted)] truncate"
                    title={item.payload}
                  >
                    {item.payload}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    aria-pressed={isPinned}
                    onClick={() => onTogglePin(item.id)}
                    title={
                      isPinned
                        ? 'Remover dos favoritos fixados'
                        : 'Fixar no topo (protege contra descarte automático)'
                    }
                    aria-label={
                      isPinned
                        ? `Desafixar ${item.label}`
                        : `Fixar ${item.label} no topo do histórico`
                    }
                    className={`brutal-btn min-w-[44px] min-h-[44px] p-2.5 flex items-center justify-center ${
                      isPinned
                        ? 'bg-[#FACC15] text-[#0C0C0C]'
                        : 'bg-[var(--surface)] text-[var(--fg)]'
                    }`}
                  >
                    <Star className={`w-4 h-4 ${isPinned ? 'fill-current' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDownloadPng(item)}
                    title="Baixar imagem PNG em alta definição"
                    aria-label={`Baixar PNG de ${item.label}`}
                    className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
                  >
                    <ImageDown className="w-3.5 h-3.5 shrink-0" />
                    Baixar PNG
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopyPayload(item.payload)}
                    title="Copiar conteúdo do código"
                    aria-label={`Copiar código de ${item.label}`}
                    className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5 shrink-0" />
                    Copiar
                  </button>

                  <button
                    type="button"
                    onClick={() => onReopen(item)}
                    title="Carregar dados no Gerador para editar ou personalizar"
                    aria-label={`Editar ${item.label} no Gerador`}
                    className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5 shrink-0" />
                    Editar
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(item.id)}
                    title="Excluir item do histórico"
                    aria-label={`Excluir ${item.label}`}
                    className="brutal-btn min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--error)] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Confirmação de Limpeza */}
      <ModalDialog
        isOpen={showConfirmClearModal}
        onClose={() => setShowConfirmClearModal(false)}
        titleId="confirmClearHistoryTitle"
        title="Apagar Histórico Local?"
        role="alertdialog"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-[var(--error)] text-white border-2 border-[var(--border-col)] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            {pinnedCount > 0 && keepPinnedOnClear ? (
              <>
                Serão apagados os <strong>{items.length - pinnedCount}</strong> registro(s) comuns
                deste navegador, mantendo seus <strong>{pinnedCount}</strong> código(s) fixado(s) com
                estrela.
              </>
            ) : (
              <>
                Esta ação apagará permanentemente todos os <strong>{items.length}</strong>{' '}
                registro(s) de QR Codes salvos neste navegador. Esta operação não pode ser desfeita.
              </>
            )}
          </p>
        </div>

        {pinnedCount > 0 && (
          <label
            htmlFor="keep_pinned_checkbox"
            className="flex items-center gap-2.5 cursor-pointer p-2.5 bg-[var(--surface-2)] border border-[var(--border-col)] min-h-[44px]"
          >
            <input
              id="keep_pinned_checkbox"
              type="checkbox"
              checked={keepPinnedOnClear}
              onChange={(e) => setKeepPinnedOnClear(e.target.checked)}
              className="w-4 h-4 accent-[#25D366]"
            />
            <span className="font-mono-tabular text-xs font-bold">
              Manter meus {pinnedCount} código(s) fixado(s) com estrela (★)
            </span>
          </label>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => setShowConfirmClearModal(false)}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              setShowConfirmClearModal(false);
              onClearAll(pinnedCount > 0 && keepPinnedOnClear);
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--error)] text-white text-xs font-bold uppercase flex items-center gap-1.5"
          >
            <Trash2 className="w-4 h-4" />
            Confirmar Exclusão
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
