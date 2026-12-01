import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  CreditCard,
  Download,
  Plus,
  Copy,
  Trash2,
  Archive,
  Users,
  Sparkles,
  Check,
  Upload,
  AlertTriangle,
  Printer,
  FileSpreadsheet,
  Info,
  Layers,
} from 'lucide-react';
import JSZip from 'jszip';
import {
  BusinessCardContact,
  buildVCard,
  buildWhatsappUrl,
  buildPix,
  detectPixKey,
  renderBusinessCardSvg,
  renderBusinessCardBackSvg,
  formatPhone,
  isSafeUrlScheme,
  sanitizeCsvCell,
} from '../utils/qrProtocols';
import { generateQrSvgString, sanitizeSvg, ModuleStyle, EyeStyle } from '../utils/qrEngine';
import { ModalDialog } from './ModalDialog';
import { svgToPngBlob, triggerDownload, downloadSvgString } from '../lib/exportUtils';
import { disambiguateSvgIds } from '../lib/labelSheetUtils';

const CARD_CONTACTS_STORAGE_KEY = 'qrpro-card-contacts';
const MAX_CSV_FILE_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_CSV_ROWS = 5000;

export interface BusinessCardStudioProps {
  moduleStyle: ModuleStyle;
  eyeStyle: EyeStyle;
  logoDataUrl: string | null;
  eyeColor?: string;
  gradientEnabled?: boolean;
  gradientColor2?: string;
  gradientAngle?: number;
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
    tagline: 'Design, engenharia e QR Codes prontos para gráfica.',
    pixKey: '',
  },
];

function normalizeCardWebsite(rawUrl: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (!isSafeUrlScheme(trimmed)) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function escapeHtmlText(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function namespaceSvgIds(svg: string, prefix: string): string {
  return disambiguateSvgIds(svg, prefix);
}

/**
 * Faz o parse de uma linha CSV preservando colunas vazias (ex: Nome;;Empresa;Telefone;;Site)
 * e respeitando campos entre aspas com separador ';', '\t' ou ','.
 */
function parseStructuredCsvRow(line: string): string[] {
  const separator = line.includes(';') ? ';' : line.includes('\t') ? '\t' : ',';
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === separator && !inQuotes) {
      cells.push(current.trim().replace(/^'+/, (m) => (m.length === 1 ? '' : m.slice(1))));
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim().replace(/^'+/, (m) => (m.length === 1 ? '' : m.slice(1))));
  return cells;
}

function isLikelyCsvHeaderRow(cells: string[]): boolean {
  if (cells.length < 2) return false;
  const c0 = (cells[0] || '').toLowerCase();
  const c1 = (cells[1] || '').toLowerCase();
  const c2 = (cells[2] || '').toLowerCase();
  const matchesNameHeader = /^(nome|nome completo|colaborador|membro|full\s*name|name)$/.test(c0);
  const matchesSecondHeader = /(cargo|fun[cç][aã]o|role|title|empresa|company)/.test(`${c1} ${c2}`);
  return matchesNameHeader && matchesSecondHeader;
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
          qrTarget:
            item.qrTarget === 'whatsapp' ||
            item.qrTarget === 'website' ||
            item.qrTarget === 'pix'
              ? item.qrTarget
              : 'vcard',
          tagline: typeof item.tagline === 'string' ? item.tagline : '',
          pixKey: typeof item.pixKey === 'string' ? item.pixKey : '',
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
  eyeColor,
  gradientEnabled = false,
  gradientColor2,
  gradientAngle,
  incognito = false,
  initialContact = null,
  onInitialContactConsumed,
  showToast,
}) => {
  const [contacts, setContacts] = useState<BusinessCardContact[]>(() => loadSavedContacts());
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [activeSide, setActiveSide] = useState<'front' | 'back'>('front');
  const [includeCropMarks, setIncludeCropMarks] = useState(true);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [csvRawText, setCsvRawText] = useState('');
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [pendingImportedContacts, setPendingImportedContacts] = useState<
    BusinessCardContact[] | null
  >(null);

  // Estado da Folha de Impressão A4 (Grade 2×5 · 10 cartões 90×50mm)
  const [showA4Modal, setShowA4Modal] = useState(false);
  const [a4FillMode, setA4FillMode] = useState<'single-10' | 'team-batch'>('single-10');
  const [a4ShowCropTicks, setA4ShowCropTicks] = useState(true);
  const [a4IncludeMirroredBack, setA4IncludeMirroredBack] = useState(false);

  const csvFileInputRef = useRef<HTMLInputElement | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);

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

  const handleDuplicateContact = (sourceIdx: number) => {
    const source = contacts[sourceIdx] || activeContact;
    const baseName = (source.fullName || 'Colaborador').replace(/\s*\(Cópia(?:\s+\d+)?\)$/i, '').trim();
    const cloned: BusinessCardContact = {
      ...source,
      fullName: `${baseName} (Cópia)`,
    };
    const nextIdx = Math.min(contacts.length, sourceIdx + 1);
    setContacts((prev) => [
      ...prev.slice(0, nextIdx),
      cloned,
      ...prev.slice(nextIdx),
    ]);
    setSelectedIndex(nextIdx);
    showToast(
      'Membro duplicado! Mantivemos empresa, cargo, site e estilo — atualize nome, telefone e e-mail.',
      'success'
    );
    window.setTimeout(() => {
      fullNameInputRef.current?.focus();
      fullNameInputRef.current?.select();
    }, 40);
  };

  const handleDownloadCsvTemplate = () => {
    const companySample = activeContact.company?.trim() || 'QR PRO Studio';
    const websiteSample =
      activeContact.website?.trim().replace(/^https?:\/\//i, '') || 'qrpro.studio';

    const header = [
      'Nome Completo',
      'Cargo',
      'Empresa',
      'Telefone com DDD',
      'E-mail',
      'Website',
    ]
      .map(sanitizeCsvCell)
      .join(';');

    const sampleRows = [
      [
        'Ana Beatriz Souza',
        'Gerente Comercial',
        companySample,
        '5511988881111',
        `ana@${websiteSample}`,
        websiteSample,
      ],
      [
        'Carlos Eduardo Mendes',
        'Coordenador de Projetos',
        companySample,
        '5511988882222',
        `carlos@${websiteSample}`,
        websiteSample,
      ],
      [
        'Mariana Costa',
        'Especialista de Atendimento',
        companySample,
        '5511988883333',
        `mariana@${websiteSample}`,
        websiteSample,
      ],
    ].map((row) => row.map(sanitizeCsvCell).join(';'));

    const csvContent = '\uFEFF' + [header, ...sampleRows].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    triggerDownload(URL.createObjectURL(blob), 'modelo_equipe_cartoes_qrpro.csv');
    showToast(
      'Planilha modelo (.CSV) baixada! Preencha no Excel ou Planilhas Google e importe aqui.',
      'success'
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
    showToast(
      `Acabamento gráfico e cor de destaque aplicados aos ${contacts.length} cartões da equipe!`,
      'info'
    );
  };

  const buildCardQrPayload = (c: BusinessCardContact): string => {
    const firstParts = (c.fullName || 'Contato').trim().split(/\s+/);
    const firstName = firstParts[0] || '';
    const lastName = firstParts.slice(1).join(' ');

    if (c.qrTarget === 'whatsapp') {
      return buildWhatsappUrl(
        c.phone || '5511999998888',
        `Olá ${firstName}, vi seu cartão de visita!`
      );
    }
    if (c.qrTarget === 'website') {
      return normalizeCardWebsite(c.website) || 'https://qrpro.studio';
    }
    if (c.qrTarget === 'pix') {
      const effectiveKey =
        (c.pixKey || '').trim() ||
        (c.email || '').trim() ||
        (c.phone || '').trim() ||
        'pix@qrpro.studio';
      return buildPix({
        key: effectiveKey,
        name: c.fullName || c.company || 'BENEFICIARIO',
        city: 'BRASIL',
      });
    }
    return buildVCard({
      firstName,
      lastName,
      phone: c.phone,
      email: c.email,
      org: c.company,
      title: c.jobTitle,
      url: normalizeCardWebsite(c.website),
    });
  };

  const generateCardSvgForContact = (
    c: BusinessCardContact,
    withCropMarks = includeCropMarks,
    side: 'front' | 'back' = 'front'
  ): string => {
    const payload = buildCardQrPayload(c);

    const qrSvg = generateQrSvgString(payload, {
      color: '#0C0C0C',
      background: '#FFFFFF',
      margin: 1,
      moduleStyle,
      eyeStyle,
      logoDataUrl,
      ...(eyeColor ? { eyeColor } : {}),
      ...(gradientEnabled ? { gradientEnabled, gradientColor2, gradientAngle } : {}),
    });

    const rawCardSvg =
      side === 'back'
        ? renderBusinessCardBackSvg(c, qrSvg, withCropMarks)
        : renderBusinessCardSvg(c, qrSvg, withCropMarks);
    return sanitizeSvg(rawCardSvg);
  };

  const activeCardRender = useMemo((): {
    frontSvg: string | null;
    backSvg: string | null;
    svg: string | null;
    error: string | null;
  } => {
    try {
      const frontSvg = generateCardSvgForContact(activeContact, includeCropMarks, 'front');
      const backSvg = generateCardSvgForContact(activeContact, includeCropMarks, 'back');
      return {
        frontSvg,
        backSvg,
        svg: activeSide === 'back' ? backSvg : frontSvg,
        error: null,
      };
    } catch (err) {
      return {
        frontSvg: null,
        backSvg: null,
        svg: null,
        error:
          err instanceof Error
            ? `Os dados deste cartão ultrapassam o limite físico do QR Code (Versão 20). Abrevie textos muito longos ou remova o logotipo central. (${err.message})`
            : 'Os dados ultrapassam a capacidade máxima do QR Code. Abrevie os campos.',
      };
    }
  }, [
    activeContact,
    activeSide,
    moduleStyle,
    eyeStyle,
    logoDataUrl,
    eyeColor,
    gradientEnabled,
    gradientColor2,
    gradientAngle,
    includeCropMarks,
  ]);

  const activePixKeyStatus = useMemo(() => {
    if (activeContact.qrTarget !== 'pix') return null;
    const rawKey = (activeContact.pixKey || '').trim();
    if (!rawKey) return { type: 'Vazia' as const, valid: false };
    return detectPixKey(rawKey);
  }, [activeContact.qrTarget, activeContact.pixKey]);

  // Validações amigáveis e não-bloqueantes para orientar o preenchimento antes da impressão
  const fieldWarnings = useMemo(() => {
    const warnings: {
      name?: string;
      phone?: string;
      email?: string;
      website?: string;
      pixKey?: string;
    } = {};

    if (!activeContact.fullName.trim()) {
      warnings.name = 'Informe o nome que aparecerá em destaque na frente do cartão.';
    }

    const phoneDigits = (activeContact.phone || '').replace(/\D/g, '');
    if (activeContact.qrTarget === 'whatsapp' && phoneDigits.length < 8) {
      warnings.phone =
        'Para abrir conversa no WhatsApp, informe o DDD + número (ex: 5511999998888).';
    } else if (activeContact.phone.trim() && phoneDigits.length < 8) {
      warnings.phone = 'Número curto — inclua o DDD para facilitar a discagem.';
    }

    if (
      activeContact.email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(activeContact.email.trim())
    ) {
      warnings.email = 'Verifique o formato do e-mail (ex: nome@empresa.com.br).';
    }

    if (activeContact.website.trim() && !isSafeUrlScheme(activeContact.website.trim())) {
      warnings.website =
        'Protocolo bloqueado por segurança. Use apenas o domínio (ex: empresa.com.br) ou https://.';
    } else if (activeContact.qrTarget === 'website' && !activeContact.website.trim()) {
      warnings.website = 'Informe o site ou portfólio que será aberto ao escanear o QR Code.';
    }

    if (activeContact.qrTarget === 'pix') {
      const rawKey = (activeContact.pixKey || '').trim();
      if (!rawKey) {
        warnings.pixKey =
          'Informe sua chave PIX (CPF, CNPJ, e-mail, celular ou chave aleatória).';
      } else {
        const detected = detectPixKey(rawKey);
        if (!detected.valid) {
          warnings.pixKey =
            'Chave PIX não reconhecida. Confira CPF/CNPJ, e-mail, celular com DDD ou UUID.';
        }
      }
    }

    return warnings;
  }, [activeContact]);

  // Contagem em tempo real das linhas válidas no painel CSV (descontando cabeçalho automático)
  const parsedCsvPreviewCount = useMemo(() => {
    const rawLines = csvRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, MAX_CSV_ROWS + 1);
    if (rawLines.length === 0) return 0;
    const firstCells = parseStructuredCsvRow(rawLines[0]);
    const dataLines = isLikelyCsvHeaderRow(firstCells) ? rawLines.slice(1) : rawLines;
    return Math.min(dataLines.length, MAX_CSV_ROWS);
  }, [csvRawText]);

  // Prepara as páginas A4 (até 10 cartões 90×50mm por folha A4 em grade 2×5) quando o modal está aberto
  const a4PagesRender = useMemo(() => {
    if (!showA4Modal) {
      return {
        pages: [] as { side: 'front' | 'back'; slots: Array<{ name: string; svg: string } | null> }[],
        frontPageCount: 0,
        skipped: 0,
      };
    }

    const targetList: BusinessCardContact[] =
      a4FillMode === 'single-10'
        ? Array.from({ length: 10 }, () => activeContact)
        : contacts;

    // Cacheia SVG por referência/conteúdo para renderizar 10 cópias idênticas instantaneamente
    const frontCache = new Map<string, string>();
    const backCache = new Map<string, string>();
    const renderedCards: { name: string; frontSvg: string; backSvg: string }[] = [];
    let skipped = 0;

    for (const c of targetList) {
      const cacheKey = JSON.stringify([
        c,
        moduleStyle,
        eyeStyle,
        logoDataUrl,
        eyeColor,
        gradientEnabled,
        gradientColor2,
        gradientAngle,
      ]);
      const cachedFront = frontCache.get(cacheKey);
      const cachedBack = backCache.get(cacheKey);
      if (cachedFront && cachedBack) {
        renderedCards.push({
          name: c.fullName || 'Cartão',
          frontSvg: cachedFront,
          backSvg: cachedBack,
        });
        continue;
      }
      try {
        // Na folha A4 2×5 usamos corte exato 90×50mm (includeCropMarks = false) + marcas finas externas na grade
        const trimFront = generateCardSvgForContact(c, false, 'front');
        const trimBack = a4IncludeMirroredBack
          ? generateCardSvgForContact(c, false, 'back')
          : trimFront;
        frontCache.set(cacheKey, trimFront);
        backCache.set(cacheKey, trimBack);
        renderedCards.push({
          name: c.fullName || 'Cartão',
          frontSvg: trimFront,
          backSvg: trimBack,
        });
      } catch {
        skipped++;
      }
    }

    const pages: {
      side: 'front' | 'back';
      slots: Array<{ name: string; svg: string } | null>;
    }[] = [];
    let frontPageCount = 0;

    for (let i = 0; i < renderedCards.length; i += 10) {
      const chunk = renderedCards.slice(i, i + 10);
      frontPageCount++;
      pages.push({
        side: 'front',
        slots: chunk.map((card) => ({ name: card.name, svg: card.frontSvg })),
      });

      if (a4IncludeMirroredBack) {
        // Espelha as colunas (esquerda <-> direita) em cada linha da grade 2×5
        // para alinhamento exato na impressão frente e verso (virar na borda longa).
        const mirroredSlots: Array<{ name: string; svg: string } | null> = [];
        const rowCount = Math.ceil(chunk.length / 2);
        for (let r = 0; r < rowCount; r++) {
          const leftCard = chunk[r * 2] || null;
          const rightCard = chunk[r * 2 + 1] || null;
          mirroredSlots.push(rightCard ? { name: rightCard.name, svg: rightCard.backSvg } : null);
          mirroredSlots.push(leftCard ? { name: leftCard.name, svg: leftCard.backSvg } : null);
        }
        pages.push({
          side: 'back',
          slots: mirroredSlots,
        });
      }
    }

    return { pages, frontPageCount, skipped };
  }, [
    showA4Modal,
    a4FillMode,
    a4IncludeMirroredBack,
    activeContact,
    contacts,
    moduleStyle,
    eyeStyle,
    logoDataUrl,
    eyeColor,
    gradientEnabled,
    gradientColor2,
    gradientAngle,
  ]);

  const handlePrintA4Sheet = () => {
    if (a4PagesRender.pages.length === 0) {
      showToast('Corrija os dados do cartão antes de gerar a folha A4 para impressão.', 'warning');
      return;
    }

    const totalCards = a4PagesRender.pages
      .filter((p) => p.side === 'front')
      .reduce((acc, p) => acc + p.slots.filter(Boolean).length, 0);
    const cropTicksCss = a4ShowCropTicks
      ? `
        .a4-card-slot::before,
        .a4-card-slot::after,
        .a4-card-ticks::before,
        .a4-card-ticks::after {
          content: '';
          position: absolute;
          width: 2.5mm;
          height: 2.5mm;
          pointer-events: none;
        }
        .a4-card-slot::before {
          top: -1.4mm;
          left: -1.4mm;
          border-top: 0.25mm solid #525252;
          border-left: 0.25mm solid #525252;
        }
        .a4-card-slot::after {
          top: -1.4mm;
          right: -1.4mm;
          border-top: 0.25mm solid #525252;
          border-right: 0.25mm solid #525252;
        }
        .a4-card-ticks::before {
          bottom: -1.4mm;
          left: -1.4mm;
          border-bottom: 0.25mm solid #525252;
          border-left: 0.25mm solid #525252;
        }
        .a4-card-ticks::after {
          bottom: -1.4mm;
          right: -1.4mm;
          border-bottom: 0.25mm solid #525252;
          border-right: 0.25mm solid #525252;
        }
      `
      : '';

    const pagesHtml = a4PagesRender.pages
      .map((page, pageIdx) => {
        const cardsHtml = page.slots
          .map((card, cardIdx) =>
            card
              ? `
              <div class="a4-card-slot">
                <div class="a4-card-ticks"></div>
                ${namespaceSvgIds(card.svg, `print-p${pageIdx}-c${cardIdx}`)}
              </div>
            `
              : `<div class="a4-card-slot a4-card-slot-empty" aria-hidden="true"></div>`
          )
          .join('');

        const sideTag =
          page.side === 'back' ? 'VERSO ESPELHADO (DUPLEX BORDA LONGA)' : 'FRENTE';

        return `
          <section class="a4-sheet" aria-label="Folha A4 ${pageIdx + 1} (${sideTag})">
            <div class="a4-grid">
              ${cardsHtml}
            </div>
            <footer class="a4-sheet-footer">
              QR PRO Studio · ${sideTag} · Grade 2×5 em escala real 90mm × 50mm · Folha ${pageIdx + 1} de ${
          a4PagesRender.pages.length
        } (${totalCards} ${totalCards === 1 ? 'cartão' : 'cartões'}) · Imprimir em Escala 100% (Tamanho Real)
            </footer>
          </section>
        `;
      })
      .join('');

    const sharedStyles = `
      @page {
        size: A4 portrait;
        margin: 10mm;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .a4-sheet {
        width: 190mm;
        min-height: 274mm;
        margin: 0 auto;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        page-break-after: always;
        break-after: page;
      }
      .a4-sheet:last-child {
        page-break-after: auto;
        break-after: auto;
      }
      .a4-grid {
        display: grid;
        grid-template-columns: repeat(2, 90mm);
        grid-auto-rows: 50mm;
        gap: 3mm 3mm;
        justify-content: center;
        align-content: center;
      }
      .a4-card-slot {
        position: relative;
        width: 90mm;
        height: 50mm;
      }
      .a4-card-slot-empty::before,
      .a4-card-slot-empty::after {
        display: none !important;
      }
      .a4-card-slot > svg {
        width: 90mm !important;
        height: 50mm !important;
        display: block;
      }
      .a4-sheet-footer {
        margin-top: 3.5mm;
        font-family: 'JetBrains Mono', monospace;
        font-size: 7pt;
        color: #525252;
        text-align: center;
      }
      ${cropTicksCss}
    `;

    const popupWin = window.open('', '_blank', 'width=940,height=1100');
    if (popupWin && popupWin.document) {
      const fullHtml = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>Folha A4 · Cartões 90x50mm — ${escapeHtmlText(activeContact.company || 'QR PRO')}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=JetBrains+Mono:wght@600;700;800&family=Space+Grotesk:wght@600;700&display=swap" rel="stylesheet" />
  <style>
    html, body {
      margin: 0;
      padding: 0;
      background: #E4E4E7;
      color: #0C0C0C;
    }
    .a4-screen-toolbar {
      max-width: 210mm;
      margin: 0 auto 14px auto;
      padding: 12px 16px;
      background: #FFFFFF;
      border: 2px solid #0C0C0C;
      box-shadow: 4px 4px 0 #0C0C0C;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
    }
    .a4-screen-btn {
      min-height: 44px;
      padding: 8px 14px;
      font-family: 'JetBrains Mono', monospace;
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      border: 2px solid #0C0C0C;
      background: #FFFFFF;
      color: #0C0C0C;
      box-shadow: 3px 3px 0 #0C0C0C;
      cursor: pointer;
    }
    .a4-screen-btn-primary {
      background: #FACC15;
    }
    @media screen {
      body {
        padding: 16px;
      }
      .a4-sheet {
        background: #FFFFFF;
        padding: 10mm;
        width: 210mm;
        min-height: 297mm;
        margin: 0 auto 16px auto;
        box-shadow: 0 6px 24px rgba(0, 0, 0, 0.18);
      }
    }
    @media print {
      .a4-screen-toolbar {
        display: none !important;
      }
    }
    ${sharedStyles}
  </style>
</head>
<body>
  <div class="a4-screen-toolbar">
    <span><strong>FOLHA A4 PRONTA PARA CORTE</strong> · Escala 100% (90mm × 50mm)</span>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      <button type="button" id="a4-btn-print" class="a4-screen-btn a4-screen-btn-primary">Imprimir / Salvar PDF</button>
      <button type="button" id="a4-btn-close" class="a4-screen-btn">Fechar</button>
    </div>
  </div>
  ${pagesHtml}
</body>
</html>`;

      popupWin.document.open();
      popupWin.document.write(fullHtml);
      popupWin.document.close();

      popupWin.document.getElementById('a4-btn-print')?.addEventListener('click', () => {
        popupWin.focus();
        popupWin.print();
      });
      popupWin.document.getElementById('a4-btn-close')?.addEventListener('click', () => {
        popupWin.close();
      });

      let printed = false;
      const triggerPopupPrint = () => {
        if (printed || popupWin.closed) return;
        printed = true;
        try {
          popupWin.focus();
          popupWin.print();
        } catch {
          // ignore
        }
      };

      const fontsReady = popupWin.document.fonts?.ready;
      if (fontsReady && typeof fontsReady.then === 'function') {
        void Promise.race([
          fontsReady,
          new Promise((resolve) => window.setTimeout(resolve, 450)),
        ]).then(() => {
          window.setTimeout(triggerPopupPrint, 80);
        });
      } else {
        window.setTimeout(triggerPopupPrint, 350);
      }
      return;
    }

    // Fallback sem janela popup (para WebViews ou bloqueadores de janela): imprime direto na página atual
    const existingPortal = document.getElementById('qrpro-a4-print-portal');
    const existingStyle = document.getElementById('qrpro-a4-print-style');
    existingPortal?.remove();
    existingStyle?.remove();

    const styleEl = document.createElement('style');
    styleEl.id = 'qrpro-a4-print-style';
    styleEl.textContent = `
      @media screen {
        #qrpro-a4-print-portal { display: none !important; }
      }
      @media print {
        body > *:not(#qrpro-a4-print-portal) { display: none !important; }
        html, body { background: #FFFFFF !important; margin: 0 !important; padding: 0 !important; }
        #qrpro-a4-print-portal { display: block !important; }
        ${sharedStyles}
      }
    `;

    const portalEl = document.createElement('div');
    portalEl.id = 'qrpro-a4-print-portal';
    portalEl.innerHTML = pagesHtml;

    document.head.appendChild(styleEl);
    document.body.appendChild(portalEl);

    const cleanup = () => {
      styleEl.remove();
      portalEl.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 60000);
  };

  const handleDownloadActivePng = async () => {
    if (!activeCardRender.svg) {
      showToast('Corrija os campos do cartão antes de baixar a imagem.', 'warning');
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
      const sideSlug = activeSide === 'back' ? 'verso' : 'frente';
      triggerDownload(url, `cartao_visita_${slug}_${sideSlug}_300dpi.png`);
      showToast(
        `Cartão (${activeSide === 'back' ? 'Verso' : 'Frente'}) em alta resolução (PNG 300 DPI) baixado!`,
        'success'
      );
    } catch {
      showToast('Não foi possível gerar o arquivo PNG deste cartão.', 'error');
    }
  };

  const handleDownloadDoubleSidedZip = async () => {
    if (isExportingZip || !activeCardRender.frontSvg || !activeCardRender.backSvg) {
      if (!activeCardRender.frontSvg || !activeCardRender.backSvg) {
        showToast('Corrija os campos do cartão antes de exportar Frente + Verso.', 'warning');
      }
      return;
    }
    setIsExportingZip(true);
    try {
      const zip = new JSZip();
      const w = includeCropMarks ? 1135 : 1063;
      const h = includeCropMarks ? 663 : 591;
      const slug =
        (activeContact.fullName || 'cartao')
          .replace(/[^a-zA-Z0-9_-]+/g, '_')
          .replace(/^_+|_+$/g, '')
          .toLowerCase() || 'cartao';

      const frontPng = await svgToPngBlob(activeCardRender.frontSvg, { width: w, height: h });
      const backPng = await svgToPngBlob(activeCardRender.backSvg, { width: w, height: h });

      zip.file(`cartao_${slug}_frente.svg`, activeCardRender.frontSvg);
      zip.file(`cartao_${slug}_verso.svg`, activeCardRender.backSvg);
      zip.file(`cartao_${slug}_frente_300dpi.png`, frontPng);
      zip.file(`cartao_${slug}_verso_300dpi.png`, backPng);

      const content = await zip.generateAsync({ type: 'blob' });
      triggerDownload(URL.createObjectURL(content), `cartao_${slug}_frente_verso_300dpi.zip`);
      showToast('Pacote Frente + Verso (.SVG e .PNG 300 DPI) baixado em ZIP!', 'success');
    } catch {
      showToast('Não foi possível gerar o pacote Frente + Verso em ZIP.', 'error');
    } finally {
      setIsExportingZip(false);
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
          const frontSvgStr = generateCardSvgForContact(c, includeCropMarks, 'front');
          const backSvgStr = generateCardSvgForContact(c, includeCropMarks, 'back');
          if (format === 'svg') {
            zip.file(`cartao_${uniqueSlug}_frente.svg`, frontSvgStr);
            zip.file(`cartao_${uniqueSlug}_verso.svg`, backSvgStr);
          } else {
            const frontPngBlob = await svgToPngBlob(frontSvgStr, { width: w, height: h });
            const backPngBlob = await svgToPngBlob(backSvgStr, { width: w, height: h });
            zip.file(`cartao_${uniqueSlug}_frente_300dpi.png`, frontPngBlob);
            zip.file(`cartao_${uniqueSlug}_verso_300dpi.png`, backPngBlob);
          }
          exportedCount++;
        } catch (err) {
          showToast(
            `Cartão de "${c.fullName || i + 1}" ignorado: ${
              err instanceof Error ? err.message : 'excede capacidade do QR Code'
            }`,
            'warning'
          );
        }
      }

      if (exportedCount === 0) {
        showToast('Nenhum cartão pôde ser exportado. Abrevie os textos muito longos.', 'error');
        return;
      }

      const content = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(content);
      triggerDownload(url, `cartoes_equipe_frente_verso_300dpi_${exportedCount}_${format}.zip`);
      showToast(
        `Pacote ZIP Frente + Verso com ${exportedCount} ${
          exportedCount === 1 ? 'cartão exportado' : 'cartões exportados'
        } em ${format.toUpperCase()}!`,
        'success'
      );
    } catch {
      showToast('Não foi possível compactar o pacote ZIP da equipe.', 'error');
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
    showToast(
      `${imported.length} ${
        imported.length === 1 ? 'cartão carregado' : 'cartões carregados'
      } na equipe com sucesso!`,
      'success'
    );
  };

  const handleImportCsvRows = () => {
    if (new Blob([csvRawText]).size > MAX_CSV_FILE_BYTES) {
      showToast('A planilha excede o limite de segurança de 2 MB.', 'error');
      return;
    }

    const rawLines = csvRawText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    if (rawLines.length === 0) {
      showToast(
        'Cole ao menos uma linha ou carregue sua planilha CSV antes de importar.',
        'warning'
      );
      return;
    }

    const firstRowCells = parseStructuredCsvRow(rawLines[0]);
    const effectiveLines = (
      isLikelyCsvHeaderRow(firstRowCells) ? rawLines.slice(1) : rawLines
    ).slice(0, MAX_CSV_ROWS);

    if (effectiveLines.length === 0) {
      showToast(
        'A planilha contém apenas a linha de cabeçalho. Adicione os membros abaixo do título das colunas.',
        'warning'
      );
      return;
    }

    const imported: BusinessCardContact[] = effectiveLines.map((line, idx) => {
      const parts = parseStructuredCsvRow(line);
      return {
        fullName: parts[0] || `Colaborador ${idx + 1}`,
        jobTitle: parts[1] || '',
        company: parts[2] || activeContact.company || '',
        phone: parts[3] || '',
        email: parts[4] || '',
        website: parts[5] || activeContact.website || '',
        accentColor: activeContact.accentColor || '#25D366',
        cardTheme: activeContact.cardTheme || 'brutalist-light',
        qrTarget: activeContact.qrTarget || 'vcard',
      };
    });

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
      showToast('O arquivo selecionado ultrapassa o limite máximo de 2 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      setCsvRawText(text);
      showToast(
        `Planilha "${file.name}" lida! Confira as linhas abaixo e clique em Importar.`,
        'info'
      );
    };
    reader.onerror = () => {
      showToast('Não foi possível ler o arquivo CSV/TXT selecionado.', 'error');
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
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b-2 border-[var(--border-col)] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl uppercase tracking-tight">
            Estúdio de Cartões Executivos · 300 DPI
          </h1>
          <p className="text-sm text-[var(--fg-muted)] mt-1">
            Monte cartões dupla face (<strong>Frente &amp; Verso</strong>) no padrão brasileiro{' '}
            <strong>90×50mm</strong> com QR Code vCard, WhatsApp, Website ou PIX, sangria de 3mm
            para gráfica ou folha A4 pronta para recortar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCsvModal((v) => !v)}
            aria-expanded={showCsvModal}
            className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap ${
              showCsvModal
                ? 'bg-[#FACC15] text-[#0C0C0C]'
                : 'bg-[var(--surface)] text-[var(--fg)]'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            Importar Equipe (.CSV)
          </button>

          <button
            type="button"
            onClick={() => {
              setA4FillMode(contacts.length > 1 ? 'team-batch' : 'single-10');
              setShowA4Modal(true);
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
            Imprimir Folha A4 (10 Cartões)
          </button>

          <button
            type="button"
            onClick={() => {
              setContacts((prev) => {
                const next: BusinessCardContact = {
                  ...activeContact,
                  fullName: `Novo Membro ${prev.length + 1}`,
                  phone: '',
                  email: '',
                };
                setSelectedIndex(prev.length);
                return [...prev, next];
              });
              window.setTimeout(() => {
                fullNameInputRef.current?.focus();
                fullNameInputRef.current?.select();
              }, 40);
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
            Novo Membro
          </button>
        </div>
      </div>

      {/* Gaveta de Importação Rápida CSV para Equipes com Download de Planilha Modelo */}
      {showCsvModal && (
        <div
          role="region"
          aria-label="Importação de equipe por planilha CSV"
          className="brutal-card p-5 space-y-4 bg-[var(--surface-2)]"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[var(--border-col)] pb-3">
            <div>
              <h2 className="font-display text-sm uppercase">
                Importar Equipe via Planilha (.CSV ou .TXT · Até 2 MB)
              </h2>
              <p className="text-xs text-[var(--fg-muted)] mt-0.5">
                Baixe a planilha modelo para abrir no Excel ou Google Planilhas sem errar a ordem
                das colunas. O cabeçalho é reconhecido e ignorado automaticamente.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadCsvTemplate}
                className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
                Baixar Planilha Modelo .CSV
              </button>

              <button
                type="button"
                onClick={() => csvFileInputRef.current?.click()}
                className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-1.5 whitespace-nowrap"
              >
                <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                Enviar Arquivo .CSV / .TXT
              </button>

              <input
                ref={csvFileInputRef}
                type="file"
                accept=".csv,.txt,text/csv,text/plain"
                aria-label="Selecionar planilha CSV ou TXT com dados da equipe"
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleCsvFileUpload(file);
                  e.target.value = '';
                }}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor="card_csv_textarea"
              className="block text-xs text-[var(--fg)] font-mono-tabular font-bold"
            >
              Colunas: Nome Completo ; Cargo ; Empresa ; Telefone com DDD ; E-mail ; Website
            </label>
            <button
              type="button"
              onClick={() =>
                setCsvRawText(
                  'Nome Completo;Cargo;Empresa;Telefone com DDD;E-mail;Website\nAna Souza;Gerente Comercial;Studio Alpha;5511988881111;ana@alpha.com.br;alpha.com.br\nCarlos Mendes;Arquiteto Chefe;Studio Alpha;5511988882222;carlos@alpha.com.br;alpha.com.br\nBeatriz Lima;Consultora Financeira;Studio Alpha;5511988883333;bia@alpha.com.br;alpha.com.br'
                )
              }
              className="min-h-[44px] px-2 text-xs font-mono-tabular underline font-bold cursor-pointer text-[var(--fg)]"
            >
              Preencher Exemplo Rápido (3 Membros)
            </button>
          </div>

          <textarea
            id="card_csv_textarea"
            rows={5}
            value={csvRawText}
            onChange={(e) => setCsvRawText(e.target.value)}
            placeholder="Nome Completo;Cargo;Empresa;Telefone com DDD;E-mail;Website&#10;Ramon Cavalcanti;Diretor de Produto;QR PRO Studio;5511999998888;ramon@qrpro.studio;qrpro.studio"
            className="brutal-input w-full p-3 text-xs font-mono-tabular"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs font-mono-tabular text-[var(--fg-muted)]">
              {parsedCsvPreviewCount > 0
                ? `${parsedCsvPreviewCount} ${
                    parsedCsvPreviewCount === 1
                      ? 'membro pronto para importar'
                      : 'membros prontos para importar'
                  }`
                : 'Nenhum membro preenchido ainda'}
            </span>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowCsvModal(false)}
                className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase"
              >
                Fechar
              </button>
              <button
                type="button"
                disabled={parsedCsvPreviewCount === 0}
                onClick={handleImportCsvRows}
                className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-1.5"
              >
                <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                Importar {parsedCsvPreviewCount > 0 ? `${parsedCsvPreviewCount} ` : ''}
                {parsedCsvPreviewCount === 1 ? 'Cartão' : 'Cartões'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Coluna Esquerda: Lista da Equipe + Editor do Cartão Selecionado */}
        <div className="lg:col-span-5 space-y-5">
          {/* Seletor de Membros da Equipe + Botão Rápido de Duplicar */}
          <div className="brutal-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-mono-tabular text-xs font-bold uppercase block">
                  Equipe no Lote ({contacts.length}{' '}
                  {contacts.length === 1 ? 'Cartão' : 'Cartões'})
                </span>
                <span className="text-[11px] text-[var(--fg-muted)]">
                  Selecione um membro para editar ou duplique para manter empresa e estilo.
                </span>
              </div>

              <button
                type="button"
                onClick={() => handleDuplicateContact(selectedIndex)}
                aria-label={`Duplicar dados do cartão de ${
                  activeContact.fullName || `Membro ${selectedIndex + 1}`
                }`}
                className="brutal-btn min-h-[44px] px-3 py-2 bg-[var(--surface-2)] text-[var(--fg)] text-xs font-bold uppercase flex items-center gap-1.5 shrink-0"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                Duplicar Membro
              </button>
            </div>

            <div
              role="group"
              aria-label="Membros cadastrados no lote de cartões"
              className="flex flex-wrap gap-2 max-h-44 overflow-y-auto p-0.5"
            >
              {contacts.map((c, idx) => (
                <div key={`member_chip_${idx}`} className="inline-flex items-center">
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
                    <span className="truncate max-w-[135px]">{c.fullName || 'Sem Nome'}</span>
                  </button>
                  {contacts.length > 1 && idx === selectedIndex && (
                    <button
                      type="button"
                      onClick={() => {
                        const removedName = c.fullName || `Membro ${idx + 1}`;
                        const filtered = contacts.filter((_, i) => i !== idx);
                        setContacts(filtered);
                        setSelectedIndex(Math.max(0, idx - 1));
                        showToast(`Cartão de "${removedName}" removido do lote.`, 'info');
                      }}
                      title="Remover este membro do lote"
                      aria-label={`Remover cartão de ${c.fullName || `Membro ${idx + 1}`}`}
                      className="brutal-btn ml-1 min-w-[44px] min-h-[44px] p-2.5 bg-[var(--surface)] text-[var(--error)] hover:bg-rose-500/10 flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Formulário do Cartão Ativo */}
          <div className="brutal-card p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[var(--border-col)] pb-2">
              <h2 className="font-display text-sm uppercase">
                Dados do Cartão #{selectedIndex + 1}
              </h2>
              {logoDataUrl && (
                <span className="font-mono-tabular text-[10px] font-bold uppercase px-2 py-0.5 bg-[var(--surface-2)] border border-[var(--border-col)]">
                  Logo Ativo · ECC H
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_full_name"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Nome e Sobrenome
                </label>
                <input
                  ref={fullNameInputRef}
                  id="card_full_name"
                  type="text"
                  value={activeContact.fullName}
                  aria-invalid={Boolean(fieldWarnings.name)}
                  onChange={(e) => updateActiveContact({ fullName: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="Ex: Ramon Cavalcanti"
                />
                {fieldWarnings.name && (
                  <p className="text-[11px] text-[var(--warn)] font-medium mt-1">
                    {fieldWarnings.name}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="card_job_title"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Cargo ou Especialidade
                </label>
                <input
                  id="card_job_title"
                  type="text"
                  value={activeContact.jobTitle}
                  onChange={(e) => updateActiveContact({ jobTitle: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="Ex: Diretor de Produto"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_company"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Empresa / Estúdio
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
                  WhatsApp / Celular (com DDD)
                </label>
                <input
                  id="card_phone"
                  type="tel"
                  value={activeContact.phone}
                  aria-invalid={Boolean(fieldWarnings.phone)}
                  onChange={(e) => updateActiveContact({ phone: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                  placeholder="5511999998888"
                />
                {fieldWarnings.phone ? (
                  <p className="text-[11px] text-[var(--warn)] font-medium mt-1">
                    {fieldWarnings.phone}
                  </p>
                ) : (
                  activeContact.phone.trim() && (
                    <p className="text-[11px] text-[var(--fg-muted)] font-mono-tabular mt-1">
                      Impresso como: {formatPhone(activeContact.phone)}
                    </p>
                  )
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="card_email"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  E-mail Profissional
                </label>
                <input
                  id="card_email"
                  type="email"
                  value={activeContact.email}
                  aria-invalid={Boolean(fieldWarnings.email)}
                  onChange={(e) => updateActiveContact({ email: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="nome@empresa.com.br"
                />
                {fieldWarnings.email && (
                  <p className="text-[11px] text-[var(--warn)] font-medium mt-1">
                    {fieldWarnings.email}
                  </p>
                )}
              </div>
              <div>
                <label
                  htmlFor="card_website"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Site ou Portfólio
                </label>
                <input
                  id="card_website"
                  type="text"
                  value={activeContact.website}
                  aria-invalid={Boolean(fieldWarnings.website)}
                  onChange={(e) => updateActiveContact({ website: e.target.value })}
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                  placeholder="empresa.com.br"
                />
                {fieldWarnings.website && (
                  <p className="text-[11px] text-[var(--error)] font-medium mt-1">
                    {fieldWarnings.website}
                  </p>
                )}
              </div>
            </div>

            {/* Slogan / Chamada do Verso (Opcional) */}
            <div>
              <label
                htmlFor="card_tagline"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Slogan ou Chamada do Verso (Opcional)
              </label>
              <input
                id="card_tagline"
                type="text"
                maxLength={80}
                value={activeContact.tagline || ''}
                onChange={(e) => updateActiveContact({ tagline: e.target.value })}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
                placeholder="Ex: Soluções sob medida · Escaneie o QR Code"
              />
              <p className="text-[11px] text-[var(--fg-muted)] mt-1">
                Exibido em destaque no verso dupla face junto ao logotipo/empresa e QR Code.
              </p>
            </div>

            {/* Ação do QR Code e Acabamento Gráfico */}
            <div className="pt-3 border-t border-[var(--border-col)]/25 space-y-4">
              <div>
                <span className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                  O que acontece ao escanear o QR Code?
                </span>
                <p className="text-[11px] text-[var(--fg-muted)] mb-2">
                  Escolha o destino do QR Code impresso no cartão: salvar contato, WhatsApp, abrir
                  seu site ou receber pagamento via PIX.
                </p>
                <div
                  className="grid grid-cols-2 gap-2"
                  role="group"
                  aria-label="Destino do QR Code do cartão"
                >
                  {(
                    [
                      { id: 'vcard', label: 'Agenda (vCard 4.0)' },
                      { id: 'whatsapp', label: 'Chat WhatsApp' },
                      { id: 'website', label: 'Abrir Website' },
                      { id: 'pix', label: 'Cobrança PIX' },
                    ] as const
                  ).map((target) => {
                    const isSelected =
                      (activeContact.qrTarget || 'vcard') === target.id;
                    return (
                      <button
                        key={target.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateActiveContact({ qrTarget: target.id })}
                        className={`brutal-btn min-h-[44px] py-2 px-3 text-xs font-bold uppercase whitespace-nowrap ${
                          isSelected
                            ? 'bg-[var(--accent)] text-[#0C0C0C]'
                            : 'bg-[var(--surface)] text-[var(--fg)]'
                        }`}
                      >
                        {target.label}
                      </button>
                    );
                  })}
                </div>

                {activeContact.qrTarget === 'pix' && (
                  <div className="mt-3 p-3 bg-[var(--surface-2)] border-2 border-[var(--border-col)] space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label
                        htmlFor="card_pix_key"
                        className="block font-mono-tabular text-xs font-bold uppercase"
                      >
                        Chave PIX do Cartão (EMVCo Bacen)
                      </label>
                      {activePixKeyStatus && activeContact.pixKey?.trim() && (
                        <span
                          className={`font-mono-tabular text-[10px] font-bold uppercase px-2 py-0.5 border border-[var(--border-col)] ${
                            activePixKeyStatus.valid
                              ? 'bg-emerald-200 dark:bg-emerald-950/70 text-[#0C0C0C] dark:text-emerald-200'
                              : 'bg-amber-200 dark:bg-amber-950/70 text-[#0C0C0C] dark:text-amber-200'
                          }`}
                        >
                          {activePixKeyStatus.valid
                            ? `${activePixKeyStatus.type} ✓`
                            : `${activePixKeyStatus.type} · Verifique`}
                        </span>
                      )}
                    </div>
                    <input
                      id="card_pix_key"
                      type="text"
                      value={activeContact.pixKey || ''}
                      aria-invalid={Boolean(fieldWarnings.pixKey)}
                      onChange={(e) => updateActiveContact({ pixKey: e.target.value })}
                      className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                      placeholder="CPF, CNPJ, e-mail, celular com DDD ou chave aleatória"
                    />
                    {fieldWarnings.pixKey ? (
                      <p className="text-[11px] text-[var(--warn)] font-medium">
                        {fieldWarnings.pixKey}
                      </p>
                    ) : (
                      <p className="text-[11px] text-[var(--fg-muted)]">
                        Gera BR Code estático oficial com CRC16-CCITT e valor livre no app do banco.
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
                  <span className="font-mono-tabular text-xs font-bold uppercase">
                    Tema Editorial do Cartão
                  </span>
                  {contacts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => applyThemeToAll(activeContact.cardTheme)}
                      className="min-h-[44px] px-2 text-xs font-mono-tabular underline cursor-pointer flex items-center gap-1 text-[var(--fg)]"
                    >
                      <Sparkles className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      Aplicar a toda a equipe ({contacts.length})
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tema visual do cartão">
                  {[
                    { id: 'brutalist-light', label: 'Marfim Clássico', defaultAccent: '#25D366' },
                    { id: 'executive-dark', label: 'Executivo Noturno', defaultAccent: '#32BCAD' },
                    { id: 'industrial-yellow', label: 'Amarelo Industrial', defaultAccent: '#0C0C0C' },
                    { id: 'emerald-studio', label: 'Esmeralda Studio', defaultAccent: '#34D399' },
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
                          : 'bg-[var(--surface)] text-[var(--fg)]'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Seletor de Cor de Destaque com Alvos de Toque >= 44x44px */}
              <div>
                <label
                  htmlFor="card_accent_color"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1.5"
                >
                  Cor de Destaque (Faixa Superior e Tarja do QR)
                </label>
                <div className="brutal-input p-2.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <input
                      id="card_accent_color"
                      type="color"
                      value={activeContact.accentColor || defaultThemeAccent}
                      onChange={(e) => updateActiveContact({ accentColor: e.target.value })}
                      aria-label="Selecionar cor personalizada de destaque do cartão"
                      className="min-w-[44px] min-h-[44px] w-11 h-11 p-0.5 border border-[var(--border-col)] cursor-pointer bg-transparent"
                    />
                    <div className="text-xs font-mono-tabular">
                      <div className="font-bold uppercase">
                        {(activeContact.accentColor || defaultThemeAccent).toUpperCase()}
                      </div>
                      <div className="text-[var(--fg-muted)]">Contraste automático na tarja</div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {[
                      { hex: '#25D366', name: 'Verde' },
                      { hex: '#32BCAD', name: 'Turquesa PIX' },
                      { hex: '#00CFFF', name: 'Ciano' },
                      { hex: '#FACC15', name: 'Amarelo' },
                      { hex: '#A78BFA', name: 'Lavanda' },
                      { hex: '#F43F5E', name: 'Coral' },
                    ].map((col) => (
                      <button
                        key={col.hex}
                        type="button"
                        onClick={() => updateActiveContact({ accentColor: col.hex })}
                        aria-label={`Aplicar cor de destaque ${col.name} (${col.hex})`}
                        className="min-w-[44px] min-h-[44px] p-2 flex items-center justify-center cursor-pointer hover:bg-[var(--surface-2)]"
                      >
                        <span
                          aria-hidden="true"
                          style={{ backgroundColor: col.hex }}
                          className="w-6 h-6 border-2 border-[#0C0C0C] block"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Sangria de 3mm e Marcas de Corte com Orientação Técnica Clara */}
              <div className="p-3 bg-[var(--surface-2)] border-2 border-[var(--border-col)] space-y-1.5">
                <label
                  htmlFor="card_crop_marks"
                  className="flex items-center gap-3 cursor-pointer min-h-[44px]"
                >
                  <input
                    id="card_crop_marks"
                    type="checkbox"
                    checked={includeCropMarks}
                    onChange={(e) => setIncludeCropMarks(e.target.checked)}
                    className="w-5 h-5 accent-[#25D366] shrink-0"
                  />
                  <span className="font-mono-tabular text-xs font-bold uppercase">
                    Sangria de 3mm + Marcas de Corte (Arquivos Individuais/ZIP)
                  </span>
                </label>
                <p className="text-xs text-[var(--fg-muted)] leading-relaxed pl-8">
                  <strong>Margem de segurança de 3mm exigida por gráficas profissionais</strong>{' '}
                  para evitar bordas brancas no refile da guilhotina (
                  <span className="font-mono-tabular">
                    {includeCropMarks
                      ? '1135×663 px @ 300 DPI com sangria'
                      : '1063×591 px @ 300 DPI em corte seco 90×50mm'}
                  </span>
                  ).
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Coluna Direita: Prova Digital do Cartão 90x50mm (Frente & Verso) e Opções de Saída */}
        <div className="lg:col-span-7 space-y-5 lg:sticky lg:top-6">
          <div className="brutal-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--border-col)] pb-3">
              <div className="flex items-center gap-2">
                <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                <div>
                  <span className="font-mono-tabular text-xs font-bold uppercase block">
                    Prova Digital Real · 90×50mm (300 DPI)
                  </span>
                  <span className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
                    Membro {selectedIndex + 1} de {contacts.length} · Lado:{' '}
                    <strong className="text-[var(--fg)] uppercase">
                      {activeSide === 'back' ? 'Verso' : 'Frente'}
                    </strong>
                  </span>
                </div>
              </div>

              <div
                className="inline-flex items-center gap-1.5"
                role="group"
                aria-label="Alternar visualização entre frente e verso do cartão"
              >
                <button
                  type="button"
                  aria-pressed={activeSide === 'front'}
                  onClick={() => setActiveSide('front')}
                  className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase ${
                    activeSide === 'front'
                      ? 'bg-[#FACC15] text-[#0C0C0C]'
                      : 'bg-[var(--surface)] text-[var(--fg)]'
                  }`}
                >
                  Frente
                </button>
                <button
                  type="button"
                  aria-pressed={activeSide === 'back'}
                  onClick={() => setActiveSide('back')}
                  className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase flex items-center gap-1.5 ${
                    activeSide === 'back'
                      ? 'bg-[#FACC15] text-[#0C0C0C]'
                      : 'bg-[var(--surface)] text-[var(--fg)]'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  Verso
                </button>
              </div>
            </div>

            <div className="w-full bg-zinc-200 dark:bg-zinc-900 border-2 border-[var(--border-col)] p-4 flex items-center justify-center overflow-hidden min-h-[260px]">
              {activeCardRender.error ? (
                <div
                  role="alert"
                  className="brutal-card max-w-md p-4 bg-[var(--surface)] border-2 border-[var(--error)] space-y-2 text-center"
                >
                  <AlertTriangle
                    className="w-8 h-8 mx-auto text-[var(--error)]"
                    aria-hidden="true"
                  />
                  <div className="font-display text-sm uppercase text-[var(--error)]">
                    Limite de Dados do QR Code Atingido
                  </div>
                  <p className="text-xs font-mono-tabular text-[var(--fg)] leading-relaxed">
                    {activeCardRender.error}
                  </p>
                </div>
              ) : (
                activeCardRender.svg && (
                  <div
                    key={`card-proof-${activeSide}-${selectedIndex}`}
                    className="w-full max-w-[600px] shadow-lg transition-opacity duration-200 [&>svg]:w-full [&>svg]:h-auto [&>svg]:block"
                    dangerouslySetInnerHTML={{
                      __html: namespaceSvgIds(
                        activeCardRender.svg,
                        activeSide === 'back' ? 'active-proof-back' : 'active-proof-front'
                      ),
                    }}
                  />
                )
              )}
            </div>

            {/* Ações Individuais (Lado Ativo) + Pacote Frente & Verso (.ZIP) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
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
                  const sideSlug = activeSide === 'back' ? 'verso' : 'frente';
                  downloadSvgString(
                    activeCardRender.svg,
                    `cartao_visita_${slug}_${sideSlug}.svg`
                  );
                  showToast(
                    `Vetor editável (.SVG · ${activeSide === 'back' ? 'Verso' : 'Frente'}) baixado!`,
                    'success'
                  );
                }}
                className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                Baixar .SVG ({activeSide === 'back' ? 'Verso' : 'Frente'})
              </button>

              <button
                type="button"
                disabled={!activeCardRender.svg}
                onClick={() => void handleDownloadActivePng()}
                className="brutal-btn min-h-[44px] py-2.5 px-4 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                Baixar .PNG 300 DPI ({activeSide === 'back' ? 'Verso' : 'Frente'})
              </button>
            </div>

            <button
              type="button"
              disabled={isExportingZip || !activeCardRender.frontSvg || !activeCardRender.backSvg}
              onClick={() => void handleDownloadDoubleSidedZip()}
              className="brutal-btn w-full min-h-[44px] py-2.5 px-4 bg-[var(--surface-2)] text-[var(--fg)] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
              {isExportingZip
                ? 'Preparando Pacote...'
                : 'Baixar Pacote Frente + Verso (.ZIP · SVG + PNG 300 DPI)'}
            </button>

            {/* Destaque: Imprimir Folha A4 Pronta para Corte (Grade 2x5 = 10 cartões 90x50mm) */}
            <button
              type="button"
              disabled={!activeCardRender.svg}
              onClick={() => {
                setA4FillMode(contacts.length > 1 ? 'team-batch' : 'single-10');
                setShowA4Modal(true);
              }}
              className="brutal-btn w-full min-h-[44px] py-3 px-4 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              Montar Folha A4 Pronta para Corte (10 Cartões · Frente ou Dupla Face)
            </button>

            {/* Exportação em Lote da Equipe */}
            <div className="pt-3 border-t-2 border-[var(--border-col)] space-y-2">
              <span className="block font-mono-tabular text-[11px] font-bold uppercase text-[var(--fg-muted)]">
                Pacote Completo da Equipe · Frente + Verso ({contacts.length}{' '}
                {contacts.length === 1 ? 'membro' : 'membros'})
              </span>
              <div className="flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  disabled={isExportingZip}
                  onClick={() => void handleDownloadBatchZip('svg')}
                  className="brutal-btn min-h-[44px] flex-1 py-2.5 px-4 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center justify-center gap-2"
                >
                  <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {isExportingZip
                    ? 'Compactando...'
                    : `Baixar Equipe em ZIP (.SVG · ${contacts.length})`}
                </button>
                <button
                  type="button"
                  disabled={isExportingZip}
                  onClick={() => void handleDownloadBatchZip('png')}
                  className="brutal-btn min-h-[44px] flex-1 py-2.5 px-4 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase flex items-center justify-center gap-2"
                >
                  <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {isExportingZip
                    ? 'Renderizando...'
                    : `Baixar Equipe em ZIP (PNG 300 DPI · ${contacts.length})`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Modal de Visualização e Impressão da Folha A4 (Grade 2×5 em escala 90×50mm) */}
      <ModalDialog
        isOpen={showA4Modal}
        onClose={() => setShowA4Modal(false)}
        titleId="a4PrintSheetModalTitle"
        title="Folha A4 Pronta para Corte · 10 Cartões (90×50mm)"
        maxWidthClass="max-w-4xl"
      >
        <div className="space-y-4 max-h-[80vh] overflow-y-auto pr-1">
          <div className="p-3.5 bg-[var(--surface-2)] border-2 border-[var(--border-col)] flex items-start gap-2.5 text-xs leading-relaxed">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-[var(--fg)]" aria-hidden="true" />
            <div>
              <strong>Dica para sair na medida exata (90×50mm):</strong> na janela da impressora,
              escolha papel <strong>A4</strong>, defina a escala como{' '}
              <strong>100% (Tamanho Real / Sem ajustar à página)</strong> e marque{' '}
              <strong>Gráficos de plano de fundo</strong>. Você também pode escolher{' '}
              <strong>Salvar como PDF</strong> para gerar um PDF 100% vetorial.
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Modo de preenchimento da folha A4">
              <button
                type="button"
                aria-pressed={a4FillMode === 'single-10'}
                onClick={() => setA4FillMode('single-10')}
                className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase ${
                  a4FillMode === 'single-10'
                    ? 'bg-[var(--accent)] text-[#0C0C0C]'
                    : 'bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                10 Cópias deste Cartão (1 Folha A4)
              </button>
              <button
                type="button"
                aria-pressed={a4FillMode === 'team-batch'}
                onClick={() => setA4FillMode('team-batch')}
                className={`brutal-btn min-h-[44px] px-3.5 py-2 text-xs font-bold uppercase ${
                  a4FillMode === 'team-batch'
                    ? 'bg-[var(--accent)] text-[#0C0C0C]'
                    : 'bg-[var(--surface)] text-[var(--fg)]'
                }`}
              >
                Toda a Equipe ({contacts.length}{' '}
                {contacts.length === 1 ? 'cartão' : 'cartões'})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-4">
              <label
                htmlFor="a4_crop_ticks_toggle"
                className="flex items-center gap-2.5 cursor-pointer min-h-[44px] text-xs font-mono-tabular font-bold uppercase"
              >
                <input
                  id="a4_crop_ticks_toggle"
                  type="checkbox"
                  checked={a4ShowCropTicks}
                  onChange={(e) => setA4ShowCropTicks(e.target.checked)}
                  className="w-4 h-4 accent-[#25D366]"
                />
                Guias finas de corte nos cantos
              </label>

              <label
                htmlFor="a4_mirrored_back_toggle"
                className="flex items-center gap-2.5 cursor-pointer min-h-[44px] text-xs font-mono-tabular font-bold uppercase"
              >
                <input
                  id="a4_mirrored_back_toggle"
                  type="checkbox"
                  checked={a4IncludeMirroredBack}
                  onChange={(e) => setA4IncludeMirroredBack(e.target.checked)}
                  className="w-4 h-4 accent-[#25D366]"
                />
                Incluir Verso Espelhado (Dupla Face)
              </label>
            </div>
          </div>

          {a4IncludeMirroredBack && (
            <div className="p-3 bg-emerald-100/80 dark:bg-emerald-950/50 border-2 border-[var(--border-col)] text-xs leading-relaxed">
              <strong>Modo Dupla Face Ativado:</strong> cada folha de <strong>Frente</strong> é
              seguida automaticamente por sua folha de <strong>Verso Espelhado</strong> (colunas
              esquerda/direita invertidas). Na impressora, ative{' '}
              <strong>Frente e Verso · Virar na borda longa</strong>.
            </div>
          )}

          {/* Prévia Visual Proporcional da Primeira Folha A4 (Grade 2×5) */}
          {a4PagesRender.pages.length > 0 && (
            <div className="p-4 bg-zinc-200 dark:bg-zinc-900 border-2 border-[var(--border-col)] space-y-4">
              <div className="bg-white text-[#0C0C0C] border border-zinc-400 shadow-md mx-auto max-w-[560px] p-4 sm:p-6 space-y-3">
                <div className="flex items-center justify-between text-[10px] font-mono-tabular text-zinc-600 border-b border-zinc-200 pb-1.5">
                  <span>PRÉVIA DA FOLHA A4 · FRENTE (210×297mm · MARGEM 10mm)</span>
                  <span>
                    {a4PagesRender.pages.length}{' '}
                    {a4PagesRender.pages.length === 1 ? 'PÁGINA' : 'PÁGINAS'} · GRADE 2×5
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  {Array.from({ length: 10 }).map((_, slotIdx) => {
                    const slotCard = a4PagesRender.pages[0]?.slots[slotIdx];
                    return (
                      <div
                        key={`a4_preview_slot_${slotIdx}`}
                        className={`aspect-[90/50] relative flex items-center justify-center ${
                          a4ShowCropTicks ? 'outline-1 outline-dashed outline-zinc-400' : ''
                        }`}
                      >
                        {slotCard ? (
                          <div
                            className="w-full h-full [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                            dangerouslySetInnerHTML={{
                              __html: namespaceSvgIds(slotCard.svg, `modal-front-${slotIdx}`),
                            }}
                          />
                        ) : (
                          <span className="font-mono-tabular text-[10px] text-zinc-400 uppercase">
                            Espaço livre
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {a4IncludeMirroredBack && a4PagesRender.pages[1]?.side === 'back' && (
                <div className="bg-white text-[#0C0C0C] border border-zinc-400 shadow-md mx-auto max-w-[560px] p-4 sm:p-6 space-y-3">
                  <div className="flex items-center justify-between text-[10px] font-mono-tabular text-zinc-600 border-b border-zinc-200 pb-1.5">
                    <span>PRÉVIA DA FOLHA A4 · VERSO ESPELHADO (PÁGINA 2)</span>
                    <span>COLUNAS INVERTIDAS (DUPLEX)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {Array.from({ length: 10 }).map((_, slotIdx) => {
                      const slotCard = a4PagesRender.pages[1]?.slots[slotIdx];
                      return (
                        <div
                          key={`a4_preview_back_slot_${slotIdx}`}
                          className={`aspect-[90/50] relative flex items-center justify-center ${
                            a4ShowCropTicks ? 'outline-1 outline-dashed outline-zinc-400' : ''
                          }`}
                        >
                          {slotCard ? (
                            <div
                              className="w-full h-full [&>svg]:w-full [&>svg]:h-full [&>svg]:block"
                              dangerouslySetInnerHTML={{
                                __html: namespaceSvgIds(slotCard.svg, `modal-back-${slotIdx}`),
                              }}
                            />
                          ) : (
                            <span className="font-mono-tabular text-[10px] text-zinc-400 uppercase">
                              Espaço livre
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {a4PagesRender.skipped > 0 && (
            <p className="text-xs text-[var(--warn)] font-medium">
              Atenção: {a4PagesRender.skipped} cartão(ões) com texto acima do limite do QR Code
              foram omitidos da folha.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t-2 border-[var(--border-col)]">
            <button
              type="button"
              onClick={() => setShowA4Modal(false)}
              className="brutal-btn min-h-[44px] px-4 py-2 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase"
            >
              Fechar Prévia
            </button>
            <button
              type="button"
              onClick={handlePrintA4Sheet}
              className="brutal-btn min-h-[44px] px-5 py-2.5 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center gap-2"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              Imprimir Agora ou Salvar PDF Vetorial
            </button>
          </div>
        </div>
      </ModalDialog>

      {/* Modal de Confirmação ao Sobrescrever Equipe no Import CSV */}
      <ModalDialog
        isOpen={pendingImportedContacts !== null}
        onClose={() => setPendingImportedContacts(null)}
        titleId="confirmCsvOverwriteTitle"
        title="Como Deseja Importar esta Planilha?"
        role="alertdialog"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 bg-[#FACC15] text-[#0C0C0C] border-2 border-[var(--border-col)] flex items-center justify-center shrink-0">
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Você já tem <strong>{contacts.length}</strong>{' '}
            {contacts.length === 1 ? 'membro cadastrado' : 'membros cadastrados'} no lote atual.
            Deseja <strong>adicionar</strong> os{' '}
            <strong>{pendingImportedContacts?.length || 0}</strong> novos contatos ao final da
            equipe ou <strong>substituir</strong> a lista atual?
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setPendingImportedContacts(null)}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--surface)] text-[var(--fg)] text-xs font-bold uppercase"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingImportedContacts) return;
              applyImportedContacts([...contacts, ...pendingImportedContacts]);
            }}
            className="brutal-btn min-h-[44px] px-3.5 py-2 bg-[var(--accent)] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Adicionar à Equipe
          </button>
          <button
            type="button"
            onClick={() => {
              if (!pendingImportedContacts) return;
              applyImportedContacts(pendingImportedContacts);
            }}
            className="brutal-btn min-h-[44px] px-4 py-2 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase"
          >
            Substituir Lista Atual
          </button>
        </div>
      </ModalDialog>
    </div>
  );
};
