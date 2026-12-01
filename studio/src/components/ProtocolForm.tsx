import React, { useState } from 'react';
import {
  CreditCard,
  Sparkles,
  Eye,
  EyeOff,
  MessageSquare,
  Link as LinkIcon,
  Landmark,
  Wifi,
  UserSquare2,
  Calendar,
  Mail,
  MessageCircle,
  Phone,
  MapPin,
  FileText,
  Download,
  Eraser,
  AtSign,
  Star,
  Megaphone,
} from 'lucide-react';
import {
  QRProtocolType,
  SocialPlatform,
  buildSocialUrl,
  buildGoogleReviewUrl,
  buildUtmUrl,
} from '../utils/qrProtocols';

export interface ProtocolTabInfo {
  id: QRProtocolType;
  label: string;
  accent: string;
  batch: boolean;
  icon: React.FC<{ className?: string }>;
}

export const PROTOCOL_TABS: ProtocolTabInfo[] = [
  { id: 'whatsapp', label: 'WhatsApp', accent: '#25D366', batch: true, icon: MessageSquare },
  { id: 'url', label: 'Site / Link', accent: '#00CFFF', batch: true, icon: LinkIcon },
  { id: 'pix', label: 'PIX', accent: '#32BCAD', batch: false, icon: Landmark },
  { id: 'vcard', label: 'Contato', accent: '#A78BFA', batch: false, icon: UserSquare2 },
  { id: 'wifi', label: 'Wi-Fi', accent: '#FACC15', batch: false, icon: Wifi },
  { id: 'social', label: 'Redes Sociais', accent: '#EC4899', batch: false, icon: AtSign },
  { id: 'review', label: 'Avaliação Google', accent: '#F59E0B', batch: false, icon: Star },
  { id: 'utm', label: 'Campanha UTM', accent: '#8B5CF6', batch: false, icon: Megaphone },
  { id: 'event', label: 'Evento', accent: '#F43F5E', batch: false, icon: Calendar },
  { id: 'email', label: 'E-mail', accent: '#FB923C', batch: true, icon: Mail },
  { id: 'sms', label: 'SMS', accent: '#F472B6', batch: true, icon: MessageCircle },
  { id: 'tel', label: 'Telefone', accent: '#60A5FA', batch: true, icon: Phone },
  { id: 'geo', label: 'Local / Mapa', accent: '#34D399', batch: false, icon: MapPin },
  { id: 'text', label: 'Texto Livre', accent: '#94A3B8', batch: true, icon: FileText },
];

const SOCIAL_PLATFORMS: {
  id: SocialPlatform;
  label: string;
  placeholder: string;
}[] = [
  { id: 'instagram', label: 'Instagram', placeholder: '@suaempresa ou link completo' },
  { id: 'linkedin', label: 'LinkedIn', placeholder: 'in/seuperfil ou company/suaempresa' },
  { id: 'tiktok', label: 'TikTok', placeholder: '@suaempresa' },
  { id: 'youtube', label: 'YouTube', placeholder: '@seucanal ou channel/...' },
  { id: 'x', label: 'X (Twitter)', placeholder: '@suaempresa' },
  { id: 'custom', label: 'Link', placeholder: 'https://linktr.ee/suaempresa' },
];

const UTM_SOURCE_PRESETS = ['flyer', 'balcao', 'evento', 'cartao', 'embalagem', 'vitrine'];
const UTM_MEDIUM_PRESETS = ['qrcode', 'impresso', 'placa', 'adesivo'];

export interface ProtocolFormProps {
  currentType: QRProtocolType;
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  pixValidation: { type: string; valid: boolean };
  whatsappSuggestions: string[];
  isSuggestingAi: boolean;
  onSuggestWhatsappWithAi: () => void;
  onPrefillCardFromVCard: () => void;
  onClearCurrentFields: () => void;
  onDownloadVcf: () => void;
  onDownloadIcs: () => void;
  canDownloadVcf: boolean;
  canDownloadIcs: boolean;
}

export const ProtocolForm: React.FC<ProtocolFormProps> = ({
  currentType,
  fields,
  setField,
  pixValidation,
  whatsappSuggestions,
  isSuggestingAi,
  onSuggestWhatsappWithAi,
  onPrefillCardFromVCard,
  onClearCurrentFields,
  onDownloadVcf,
  onDownloadIcs,
  canDownloadVcf,
  canDownloadIcs,
}) => {
  const [showWifiPassword, setShowWifiPassword] = useState(false);

  const activeTabInfo = PROTOCOL_TABS.find((x) => x.id === currentType);

  return (
    <section className="brutal-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-[var(--border-col)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 bg-[var(--accent)] text-[#0C0C0C] font-mono-tabular text-xs font-extrabold border border-[var(--border-col)]">
            01
          </span>
          <div>
            <h2 className="font-display text-base uppercase">
              Conteúdo · {activeTabInfo?.label}
            </h2>
            {activeTabInfo?.batch && (
              <p className="font-mono-tabular text-[11px] text-[var(--fg-muted)]">
                Aceita vários itens: digite 1 por linha para criar em lote
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onClearCurrentFields}
          aria-label={`Limpar campos de ${activeTabInfo?.label || currentType}`}
          className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
        >
          <Eraser className="w-3.5 h-3.5" />
          Limpar Campos
        </button>
      </div>

      {/* Formulário Dinâmico por Tipo */}
      {currentType === 'whatsapp' && (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="wa_numbers"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Número(s) de WhatsApp com DDD
            </label>
            <textarea
              id="wa_numbers"
              rows={3}
              value={fields.wa_numbers}
              onChange={(e) => setField('wa_numbers', e.target.value)}
              placeholder={'11999998888\n21988887777'}
              className="brutal-input w-full p-3 text-sm font-mono-tabular"
            />
            <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
              Números do Brasil com 10 ou 11 dígitos recebem o código +55 automaticamente. Para
              gerar vários códigos de uma vez, informe um número por linha.
            </p>
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="wa_message"
                className="block font-mono-tabular text-xs font-bold uppercase"
              >
                Mensagem Inicial Pronta (Opcional)
              </label>
              <button
                type="button"
                onClick={onSuggestWhatsappWithAi}
                disabled={isSuggestingAi}
                className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isSuggestingAi ? 'Criando ideias...' : 'Sugerir Frases com IA'}
              </button>
            </div>
            <input
              id="wa_message"
              type="text"
              value={fields.wa_message}
              onChange={(e) => setField('wa_message', e.target.value)}
              placeholder="Ex.: Olá! Vi o QR Code no balcão e gostaria de fazer um pedido."
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
            <p className="text-xs text-[var(--fg-muted)] mt-1.5">
              Toque em uma sugestão abaixo para preencher rapidamente:
            </p>
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {whatsappSuggestions.map((sug, i) => (
                <button
                  key={i}
                  type="button"
                  title={sug}
                  onClick={() => setField('wa_message', sug)}
                  className="min-h-[44px] px-3 py-1.5 text-xs bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C] transition-colors font-medium text-left"
                >
                  + &ldquo;{sug.length > 48 ? `${sug.slice(0, 48)}…` : sug}&rdquo;
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {currentType === 'url' && (
        <div className="space-y-2">
          <label
            htmlFor="url_list"
            className="block font-mono-tabular text-xs font-bold uppercase"
          >
            Endereço do Site, Cardápio Digital ou Rede Social
          </label>
          <textarea
            id="url_list"
            rows={4}
            value={fields.url_list}
            onChange={(e) => setField('url_list', e.target.value)}
            placeholder={'https://suaempresa.com.br/cardapio\nhttps://instagram.com/suaempresa'}
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Você pode digitar apenas <strong>seusite.com.br</strong> — adicionamos{' '}
            <code>https://</code> automaticamente. Dica: links mais curtos geram códigos menos
            densos, ideais para embalagens pequenas.
          </p>
        </div>
      )}

      {currentType === 'pix' && (
        <div className="space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label
                htmlFor="pix_key"
                className="font-mono-tabular text-xs font-bold uppercase"
              >
                Chave PIX do Recebedor
              </label>
              {fields.pix_key.trim() && (
                <span
                  className={`font-mono-tabular text-xs font-bold px-2 py-0.5 border border-[var(--border-col)] ${
                    pixValidation.valid
                      ? 'bg-emerald-400 text-[#0C0C0C]'
                      : 'bg-amber-300 text-[#0C0C0C]'
                  }`}
                >
                  {pixValidation.type}{' '}
                  {pixValidation.valid ? 'válida ✓' : '— confira os dígitos'}
                </span>
              )}
            </div>
            <input
              id="pix_key"
              type="text"
              value={fields.pix_key}
              onChange={(e) => setField('pix_key', e.target.value)}
              placeholder="Ex.: 12.345.678/0001-90, financeiro@loja.com.br ou celular com DDD"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
            />
            <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
              Aceita CPF, CNPJ, e-mail, celular brasileiro (com DDD) ou chave aleatória de 36
              caracteres. O código segue o padrão oficial do Banco Central (CRC16).
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pix_name"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Nome do Recebedor (Até 25 letras)
              </label>
              <input
                id="pix_name"
                type="text"
                maxLength={25}
                value={fields.pix_name}
                onChange={(e) => setField('pix_name', e.target.value)}
                placeholder="Ex.: STUDIO CAFE LTDA"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="pix_city"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Cidade do Recebedor (Até 15 letras)
              </label>
              <input
                id="pix_city"
                type="text"
                maxLength={15}
                value={fields.pix_city}
                onChange={(e) => setField('pix_city', e.target.value)}
                placeholder="Ex.: SAO PAULO"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pix_amount"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Valor em R$ (Opcional)
              </label>
              <input
                id="pix_amount"
                type="text"
                inputMode="decimal"
                value={fields.pix_amount}
                onChange={(e) => setField('pix_amount', e.target.value)}
                placeholder="Deixe vazio para o cliente digitar o valor"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="pix_txid"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Identificador do Pedido (Opcional)
              </label>
              <input
                id="pix_txid"
                type="text"
                maxLength={25}
                value={fields.pix_txid}
                onChange={(e) => setField('pix_txid', e.target.value)}
                placeholder="Ex.: MESA04 ou PEDIDO102"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Acentos são ajustados automaticamente para máxima compatibilidade com todos os bancos.
          </p>
        </div>
      )}

      {currentType === 'wifi' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wifi_ssid"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Nome da Rede Wi-Fi (SSID)
              </label>
              <input
                id="wifi_ssid"
                type="text"
                value={fields.wifi_ssid}
                onChange={(e) => setField('wifi_ssid', e.target.value)}
                placeholder="Ex.: Cafe_Clientes_5G"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <span className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                Tipo de Segurança
              </span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Segurança da rede Wi-Fi">
                {(
                  [
                    { id: 'WPA', label: 'WPA / WPA2' },
                    { id: 'WEP', label: 'WEP' },
                    { id: 'nopass', label: 'Sem Senha' },
                  ] as const
                ).map((enc) => (
                  <button
                    key={enc.id}
                    type="button"
                    aria-pressed={fields.wifi_enc === enc.id}
                    onClick={() => setField('wifi_enc', enc.id)}
                    className={`brutal-btn min-h-[44px] py-2 px-1.5 text-xs font-bold uppercase ${
                      fields.wifi_enc === enc.id
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    {enc.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Digite o nome exato da rede (respeitando maiúsculas e minúsculas). Dica: redes{' '}
            <strong>2.4 GHz</strong> têm maior alcance entre salas; redes <strong>5 GHz</strong> são
            mais rápidas próximas ao roteador.
          </p>

          {(fields.wifi_enc === 'nopass' || fields.wifi_enc === 'WEP') && (
            <div
              role="status"
              className="p-2.5 bg-amber-100 dark:bg-amber-950/60 border border-[var(--border-col)] text-xs font-mono-tabular"
            >
              {fields.wifi_enc === 'nopass'
                ? 'Rede aberta sem senha: ideal apenas para hotspots públicos isolados.'
                : 'O padrão WEP é antigo e vulnerável. Sempre que possível, configure seu roteador em WPA2/WPA3.'}
            </div>
          )}

          {fields.wifi_enc !== 'nopass' && (
            <div>
              <label
                htmlFor="wifi_pw"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Senha do Wi-Fi
              </label>
              <div className="relative">
                <input
                  id="wifi_pw"
                  type={showWifiPassword ? 'text' : 'password'}
                  value={fields.wifi_pw}
                  onChange={(e) => setField('wifi_pw', e.target.value)}
                  placeholder="Digite a senha exata da rede"
                  className="brutal-input w-full min-h-[44px] pl-3 pr-12 py-2 text-sm font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => setShowWifiPassword((v) => !v)}
                  aria-label={showWifiPassword ? 'Ocultar senha do Wi-Fi' : 'Mostrar senha do Wi-Fi'}
                  title={showWifiPassword ? 'Ocultar senha' : 'Mostrar senha'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  {showWifiPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[var(--fg-muted)] mt-1">
                Por segurança, a senha nunca fica gravada permanentemente no navegador (apenas nesta
                aba aberta).
              </p>
            </div>
          )}

          <label
            htmlFor="wifi_hidden"
            className="flex items-center gap-2.5 cursor-pointer pt-1 min-h-[44px]"
          >
            <input
              id="wifi_hidden"
              type="checkbox"
              checked={fields.wifi_hidden === 'true'}
              onChange={(e) => setField('wifi_hidden', e.target.checked ? 'true' : 'false')}
              className="w-4 h-4 accent-[#25D366]"
            />
            <span className="font-mono-tabular text-xs font-bold uppercase">
              Rede oculta (não aparece automaticamente na lista de Wi-Fi)
            </span>
          </label>
        </div>
      )}

      {currentType === 'vcard' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="vc_firstName"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Nome
              </label>
              <input
                id="vc_firstName"
                type="text"
                value={fields.vc_firstName}
                onChange={(e) => setField('vc_firstName', e.target.value)}
                placeholder="Ex.: Marina"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="vc_lastName"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Sobrenome
              </label>
              <input
                id="vc_lastName"
                type="text"
                value={fields.vc_lastName}
                onChange={(e) => setField('vc_lastName', e.target.value)}
                placeholder="Ex.: Cavalcanti"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="vc_phone"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Celular / WhatsApp
              </label>
              <input
                id="vc_phone"
                type="tel"
                value={fields.vc_phone}
                onChange={(e) => setField('vc_phone', e.target.value)}
                placeholder="Ex.: +55 11 99999-8888"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="vc_email"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                E-mail Profissional
              </label>
              <input
                id="vc_email"
                type="email"
                value={fields.vc_email}
                onChange={(e) => setField('vc_email', e.target.value)}
                placeholder="Ex.: marina@empresa.com.br"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="vc_org"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Empresa
              </label>
              <input
                id="vc_org"
                type="text"
                value={fields.vc_org}
                onChange={(e) => setField('vc_org', e.target.value)}
                placeholder="Ex.: Estúdio Horizonte"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="vc_title"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Cargo / Função
              </label>
              <input
                id="vc_title"
                type="text"
                value={fields.vc_title}
                onChange={(e) => setField('vc_title', e.target.value)}
                placeholder="Ex.: Diretora Comercial"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="vc_url"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Site ou Portfólio
              </label>
              <input
                id="vc_url"
                type="text"
                value={fields.vc_url}
                onChange={(e) => setField('vc_url', e.target.value)}
                placeholder="Ex.: https://suaempresa.com.br"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              disabled={!canDownloadVcf}
              onClick={onDownloadVcf}
              className="brutal-btn min-h-[44px] w-full py-2.5 px-3 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              Baixar Contato (.VCF)
            </button>
            <button
              type="button"
              onClick={onPrefillCardFromVCard}
              className="brutal-btn min-h-[44px] w-full py-2.5 px-3 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <CreditCard className="w-4 h-4 shrink-0" />
              Montar Cartão 90×50mm
            </button>
          </div>
        </div>
      )}

      {currentType === 'event' && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="ev_title"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Nome do Evento ou Compromisso
            </label>
            <input
              id="ev_title"
              type="text"
              value={fields.ev_title}
              onChange={(e) => setField('ev_title', e.target.value)}
              placeholder="Ex.: Workshop de Produto & Design"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ev_start"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Data e Hora de Início
              </label>
              <input
                id="ev_start"
                type={fields.ev_allday === 'true' ? 'date' : 'datetime-local'}
                value={
                  fields.ev_allday === 'true'
                    ? (fields.ev_start || '').slice(0, 10)
                    : fields.ev_start
                }
                onChange={(e) => setField('ev_start', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="ev_end"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Data e Hora de Término
              </label>
              <input
                id="ev_end"
                type={fields.ev_allday === 'true' ? 'date' : 'datetime-local'}
                value={
                  fields.ev_allday === 'true'
                    ? (fields.ev_end || '').slice(0, 10)
                    : fields.ev_end
                }
                onChange={(e) => setField('ev_end', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>
          <p className="text-xs text-[var(--fg-muted)]">
            Os horários usam o fuso atual do seu aparelho e são convertidos automaticamente para o
            formato universal de agendas (Google Agenda, Apple e Outlook).
          </p>
          <label
            htmlFor="ev_allday"
            className="flex items-center gap-2.5 cursor-pointer min-h-[44px]"
          >
            <input
              id="ev_allday"
              type="checkbox"
              checked={fields.ev_allday === 'true'}
              onChange={(e) => setField('ev_allday', e.target.checked ? 'true' : 'false')}
              className="w-4 h-4 accent-[#25D366]"
            />
            <span className="font-mono-tabular text-xs font-bold uppercase">
              Evento de dia inteiro (sem horário específico)
            </span>
          </label>
          <div>
            <label
              htmlFor="ev_loc"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Local ou Link da Transmissão
            </label>
            <input
              id="ev_loc"
              type="text"
              value={fields.ev_loc}
              onChange={(e) => setField('ev_loc', e.target.value)}
              placeholder="Ex.: Av. Paulista, 1000 - São Paulo ou link da videochamada"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="ev_desc"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Pauta ou Observações (Opcional)
            </label>
            <textarea
              id="ev_desc"
              rows={2}
              value={fields.ev_desc}
              onChange={(e) => setField('ev_desc', e.target.value)}
              placeholder="Ex.: Credenciamento 15 minutos antes na recepção principal."
              className="brutal-input w-full p-2.5 text-sm"
            />
          </div>
          <div className="pt-1">
            <button
              type="button"
              disabled={!canDownloadIcs}
              onClick={onDownloadIcs}
              className="brutal-btn min-h-[44px] w-full sm:w-auto px-4 py-2.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4 shrink-0" />
              Baixar Evento para Agenda (.ICS)
            </button>
          </div>
        </div>
      )}

      {currentType === 'email' && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="email_list"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              E-mail(s) de Destino (Um por linha)
            </label>
            <textarea
              id="email_list"
              rows={2}
              value={fields.email_list}
              onChange={(e) => setField('email_list', e.target.value)}
              placeholder={'contato@suaempresa.com.br\nsuporte@suaempresa.com.br'}
              className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="email_subject"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Assunto Sugerido
              </label>
              <input
                id="email_subject"
                type="text"
                value={fields.email_subject}
                onChange={(e) => setField('email_subject', e.target.value)}
                placeholder="Ex.: Solicitação de Orçamento"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="email_body"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Texto Inicial da Mensagem
              </label>
              <input
                id="email_body"
                type="text"
                value={fields.email_body}
                onChange={(e) => setField('email_body', e.target.value)}
                placeholder="Ex.: Olá, gostaria de mais informações sobre..."
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {currentType === 'sms' && (
        <div className="space-y-3">
          <div>
            <label
              htmlFor="sms_numbers"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Celular(es) de Destino com DDD (Um por linha)
            </label>
            <textarea
              id="sms_numbers"
              rows={2}
              value={fields.sms_numbers}
              onChange={(e) => setField('sms_numbers', e.target.value)}
              placeholder={'5511999998888\n5521988887777'}
              className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label
              htmlFor="sms_msg"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Mensagem de Texto (SMS)
            </label>
            <input
              id="sms_msg"
              type="text"
              value={fields.sms_msg}
              onChange={(e) => setField('sms_msg', e.target.value)}
              placeholder="Ex.: Confirmo minha presença no evento."
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      {currentType === 'tel' && (
        <div className="space-y-1.5">
          <label
            htmlFor="tel_numbers"
            className="block font-mono-tabular text-xs font-bold uppercase"
          >
            Telefone(s) para Ligação Direta (DDD + Número)
          </label>
          <textarea
            id="tel_numbers"
            rows={3}
            value={fields.tel_numbers}
            onChange={(e) => setField('tel_numbers', e.target.value)}
            placeholder={'1133334444\n11999998888'}
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
          <p className="text-xs text-[var(--fg-muted)]">
            Ao apontar a câmera, o celular abre o discador com o número preenchido para ligar.
          </p>
        </div>
      )}

      {currentType === 'geo' && (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="geo_lat"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Latitude (-90 a 90)
              </label>
              <input
                id="geo_lat"
                type="text"
                inputMode="decimal"
                value={fields.geo_lat}
                onChange={(e) => setField('geo_lat', e.target.value)}
                placeholder="-23.5614"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="geo_lng"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Longitude (-180 a 180)
              </label>
              <input
                id="geo_lng"
                type="text"
                inputMode="decimal"
                value={fields.geo_lng}
                onChange={(e) => setField('geo_lng', e.target.value)}
                placeholder="-46.6559"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="geo_label"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Nome do Local (Referência)
              </label>
              <input
                id="geo_label"
                type="text"
                value={fields.geo_label}
                onChange={(e) => setField('geo_label', e.target.value)}
                placeholder="Ex.: Loja Matriz - Paulista"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <p className="text-xs text-[var(--fg-muted)] leading-relaxed">
            Dica: no Google Maps, clique com o botão direito sobre o local desejado para copiar a
            latitude e a longitude exatas (com sinal negativo no Brasil).
          </p>
        </div>
      )}

      {currentType === 'social' && (() => {
        const platform = (fields.social_platform as SocialPlatform) || 'instagram';
        const currentPlatformInfo =
          SOCIAL_PLATFORMS.find((p) => p.id === platform) || SOCIAL_PLATFORMS[0];
        const previewSocial = buildSocialUrl(platform, fields.social_handle || '');
        return (
          <div className="space-y-4">
            <div>
              <span className="block font-mono-tabular text-xs font-bold uppercase mb-1.5">
                Escolha a Rede Social
              </span>
              <div
                className="grid grid-cols-2 sm:grid-cols-3 gap-1.5"
                role="group"
                aria-label="Plataforma de rede social"
              >
                {SOCIAL_PLATFORMS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={platform === p.id}
                    onClick={() => setField('social_platform', p.id)}
                    className={`brutal-btn min-h-[44px] py-2 px-2.5 text-xs font-bold uppercase ${
                      platform === p.id
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="social_handle"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                {platform === 'custom' ? 'Link da Bio ou Rede Social' : 'Nome de Usuário (@) ou URL'}
              </label>
              <input
                id="social_handle"
                type="text"
                value={fields.social_handle || ''}
                onChange={(e) => setField('social_handle', e.target.value)}
                placeholder={currentPlatformInfo.placeholder}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
              <p className="text-xs text-[var(--fg-muted)] mt-1 leading-relaxed">
                Digite apenas o <strong>@usuario</strong> (montamos o link oficial HTTPS automaticamente)
                ou cole o endereço completo do perfil.
              </p>
            </div>

            {previewSocial && (
              <div className="p-2.5 bg-[var(--surface-2)] border border-[var(--border-col)] text-xs font-mono-tabular break-all">
                <span className="font-bold uppercase text-[var(--fg-muted)] mr-1.5">
                  Link gerado:
                </span>
                <span>{previewSocial}</span>
              </div>
            )}
          </div>
        );
      })()}

      {currentType === 'review' && (() => {
        const previewReview = buildGoogleReviewUrl(fields.review_input || '');
        return (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="review_input"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Link de Avaliação ou Place ID do Google
              </label>
              <input
                id="review_input"
                type="text"
                value={fields.review_input || ''}
                onChange={(e) => setField('review_input', e.target.value)}
                placeholder="Ex.: https://g.page/r/SuaEmpresa/review ou ChIJ..."
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>

            <div className="p-3 bg-[var(--surface-2)] border border-[var(--border-col)] text-xs leading-relaxed space-y-1">
              <div className="font-mono-tabular font-bold uppercase">
                Onde copiar no Google Perfil da Empresa?
              </div>
              <p className="text-[var(--fg-muted)]">
                1. Busque o nome do seu negócio logado no Google · 2. Clique em{' '}
                <strong>Pedir avaliações</strong> · 3. Copie o link curto{' '}
                <code>g.page/r/...</code> e cole acima (ou informe diretamente seu{' '}
                <code>Place ID</code> começando com <code>ChIJ...</code>).
              </p>
            </div>

            {previewReview && (
              <div className="p-2.5 bg-[var(--surface-2)] border border-[var(--border-col)] text-xs font-mono-tabular break-all">
                <span className="font-bold uppercase text-[var(--fg-muted)] mr-1.5">
                  Destino:
                </span>
                <span>{previewReview}</span>
              </div>
            )}
          </div>
        );
      })()}

      {currentType === 'utm' && (() => {
        const previewUtm = buildUtmUrl({
          url: fields.utm_url || '',
          source: fields.utm_source || '',
          medium: fields.utm_medium || '',
          campaign: fields.utm_campaign || '',
          content: fields.utm_content || '',
        });
        return (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="utm_url"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                URL de Destino da Campanha
              </label>
              <input
                id="utm_url"
                type="text"
                value={fields.utm_url || ''}
                onChange={(e) => setField('utm_url', e.target.value)}
                placeholder="Ex.: https://suaempresa.com.br/promocao"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="utm_source"
                  className="block font-mono-tabular text-xs font-bold uppercase"
                >
                  Origem (utm_source)
                </label>
                <input
                  id="utm_source"
                  type="text"
                  value={fields.utm_source || ''}
                  onChange={(e) => setField('utm_source', e.target.value)}
                  placeholder="Ex.: flyer, balcao, evento"
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                />
                <div className="flex flex-wrap gap-1">
                  {UTM_SOURCE_PRESETS.map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setField('utm_source', src)}
                      className="min-h-[44px] px-2.5 py-1.5 text-[11px] font-mono-tabular font-bold bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C]"
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="utm_medium"
                  className="block font-mono-tabular text-xs font-bold uppercase"
                >
                  Meio (utm_medium)
                </label>
                <input
                  id="utm_medium"
                  type="text"
                  value={fields.utm_medium || ''}
                  onChange={(e) => setField('utm_medium', e.target.value)}
                  placeholder="Ex.: qrcode, impresso"
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                />
                <div className="flex flex-wrap gap-1">
                  {UTM_MEDIUM_PRESETS.map((med) => (
                    <button
                      key={med}
                      type="button"
                      onClick={() => setField('utm_medium', med)}
                      className="min-h-[44px] px-2.5 py-1.5 text-[11px] font-mono-tabular font-bold bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C]"
                    >
                      {med}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="utm_campaign"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Campanha (utm_campaign)
                </label>
                <input
                  id="utm_campaign"
                  type="text"
                  value={fields.utm_campaign || ''}
                  onChange={(e) => setField('utm_campaign', e.target.value)}
                  placeholder="Ex.: lancamento_verao_2026"
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                />
              </div>

              <div>
                <label
                  htmlFor="utm_content"
                  className="block font-mono-tabular text-xs font-bold uppercase mb-1"
                >
                  Variação / Peça (utm_content · Opcional)
                </label>
                <input
                  id="utm_content"
                  type="text"
                  value={fields.utm_content || ''}
                  onChange={(e) => setField('utm_content', e.target.value)}
                  placeholder="Ex.: placa_caixa_01"
                  className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
                />
              </div>
            </div>

            {previewUtm && (
              <div className="p-2.5 bg-[var(--surface-2)] border border-[var(--border-col)] text-xs font-mono-tabular break-all space-y-1">
                <div className="font-bold uppercase text-[var(--fg-muted)]">
                  Prévia do Link Rastreável (Google Analytics / GA4):
                </div>
                <div>{previewUtm}</div>
              </div>
            )}
          </div>
        );
      })()}

      {currentType === 'text' && (
        <div className="space-y-1.5">
          <label
            htmlFor="text_content"
            className="block font-mono-tabular text-xs font-bold uppercase"
          >
            Texto Livre, Patrimônio ou Código de Série
          </label>
          <textarea
            id="text_content"
            rows={4}
            value={fields.text_content}
            onChange={(e) => setField('text_content', e.target.value)}
            placeholder={'PATRIMONIO-2026-001\nLOTE-EXPEDICAO-002'}
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
          <p className="text-xs text-[var(--fg-muted)]">
            Funciona sem internet ao escanear. Coloque um código por linha para gerar etiquetas em
            lote.
          </p>
        </div>
      )}
    </section>
  );
};
