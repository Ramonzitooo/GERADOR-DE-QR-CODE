import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  CreditCard,
  Download,
  Plus,
  Trash2,
  Archive,
  Users,
  Sparkles,
  Check,
  Upload,
  AlertTriangle,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  BusinessCardContact,
  buildVCard,
  buildWhatsappUrl,
  renderBusinessCardSvg,
  splitCsvLine,
  isSafeUrlScheme,
} from '../utils/qrProtocols';
import { generateQrSvgString, sanitizeSvg, ModuleStyle, EyeStyle } from '../utils/qrEngine';
import { ModalDialog } from './ModalDialog';
import { svgToPngBlob, triggerDownload, downloadSvgString } from '../lib/exportUtils';

const CARD_CONTACTS_STORAGE_KEY = 'qrpro-card-contacts';
const MAX_CSV_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_CSV_ROWS = 5000;

export interface BusinessCardStudioProps {
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
  logoDataUrl: string | null;
  incognito?: boolean;
  initialContact?: BusinessCardContact | null;
  onInitialContactConsumed?: () => void;
  showToast: (msg: string, type?: 'info' | 'success' | 'warning' | 'error') => void;
}

const DEFAULT_TEAM: BusinessCardContact[] = [
  {
    fullName: 'Ramon Cavalcanti',
    jobTitle: 'Diretor de Produto & Design',
    company: 'QR PRO Studio',
    phone: '5511999998888',
    email: 'ramon@qrpro.studio',
    website: 'qrpro.studio',
    accentColor: '#25D366',
    cardTheme: 'brutalist-light',
    qrTarget: 'vcard',
  },
];

function normalizeCardWebsite(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (!isSafeUrlScheme(trimmed)) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function loadSavedContacts(): BusinessCardContact[] {
  try {
    const raw = localStorage.getItem(CARD_CONTACTS_STORAGE_KEY);
    if (!raw) return DEFAULT_TEAM;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_TEAM;
    const valid = parsed
      .filter((item) => item && typeof item === 'object')
      .map(
        (item): BusinessCardContact => ({
          fullName: String(item.fullName || ''),
          jobTitle: String(item.jobTitle || ''),
          company: String(item.company || ''),
          phone: String(item.phone || ''),
          email: String(item.email || ''),
          website: String(item.website || ''),
          accentColor:
            typeof item.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(item.accentColor)
              ? item.accentColor
              : undefined,
          cardTheme:
            item.cardTheme === 'brutalist-light' ||
            item.cardTheme === 'executive-dark' ||
            item.cardTheme === 'industrial-yellow' ||
            item.cardTheme === 'emerald-studio'
              ? item.cardTheme
              : 'brutalist-light',
          qrTarget: item.qrTarget === 'whatsapp' ? 'whatsapp' : 'vcard',
        })
      );
    return valid.length > 0 ? valid : DEFAULT_TEAM;
  } catch {
    return DEFAULT_TEAM;
  }
}

export const BusinessCardStudio: React.FC<BusinessCardStudioProps> = ({
  moduleStyle,
  eyeStyle,
  logoDataUrl,
  incognito = false,
  initialContact = null,
  onInitialContactConsumed,
  showToast,
}) => {
  const [contacts, setContacts] = useState<BusinessCardContact[]>(() => loadSavedContacts());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [includeCropMarks, setIncludeCropMarks] = useState(true);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [pendingImportedContacts, setPendingImportedContacts] = useState<
    BusinessCardContact[] | null
  >(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  // Persiste equipe em localStorage quando não está em modo incógnito
  useEffect(() => {
    if (incognito) return;
    try {
      localStorage.setItem(CARD_CONTACTS_STORAGE_KEY, JSON.stringify(contacts));
    } catch {
      // ignore quota errors
    }
  }, [contacts, incognito]);

  // Recebe contato enviado pelo atalho vCard -> Cartão de Visita
  useEffect(() => {
    if (!initialContact) return;
    setContacts((prev) => {
      const existingIdx = prev.findIndex(
        (c) =>
          c.fullName.trim().toLowerCase() === initialContact.fullName.trim().toLowerCase() &&
          c.phone.replace(/\D/g, '') === initialContact.phone.replace(/\D/g, '')
      );
      if (existingIdx >= 0) {
        const updated = prev.map((c, idx) =>
          idx === existingIdx ? { ...c, ...initialContact } : c
        );
        setSelectedIndex(existingIdx);
        return updated;
      }
      if (
        prev.length === 1 &&
        prev[0].fullName === DEFAULT_TEAM[0].fullName &&
        prev[0].email === DEFAULT_TEAM[0].email
      ) {
        setSelectedIndex(0);
        return [{ ...prev[0], ...initialContact }];
      }
      setSelectedIndex(prev.length);
      return [...prev, initialContact];
    });
    onInitialContactConsumed?.();
  }, [initialContact, onInitialContactConsumed]);

  const activeContact = contacts[selectedIndex] || contacts[0] || DEFAULT_TEAM[0];

  const updateActiveContact = (patch: Partial<BusinessCardContact>) => {
    setContacts((prev) =>
      prev.map((c, idx) => (idx === selectedIndex ? { ...c, ...patch } : c))
    );
  };

  const applyThemeToAll = (theme: BusinessCardContact['cardTheme']) => {
    setContacts((prev) =>
      prev.map((c) => ({
        ...c,
        cardTheme: theme,
        accentColor: activeContact.accentColor,
      }))
    );
    showToast('Tema e cor de destaque aplicados a todos os cartões do lote!', 'info');
  };

  const generateCardSvgForContact = (c: BusinessCardContact): string => {
    const firstParts = (c.fullName || 'Contato').trim().split(/\s+/);
    const firstName = firstParts[0] || '';
    const lastName = firstParts.slice(1).join(' ');

    const payload =
      c.qrTarget === 'whatsapp'
        ? buildWhatsappUrl(
            c.phone || '5511999998888',
            `Olá ${firstName}, vi seu cartão de visita!`
          )
        : buildVCard({
            firstName,
            lastName,
            phone: c.phone,
            email: c.email,
            org: c.company,
            title: c.jobTitle,
            url: normalizeCardWebsite(c.website),
          });

    const qrSvg = generateQrSvgString(payload, {
      color: '#0C0C0C',
      background: '#FFFFFF',
      margin: 1,
      moduleStyle,
      eyeStyle,
      logoDataUrl,
    });

    const rawCardSvg = renderBusinessCardSvg(c, qrSvg, includeCropMarks);
    return sanitizeSvg(rawCardSvg);
  };

  const activeCardRender = useMemo((): { svg: string | null; error: string | null } => {
    try {
      const svg = generateCardSvgForContact(activeContact);
      return { svg, error: null };
    } catch (err) {
      return {
        svg: null,
        error:
          err instanceof Error
            ? `Conteúdo excede capacidade máxima do QR Code (Versão 20). Reduza o tamanho dos campos ou remova o logotipo central. (${err.message})`
            : 'Conteúdo excede capacidade máxima do QR Code, reduza os campos.',
      };
    }
  }, [activeContact, moduleStyle, eyeStyle, logoDataUrl, includeCropMarks]);

  const handleDownloadActivePng = async () => {
    if (!activeCardRender.svg) {
      showToast('Corrija os campos do cartão antes de exportar.', 'warning');
      return;
    }
    try {
      const w = includeCropMarks ? 1135 : 1063;
      const h = includeCropMarks ? 663 : 591;
      const blob = await svgToPngBlob(activeCardRender.svg, { width: w, height: h });
      const url = URL.createObjectURL(blob);
      const slug =
        (activeContact.fullName || 'cartao')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .toLowerCase() || 'cartao';
      triggerDownload(url, `cartao_visita_${slug}_300dpi.png`);
      showToast('Cartão de visita PNG (300 DPI) baixado!', 'success');
    } catch {
      showToast('Erro ao exportar PNG do cartão.', 'error');
    }
  };

  const handleDownloadBatchZip = async (format: 'svg' | 'png') => {
    if (isExportingZip || contacts.length === 0) return;
    setIsExportingZip(true);
    try {
      const zip = new JSZip();
      const w = includeCropMarks ? 1135 : 1063;
      const h = includeCropMarks ? 663 : 591;
      const usedNames = new Set<string>();
      let exportedCount = 0;

      for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i];
        const baseSlug =
          (c.fullName || `membro_${i + 1}`)
            .replace(/[^a-zA-Z0-9_-]+/g, '_')
            .replace(/^_+|_+$/g, '')
            .toLowerCase() || `membro_${i + 1}`;
        let uniqueSlug = `${baseSlug}_${i + 1}`;
        let dupCounter = 2;
        while (usedNames.has(uniqueSlug)) {
          uniqueSlug = `${baseSlug}_${i + 1}_${dupCounter++}`;
        }
        usedNames.add(uniqueSlug);

        try {
          const svgStr = generateCardSvgForContact(c);
          if (format === 'svg') {
            zip.file(`cartao_${uniqueSlug}.svg`, svgStr);
          } else {
            const pngBlob = await svgToPngBlob(svgStr, { width: w, height: h });
            zip.file(`cartao_${uniqueSlug}_300dpi.png`, pngBlob);
          }
          exportedCount++;
        } catch (err) {
          showToast(
            `Cartão "${c.fullName || i + 1}" ignorado: ${
              err instanceof Error ? err.message : 'excede capacidade'
            }`,
            'warning'
          );
        }
      }

      if (exportedCount === 0) {
        showToast('Nenhum cartão pôde ser exportado. Reduza o tamanho dos campos.', 'error');
        return;
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      triggerDownload(url, `cartoes_equipe_300dpi_${exportedCount}_${format}.zip`);
      showToast(
        `Pacote ZIP com ${exportedCount} cartão(ões) em ${format.toUpperCase()} exportado!`,
        'success'
      );
    } catch {
      showToast('Erro ao gerar pacote ZIP de cartões.', 'error');
    } finally {
      setIsExportingZip(false);
    }
  };

  const applyImportedContacts = (imported: BusinessCardContact[]) => {
    setContacts(imported);
    setSelectedIndex(0);
    setShowCsvModal(false);
    setPendingImportedContacts(null);
    setCsvRawText('');
    showToast(`${imported.length} cartões de visita carregados no lote!`, 'success');
  };

  const handleImportCsvRows = () => {
    if (new Blob([csvRawText]).size > MAX_CSV_FILE_BYTES) {
      showToast('O texto CSV excede o limite de segurança de 2 MB.', 'error');
      return;
    }

    const lines = csvRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, MAX_CSV_ROWS);

    if (lines.length === 0) {
      showToast(
        'Cole pelo menos uma linha com Nome;Cargo;Empresa;Telefone;Email;Site',
        'warning'
      );
      return;
    }

    const imported: BusinessCardContact[] = lines.map((line) => {
      const parts = splitCsvLine(line);
      return {
        fullName: parts[0] || 'Colaborador',
        jobTitle: parts[1] || 'Especialista',
        company: parts[2] || activeContact.company || 'Empresa',
        phone: parts[3] || '5511999990000',
        email: parts[4] || 'contato@empresa.com.br',
        website: parts[5] || activeContact.website || 'empresa.com.br',
        accentColor: activeContact.accentColor || '#25D366',
        cardTheme: activeContact.cardTheme || 'brutalist-light',
        qrTarget: activeContact.qrTarget || 'vcard',
      };
    });

    // Solicita confirmação antes de sobrescrever a equipe atual
    const isDefaultSingle =
      contacts.length === 1 &&
      contacts[0].fullName === DEFAULT_TEAM[0].fullName &&
      contacts[0].email === DEFAULT_TEAM[0].email;

    if (!isDefaultSingle && contacts.length > 0) {
      setPendingImportedContacts(imported);
      return;
    }

    applyImportedContacts(imported);
  };

  const handleCsvFileUpload = (file: File) => {
    if (!file) return;
    if (file.size > MAX_CSV_FILE_BYTES) {
      showToast('Arquivo excede o limite máximo de 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setCsvRawText(text);
      showToast(`Arquivo "${file.name}" carregado para pré-visualização!`, 'info');
    };
    reader.onerror = () => {
      showToast('Falha ao ler o arquivo CSV/TXT.', 'error');
    };
    reader.readAsText(file);
  };

  const defaultThemeAccent =
    activeContact.cardTheme === 'executive-dark'
      ? '#32BCAD'
      : activeContact.cardTheme === 'emerald-studio'
      ? '#34D399'
      : activeContact.cardTheme === 'industrial-yellow'
      ? '#0C0C0C'
      : '#25D366';

  return (
    <div className="space-y-6">
      {/* Cabeçalho do Estúdio de Cartões */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Estúdio de Cartões de Visita em Lote
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Crie cartões 90×50mm prontos para gráfica (300 DPI com marcas de corte e QR Code vCard
            ou WhatsApp integrado).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCsvModal((v) => !v)}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Importar Equipe (CSV)
          </button>
          <button
            type="button"
            onClick={() => {
              setContacts((prev) => {
                const next: BusinessCardContact = {
                  ...activeContact,
                  fullName: `Colaborador ${prev.length + 1}`,
                };
                setSelectedIndex(prev.length);
                return [...prev, next];
              });
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Adicionar Cartão
          </button>
        </div>
      </div>

      {/* Modal/Drawer de Importação Rápida CSV para Equipes */}
      {showCsvModal && (
        <div className="brutal-card p-5 space-y-3 bg-[var(--surface-2)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm uppercase">
              Importação em Lote de Cartões de Visita (Um por linha · Máx 2 MB)
            </h2>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
              >
                <Upload className="w-3.5 h-3.5" />
                Carregar .CSV / .TXT
              </button>
              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCsvFileUpload(file);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() =>
                  setCsvRawText(
                    'Ana Souza;Gerente Comercial;Studio Alpha;5511988881111;ana@alpha.com.br;alpha.com.br\nCarlos Mendes;Arquiteto Chefe;Studio Alpha;5511988882222;carlos@alpha.com.br;alpha.com.br\nBeatriz Lima;Consultora Financeira;Studio Alpha;5511988883333;bia@alpha.com.br;alpha.com.br'
                  )
                }
                className="min-h-[44px] px-2 text-xs font-mono-tabular underline font-bold cursor-pointer"
              >
                Preencher Exemplo de Equipe (3 Cartões)
              </button>
            </div>
          </div>
          <label
            htmlFor="card_csv_textarea"
            className="block text-xs text-[var(--fg-muted)] font-mono-tabular"
          >
            Formato: Nome Completo ; Cargo ; Empresa ; Telefone ; E-mail ; Website
          </label>
          <textarea
            id="card_csv_textarea"
            rows={4}
            value={csvRawText}
            onChange={(e) => setCsvRawText(e.target.value)}
            placeholder="Ramon Cavalcanti;Diretor Criativo;QR PRO;5511999998888;ramon@qrpro.com;qrpro.com"
            className="brutal-input w-full p-3 text-xs font-mono-tabular"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCsvModal(false)}
              className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleImportCsvRows}
              className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              Gerar {csvRawText.split(/\r?\n/).filter((x) => x.trim()).length || ''} Cartões
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Lista do Lote + Editor do Cartão Selecionado */}
        <div className="lg:col-span-5 space-y-5">
          {/* Seletor de Membros do Lote */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono-tabular text-xs font-bold uppercase">
                Lote Atual ({contacts.length} {contacts.length === 1 ? 'Cartão' : 'Cartões'})
              </span>
            </div>
            <div className="flex flex-wrap gap-2 max-h-40 overflow-y-auto p-0.5">
              {contacts.map((c, idx) => (
                <div key={`${c.fullName}_${idx}`} className="inline-flex items-center">
                  <button
                    type="button"
                    aria-pressed={idx === selectedIndex}
                    onClick={() => setSelectedIndex(idx)}
                    className={`brutal-btn min-h-[44px] px-3 py-2 text-xs font-bold flex items-center gap-2 ${
                      idx === selectedIndex
                        ? 'bg-[#FACC15] text-[#0C0C0C]'
                        : 'bg-[var(--surface)] text-[var(--fg)]'
                    }`}
                  >
                    <span className="font-mono-tabular">{String(idx + 1).padStart(2, '0')}.</span>
                    <span className="truncate max-w-[130px]">{c.fullName || 'Sem Nome'}</span>
                  </button>
                  {contacts.length > 1 && idx === selectedIndex && (
                    <button
                      type="button"
                      onClick={() => {
                        const filtered = contacts.filter((_, i) => i !== idx);
                        setContacts(filtered);
                        setSelectedIndex(Math.max(0, idx - 1));
                      }}
                      title="Remover este cartão"
                      aria-label={`Remover cartão de ${c.fullName || `Membro ${idx + 1}`}`}
                      className="brutal-btn ml-1 min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--error)] hover:bg-rose-500/10 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Formulário do Cartão Ativo */}
          <div className="brutal-card p-5 space-y-4">
            <h2 className="font-display text-sm uppercase border-b-2 border-[var(--border-col)] pb-2">
              01. Dados do Cartão #{selectedIndex + 1}
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_full_name"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Nome Completo
                </label>
                <input
                  id="card_full_name"
                  type="text"
                  value={activeContact.fullName}
                  onChange={(e) => updateActiveContact({ fullName: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="Ex: Ramon Cavalcanti"
                />
              </div>
              <div>
                <label
                  htmlFor="card_job_title"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Cargo / Função
                </label>
                <input
                  id="card_job_title"
                  type="text"
                  value={activeContact.jobTitle}
                  onChange={(e) => updateActiveContact({ jobTitle: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="Ex: Diretor Executivo"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_company"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Empresa / Marca
                </label>
                <input
                  id="card_company"
                  type="text"
                  value={activeContact.company}
                  onChange={(e) => updateActiveContact({ company: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="Ex: QR PRO Studio"
                />
              </div>
              <div>
                <label
                  htmlFor="card_phone"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  WhatsApp / Telefone
                </label>
                <input
                  id="card_phone"
                  type="text"
                  value={activeContact.phone}
                  onChange={(e) => updateActiveContact({ phone: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                  placeholder="5511999998888"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_email"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  E-mail Corporativo
                </label>
                <input
                  id="card_email"
                  type="email"
                  value={activeContact.email}
                  onChange={(e) => updateActiveContact({ email: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="nome@empresa.com.br"
                />
              </div>
              <div>
                <label
                  htmlFor="card_website"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Website / Portfólio
                </label>
                <input
                  id="card_website"
                  type="text"
                  value={activeContact.website}
                  onChange={(e) => updateActiveContact({ website: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="empresa.com.br"
                />
              </div>
            </div>

            {/* Ação do QR Code no Cartão */}
            <div className="pt-2 border-t border-[var(--border-col)]/20 space-y-3">
              <div>
                <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                  Destino do QR Code Impresso
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    aria-pressed={activeContact.qrTarget !== 'whatsapp'}
                    onClick={() => updateActiveContact({ qrTarget: 'vcard' })}
                    className={`brutal-btn min-h-[44px] py-2 px-3 text-xs font-bold uppercase whitespace-nowrap ${
                      activeContact.qrTarget !== 'whatsapp'
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    vCard 4.0 (Agenda)
                  </button>
                  <button
                    type="button"
                    aria-pressed={activeContact.qrTarget === 'whatsapp'}
                    onClick={() => updateActiveContact({ qrTarget: 'whatsapp' })}
                    className={`brutal-btn min-h-[44px] py-2 px-3 text-xs font-bold uppercase whitespace-nowrap ${
                      activeContact.qrTarget === 'whatsapp'
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    Chat WhatsApp
                  </button>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="font-mono-tabular text-xs font-bold uppercase">
                    Acabamento Gráfico do Cartão
                  </span>
                  {contacts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => applyThemeToAll(activeContact.cardTheme)}
                      className="min-h-[44px] px-2 text-xs font-mono-tabular underline cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" /> Aplicar a todos ({contacts.length})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'brutalist-light', label: 'Brutalista Claro', defaultAccent: '#25D366' },
                    { id: 'executive-dark', label: 'Executivo Dark', defaultAccent: '#32BCAD' },
                    { id: 'industrial-yellow', label: 'Industrial Safety', defaultAccent: '#0C0C0C' },
                    { id: 'emerald-studio', label: 'Emerald Studio', defaultAccent: '#34D399' },
                  ].map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      aria-pressed={activeContact.cardTheme === th.id}
                      onClick={() =>
                        updateActiveContact({
                          cardTheme: th.id as BusinessCardContact['cardTheme'],
                          accentColor: th.defaultAccent,
                        })
                      }
                      className={`brutal-btn min-h-[44px] py-2 px-3 text-xs font-bold uppercase ${
                        activeContact.cardTheme === th.id
                          ? 'bg-[#FACC15] text-[#0C0C0C]'
                          : 'bg-[var(--surface)]'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Seletor de Cor de Destaque Customizável */}
              <div>
                <label
                  htmlFor="card_accent_color"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1.5"
                >
                  Cor de Destaque (Acento Gráfico)
                </label>
                <div className="brutal-input p-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input
                      id="card_accent_color"
                      type="color"
                      value={activeContact.accentColor || defaultThemeAccent}
                      onChange={(e) => updateActiveContact({ accentColor: e.target.value })}
                      aria-label="Cor de destaque do cartão de visita"
                      className="w-9 h-9 border border-[var(--border-col)] cursor-pointer bg-transparent"
                    />
                    <div className="text-xs font-mono-tabular">
                      <div className="font-bold uppercase">
                        {(activeContact.accentColor || defaultThemeAccent).toUpperCase()}
                      </div>
                      <div className="text-[var(--fg-muted)]">Faixa Superior e Botão CTA</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {['#25D366', '#32BCAD', '#00CFFF', '#FACC15', '#A78BFA', '#F43F5E'].map(
                      (col) => (
                        <button
                          key={col}
                          type="button"
                          onClick={() => updateActiveContact({ accentColor: col })}
                          aria-label={`Usar cor de destaque ${col}`}
                          style={{ backgroundColor: col }}
                          className="w-6 h-6 border border-[#0C0C0C] cursor-pointer"
                        />
                      )
                    )}
                  </div>
                </div>
              </div>

              <label
                htmlFor="card_crop_marks"
                className="flex items-center gap-2.5 cursor-pointer pt-1 min-h-[44px]"
              >
                <input
                  id="card_crop_marks"
                  type="checkbox"
                  checked={includeCropMarks}
                  onChange={(e) => setIncludeCropMarks(e.target.checked)}
                  className="w-4 h-4 accent-[#25D366]"
                />
                <span className="font-mono-tabular text-xs font-bold uppercase">
                  Incluir Sangria e Marcas de Corte Gráfica (90×50mm)
                </span>
              </label>
            </div>
          </div>
        </div>

        {/* Coluna Direita: Prova Digital do Cartão 90x50mm e Exportação */}
        <div className="lg:col-span-7 space-y-5">
          <div className="brutal-card p-5 space-y-4">
            <div className="flex items-center justify-between border-b-2 border-[var(--border-col)] pb-2">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4" />
                <span className="font-mono-tabular text-xs font-bold uppercase">
                  Prova Digital de Impressão · 90×50mm (300 DPI)
                </span>
              </div>
              <span className="font-mono-tabular text-xs text-[var(--fg-muted)]">
                Cartão {selectedIndex + 1} de {contacts.length}
              </span>
            </div>

            <div className="w-full bg-zinc-200 dark:bg-zinc-900 border-2 border-[var(--border-col)] p-4 flex items-center justify-center overflow-hidden min-h-[260px]">
              {activeCardRender.error ? (
                <div
                  role="alert"
                  className="brutal-card max-w-md p-4 bg-[var(--surface)] border-2 border-[var(--error)] space-y-2 text-center"
                >
                  <AlertTriangle className="w-8 h-8 mx-auto text-[var(--error)]" />
                  <div className="font-display text-sm uppercase text-[var(--error)]">
                    Capacidade do QR Code Excedida
                  </div>
                  <p className="text-xs font-mono-tabular text-[var(--fg)] leading-relaxed">
                    {activeCardRender.error}
                  </p>
                </div>
              ) : (
                activeCardRender.svg && (
                  <div
                    className="w-full max-w-[600px] shadow-lg [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                    dangerouslySetInnerHTML={{ __html: activeCardRender.svg }}
                  />
                )
              )}
            </div>

            {/* Ações Individuais e em Lote */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                disabled={!activeCardRender.svg}
                onClick={() => {
                  if (!activeCardRender.svg) return;
                  const slug =
                    (activeContact.fullName || 'cartao')
                      .replace(/[^a-zA-Z0-9_-]+/g, '_')
                      .replace(/^_+|_+$/g, '')
                      .toLowerCase() || 'cartao';
                  downloadSvgString(activeCardRender.svg, `cartao_visita_${slug}.svg`);
                  showToast('Vetor SVG do cartão baixado!', 'success');
                }}
                className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Baixar Este Cartão (SVG Vetor)
              </button>

              <button
                type="button"
                disabled={!activeCardRender.svg}
                onClick={handleDownloadActivePng}
                className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Baixar Este Cartão (PNG 300 DPI)
              </button>
            </div>

            <div className="pt-3 border-t-2 border-[var(--border-col)] flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={isExportingZip}
                onClick={() => handleDownloadBatchZip('svg')}
                className="brutal-btn min-h-[44px] flex-1 py-3 px-4 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" />
                Exportar Lote Completo ({contacts.length}) em ZIP Vetor (.SVG)
              </button>
              <button
                type="button"
                disabled={isExportingZip}
                onClick={() => handleDownloadBatchZip('png')}
                className="brutal-btn min-h-[44px] flex-1 py-3 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" />
                Exportar Lote Completo ({contacts.length}) em ZIP PNG 300 DPI
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Confirmação ao Sobrescrever Equipe no Import CSV */}
      <ModalDialog
        isOpen={pendingImportedContacts !== null}
        onClose={() => setPendingImportedContacts(null)}
        titleId="confirmCsvOverwriteTitle"
        title="Substituir Equipe Atual?"
        role="alertdialog"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-[#FACC15] text-[#0C0C0C] border-2 border-[var(--border-col)] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Você possui <strong>{contacts.length}</strong> cartão(ões) no lote atual. Deseja
            substituir toda a lista pelos <strong>{pendingImportedContacts?.length || 0}</strong>{' '}
            novo(s) contato(s) ou adicioná-los ao lote existente?
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setPendingImportedContacts(null)}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingImportedContacts) return;
              applyImportedContacts([...contacts, ...pendingImportedContacts]);
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
          >
            Adicionar ao Lote
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingImportedContacts) return;
              applyImportedContacts(pendingImportedContacts);
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Substituir Equipe
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
