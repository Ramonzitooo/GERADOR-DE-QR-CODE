import React, { useState, useMemo } from 'react';
import {
  CreditCard,
  Download,
  Plus,
  Trash2,
  Archive,
  Users,
  Sparkles,
  Check,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  BusinessCardContact,
  buildVCard,
  buildWhatsappUrl,
  renderBusinessCardSvg,
} from '../utils/qrProtocols';
import { generateQrSvgString, ModuleStyle, EyeStyle } from '../utils/qrEngine';

interface BusinessCardStudioProps {
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
  logoDataUrl: string | null;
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
    cardTheme: 'brutalist-light',
    qrTarget: 'vcard',
  },
];

export const BusinessCardStudio: React.FC<BusinessCardStudioProps> = ({
  moduleStyle,
  eyeStyle,
  logoDataUrl,
  showToast,
}) => {
  const [contacts, setContacts] = useState<BusinessCardContact[]>(DEFAULT_TEAM);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [includeCropMarks, setIncludeCropMarks] = useState(true);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [showCsvModal, setShowCsvModal] = useState(false);

  const activeContact = contacts[selectedIndex] || contacts[0];

  const updateActiveContact = (patch: Partial<BusinessCardContact>) => {
    setContacts((prev) =>
      prev.map((c, idx) => (idx === selectedIndex ? { ...c, ...patch } : c))
    );
  };

  const applyThemeToAll = (theme: BusinessCardContact['cardTheme']) => {
    setContacts((prev) => prev.map((c) => ({ ...c, cardTheme: theme })));
    showToast('Tema aplicado a todos os cartões do lote!', 'info');
  };

  const generateCardSvgForContact = (c: BusinessCardContact): string => {
    const firstParts = (c.fullName || 'Contato').trim().split(' ');
    const firstName = firstParts[0] || '';
    const lastName = firstParts.slice(1).join(' ');

    const payload =
      c.qrTarget === 'whatsapp'
        ? buildWhatsappUrl(c.phone || '5511999998888', `Olá ${firstName}, vi seu cartão de visita!`)
        : buildVCard({
            firstName,
            lastName,
            phone: c.phone,
            email: c.email,
            org: c.company,
            title: c.jobTitle,
            url: c.website ? (c.website.startsWith('http') ? c.website : `https://${c.website}`) : '',
          });

    const qrSvg = generateQrSvgString(payload, {
      color: '#0C0C0C',
      background: '#FFFFFF',
      margin: 1,
      moduleStyle,
      eyeStyle,
      logoDataUrl,
    });

    return renderBusinessCardSvg(c, qrSvg, includeCropMarks);
  };

  const activeCardSvg = useMemo(
    () => generateCardSvgForContact(activeContact),
    [activeContact, moduleStyle, eyeStyle, logoDataUrl, includeCropMarks]
  );

  const downloadSvg = (svgStr: string, filename: string) => {
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const svgToPngBlob = (svgStr: string, width = 1135, height = 663): Promise<Blob> => {
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas 2D indisponível'));
      const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, width, height);
        URL.revokeObjectURL(url);
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error('Falha ao converter PNG'));
        }, 'image/png');
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Erro ao carregar SVG no Canvas'));
      };
      img.src = url;
    });
  };

  const handleDownloadActivePng = async () => {
    try {
      const w = includeCropMarks ? 1135 : 1063;
      const h = includeCropMarks ? 663 : 591;
      const blob = await svgToPngBlob(activeCardSvg, w, h);
      const url = URL.createObjectURL(blob);
      const slug = (activeContact.fullName || 'cartao').replace(/\W+/g, '_').toLowerCase();
      const a = document.createElement('a');
      a.href = url;
      a.download = `cartao_visita_${slug}_300dpi.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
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

      for (let i = 0; i < contacts.length; i++) {
        const c = contacts[i];
        const slug =
          (c.fullName || `membro_${i + 1}`).replace(/\W+/g, '_').toLowerCase() + `_${i + 1}`;
        const svgStr = generateCardSvgForContact(c);
        if (format === 'svg') {
          zip.file(`cartao_${slug}.svg`, svgStr);
        } else {
          const pngBlob = await svgToPngBlob(svgStr, w, h);
          zip.file(`cartao_${slug}_300dpi.png`, pngBlob);
        }
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      const a = document.createElement('a');
      a.href = url;
      a.download = `lote_cartoes_visita_${contacts.length}_${format}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(
        `Pacote ZIP com ${contacts.length} cartão(ões) em ${format.toUpperCase()} exportado!`,
        'success'
      );
    } catch {
      showToast('Erro ao gerar pacote ZIP de cartões.', 'error');
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleImportCsvRows = () => {
    const lines = csvRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) {
      showToast('Cole pelo menos uma linha com Nome;Cargo;Empresa;Telefone;Email;Site', 'warning');
      return;
    }

    const imported: BusinessCardContact[] = lines.map((line) => {
      const parts = line.split(/[;,|\t]/).map((p) => p.trim());
      return {
        fullName: parts[0] || 'Colaborador',
        jobTitle: parts[1] || 'Especialista',
        company: parts[2] || activeContact.company || 'Empresa',
        phone: parts[3] || '5511999990000',
        email: parts[4] || 'contato@empresa.com.br',
        website: parts[5] || activeContact.website || 'empresa.com.br',
        cardTheme: activeContact.cardTheme || 'brutalist-light',
        qrTarget: activeContact.qrTarget || 'vcard',
      };
    });

    setContacts(imported);
    setSelectedIndex(0);
    setShowCsvModal(false);
    setCsvRawText('');
    showToast(`${imported.length} cartões de visita carregados no lote!`, 'success');
  };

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
            className="brutal-btn px-3.5 py-2 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Users className="w-4 h-4" />
            Importar Equipe (CSV)
          </button>
          <button
            type="button"
            onClick={() => {
              const next: BusinessCardContact = {
                ...activeContact,
                fullName: `Colaborador ${contacts.length + 1}`,
              };
              setContacts((prev) => [...prev, next]);
              setSelectedIndex(contacts.length);
            }}
            className="brutal-btn px-3.5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Adicionar Cartão
          </button>
        </div>
      </div>

      {/* Modal/Drawer de Importação Rápida CSV para Equipes */}
      {showCsvModal && (
        <div className="brutal-card p-5 space-y-3 bg-[var(--surface-2)]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm uppercase">
              Importação em Lote de Cartões de Visita (Um por linha)
            </h2>
            <button
              type="button"
              onClick={() =>
                setCsvRawText(
                  'Ana Souza;Gerente Comercial;Studio Alpha;5511988881111;ana@alpha.com.br;alpha.com.br\nCarlos Mendes;Arquiteto Chefe;Studio Alpha;5511988882222;carlos@alpha.com.br;alpha.com.br\nBeatriz Lima;Consultora Financeira;Studio Alpha;5511988883333;bia@alpha.com.br;alpha.com.br'
                )
              }
              className="text-xs font-mono-tabular underline font-bold cursor-pointer"
            >
              Preencher Exemplo de Equipe (3 Cartões)
            </button>
          </div>
          <p className="text-xs text-[var(--fg-muted)] font-mono-tabular">
            Formato: Nome Completo ; Cargo ; Empresa ; Telefone ; E-mail ; Website
          </p>
          <textarea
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
              className="brutal-btn px-4 py-2 bg-[var(--surface)] text-xs font-bold uppercase"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleImportCsvRows}
              className="brutal-btn px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5"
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
            <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto p-0.5">
              {contacts.map((c, idx) => (
                <div key={idx} className="inline-flex items-center">
                  <button
                    type="button"
                    onClick={() => setSelectedIndex(idx)}
                    className={`brutal-btn px-3 py-1.5 text-xs font-bold flex items-center gap-2 ${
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
                      aria-label="Remover este cartão"
                      className="ml-1 p-1.5 text-rose-600 hover:bg-rose-100"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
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
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  value={activeContact.fullName}
                  onChange={(e) => updateActiveContact({ fullName: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm"
                  placeholder="Ex: Ramon Cavalcanti"
                />
              </div>
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  Cargo / Função
                </label>
                <input
                  type="text"
                  value={activeContact.jobTitle}
                  onChange={(e) => updateActiveContact({ jobTitle: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm"
                  placeholder="Ex: Diretor Executivo"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  Empresa / Marca
                </label>
                <input
                  type="text"
                  value={activeContact.company}
                  onChange={(e) => updateActiveContact({ company: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm"
                  placeholder="Ex: QR PRO Studio"
                />
              </div>
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  WhatsApp / Telefone
                </label>
                <input
                  type="text"
                  value={activeContact.phone}
                  onChange={(e) => updateActiveContact({ phone: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm font-mono-tabular"
                  placeholder="5511999998888"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  E-mail Corporativo
                </label>
                <input
                  type="email"
                  value={activeContact.email}
                  onChange={(e) => updateActiveContact({ email: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm"
                  placeholder="nome@empresa.com.br"
                />
              </div>
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  Website / Portfólio
                </label>
                <input
                  type="text"
                  value={activeContact.website}
                  onChange={(e) => updateActiveContact({ website: e.target.value })}
                  className="brutal-input w-full px-3 py-2 text-sm"
                  placeholder="empresa.com.br"
                />
              </div>
            </div>

            {/* Ação do QR Code no Cartão */}
            <div className="pt-2 border-t border-[var(--border-col)]/20 space-y-3">
              <div>
                <label className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                  Destino do QR Code Impresso
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateActiveContact({ qrTarget: 'vcard' })}
                    className={`brutal-btn py-2 px-3 text-xs font-bold uppercase whitespace-nowrap ${
                      activeContact.qrTarget !== 'whatsapp'
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    vCard 4.0 (Agenda)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActiveContact({ qrTarget: 'whatsapp' })}
                    className={`brutal-btn py-2 px-3 text-xs font-bold uppercase whitespace-nowrap ${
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
                  <label className="font-mono-tabular text-xs font-bold uppercase">
                    Acabamento Gráfico do Cartão
                  </label>
                  {contacts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => applyThemeToAll(activeContact.cardTheme)}
                      className="text-xs font-mono-tabular underline cursor-pointer flex items-center gap-1"
                    >
                      <Sparkles className="w-3 h-3" /> Aplicar a todos ({contacts.length})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'brutalist-light', label: 'Brutalista Claro' },
                    { id: 'executive-dark', label: 'Executivo Dark' },
                    { id: 'industrial-yellow', label: 'Industrial Safety' },
                    { id: 'emerald-studio', label: 'Emerald Studio' },
                  ].map((th) => (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() =>
                        updateActiveContact({
                          cardTheme: th.id as BusinessCardContact['cardTheme'],
                        })
                      }
                      className={`brutal-btn py-2 px-3 text-xs font-bold uppercase ${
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

              <label className="flex items-center gap-2.5 cursor-pointer pt-1">
                <input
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

            <div className="w-full bg-zinc-200 dark:bg-zinc-900 border-2 border-[var(--border-col)] p-4 flex items-center justify-center overflow-hidden">
              <div
                className="w-full max-w-[600px] shadow-lg [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                dangerouslySetInnerHTML={{ __html: activeCardSvg }}
              />
            </div>

            {/* Ações Individuais e em Lote */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  const slug = (activeContact.fullName || 'cartao')
                    .replace(/\W+/g, '_')
                    .toLowerCase();
                  downloadSvg(activeCardSvg, `cartao_visita_${slug}.svg`);
                  showToast('Vetor SVG do cartão baixado!', 'success');
                }}
                className="brutal-btn py-2.5 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                Baixar Este Cartão (SVG Vetor)
              </button>

              <button
                type="button"
                onClick={handleDownloadActivePng}
                className="brutal-btn py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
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
                className="brutal-btn flex-1 py-3 px-4 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" />
                Exportar Lote Completo ({contacts.length}) em ZIP Vetor (.SVG)
              </button>
              <button
                type="button"
                disabled={isExportingZip}
                onClick={() => handleDownloadBatchZip('png')}
                className="brutal-btn flex-1 py-3 px-4 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Archive className="w-4 h-4" />
                Exportar Lote Completo ({contacts.length}) em ZIP PNG 300 DPI
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
