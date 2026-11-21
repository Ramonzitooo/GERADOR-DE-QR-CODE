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
} from 'lucide-react';
import { QRProtocolType } from '../utils/qrProtocols';

export interface ProtocolTabInfo {
  id: QRProtocolType;
  label: string;
  accent: string;
  batch: boolean;
  icon: React.FC<{ className?: string }>;
}

export const PROTOCOL_TABS: ProtocolTabInfo[] = [
  { id: 'whatsapp', label: 'WhatsApp', accent: '#25D366', batch: true, icon: MessageSquare },
  { id: 'url', label: 'URL / Link', accent: '#00CFFF', batch: true, icon: LinkIcon },
  { id: 'pix', label: 'PIX Bacen', accent: '#32BCAD', batch: false, icon: Landmark },
  { id: 'vcard', label: 'vCard', accent: '#A78BFA', batch: false, icon: UserSquare2 },
  { id: 'wifi', label: 'Wi-Fi', accent: '#FACC15', batch: false, icon: Wifi },
  { id: 'event', label: 'Evento', accent: '#F43F5E', batch: false, icon: Calendar },
  { id: 'email', label: 'E-mail', accent: '#FB923C', batch: true, icon: Mail },
  { id: 'sms', label: 'SMS', accent: '#F472B6', batch: true, icon: MessageCircle },
  { id: 'tel', label: 'Telefone', accent: '#60A5FA', batch: true, icon: Phone },
  { id: 'geo', label: 'Local / GPS', accent: '#34D399', batch: false, icon: MapPin },
  { id: 'text', label: 'Texto Livre', accent: '#94A3B8', batch: true, icon: FileText },
];

export interface ProtocolFormProps {
  currentType: QRProtocolType;
  fields: Record<string, string>;
  setField: (key: string, value: string) => void;
  pixValidation: { type: string; valid: boolean };
  whatsappSuggestions: string[];
  isSuggestingAi: boolean;
  onSuggestWhatsappWithAi: () => void;
  onPrefillCardFromVCard: () => void;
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
}) => {
  const [showWifiPassword, setShowWifiPassword] = useState(false);

  const activeTabInfo = PROTOCOL_TABS.find((x) => x.id === currentType);

  return (
    <section className="brutal-card p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 border-b-2 border-[var(--border-col)] pb-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 bg-[var(--accent)] text-[#0C0C0C] font-mono-tabular text-xs font-extrabold border border-[var(--border-col)]">
            01
          </span>
          <h2 className="font-display text-base uppercase">
            Configuração · {activeTabInfo?.label}
          </h2>
        </div>
        {activeTabInfo?.batch && (
          <span className="font-mono-tabular text-xs text-[var(--fg-muted)]">
            Suporta Múltiplos Itens (1 por linha)
          </span>
        )}
      </div>

      {/* Formulário Dinâmico por Tipo */}
      {currentType === 'whatsapp' && (
        <div className="space-y-4">
          <div>
            <label
              htmlFor="wa_numbers"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Número(s) de WhatsApp (DDD + Número)
            </label>
            <textarea
              id="wa_numbers"
              rows={3}
              value={fields.wa_numbers}
              onChange={(e) => setField('wa_numbers', e.target.value)}
              placeholder="11999998888&#10;5521988887777"
              className="brutal-input w-full p-3 text-sm font-mono-tabular"
            />
            <p className="text-xs text-[var(--fg-muted)] mt-1">
              Dica: números brasileiros de 10 ou 11 dígitos recebem o prefixo +55 automaticamente.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label
                htmlFor="wa_message"
                className="block font-mono-tabular text-xs font-bold uppercase"
              >
                Mensagem Pronta (Opcional)
              </label>
              <button
                type="button"
                onClick={onSuggestWhatsappWithAi}
                disabled={isSuggestingAi}
                className="brutal-btn min-h-[44px] px-3 py-1.5 bg-[var(--surface)] text-xs font-bold uppercase flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {isSuggestingAi ? 'Gerando...' : 'Sugerir com IA'}
              </button>
            </div>
            <input
              id="wa_message"
              type="text"
              value={fields.wa_message}
              onChange={(e) => setField('wa_message', e.target.value)}
              placeholder="Olá! Vi seu QR Code e gostaria de atendimento."
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {whatsappSuggestions.map((sug, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setField('wa_message', sug)}
                  className="min-h-[44px] px-3 py-1.5 text-xs bg-[var(--surface-2)] border border-[var(--border-col)] hover:bg-[var(--accent)] hover:text-[#0C0C0C] transition-colors font-medium text-left"
                >
                  + &ldquo;{sug.slice(0, 38)}...&rdquo;
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {currentType === 'url' && (
        <div className="space-y-3">
          <label
            htmlFor="url_list"
            className="block font-mono-tabular text-xs font-bold uppercase"
          >
            Endereço(s) Web (Um por linha para lote)
          </label>
          <textarea
            id="url_list"
            rows={4}
            value={fields.url_list}
            onChange={(e) => setField('url_list', e.target.value)}
            placeholder="https://seusite.com.br&#10;https://instagram.com/suaempresa"
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
        </div>
      )}

      {currentType === 'pix' && (
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="pix_key"
                className="font-mono-tabular text-xs font-bold uppercase"
              >
                Chave PIX (CPF, CNPJ, Celular, E-mail ou Aleatória)
              </label>
              {fields.pix_key.trim() && (
                <span
                  className={`font-mono-tabular text-xs font-bold px-2 py-0.5 border border-[var(--border-col)] ${
                    pixValidation.valid
                      ? 'bg-emerald-500 text-[#0C0C0C]'
                      : 'bg-amber-400 text-[#0C0C0C]'
                  }`}
                >
                  {pixValidation.type} {pixValidation.valid ? '✓' : 'Verificar'}
                </span>
              )}
            </div>
            <input
              id="pix_key"
              type="text"
              value={fields.pix_key}
              onChange={(e) => setField('pix_key', e.target.value)}
              placeholder="CPF, CNPJ, e-mail, telefone ou EVP"
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pix_name"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Nome do Beneficiário (Máx 25)
              </label>
              <input
                id="pix_name"
                type="text"
                maxLength={25}
                value={fields.pix_name}
                onChange={(e) => setField('pix_name', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="pix_city"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Cidade (Sem acentos, Máx 15)
              </label>
              <input
                id="pix_city"
                type="text"
                maxLength={15}
                value={fields.pix_city}
                onChange={(e) => setField('pix_city', e.target.value)}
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
                Valor R$ (Opcional)
              </label>
              <input
                id="pix_amount"
                type="text"
                value={fields.pix_amount}
                onChange={(e) => setField('pix_amount', e.target.value)}
                placeholder="0,00"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="pix_txid"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Identificador TXID (Opcional)
              </label>
              <input
                id="pix_txid"
                type="text"
                maxLength={25}
                value={fields.pix_txid}
                onChange={(e) => setField('pix_txid', e.target.value)}
                placeholder="***"
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
          </div>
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
                Nome da Rede (SSID)
              </label>
              <input
                id="wifi_ssid"
                type="text"
                value={fields.wifi_ssid}
                onChange={(e) => setField('wifi_ssid', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <span className="block font-mono-tabular text-xs font-bold uppercase mb-1">
                Criptografia
              </span>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Criptografia Wi-Fi">
                {(['WPA', 'WEP', 'nopass'] as const).map((enc) => (
                  <button
                    key={enc}
                    type="button"
                    aria-pressed={fields.wifi_enc === enc}
                    onClick={() => setField('wifi_enc', enc)}
                    className={`brutal-btn min-h-[44px] py-2 text-xs font-bold uppercase ${
                      fields.wifi_enc === enc
                        ? 'bg-[var(--accent)] text-[#0C0C0C]'
                        : 'bg-[var(--surface)]'
                    }`}
                  >
                    {enc === 'nopass' ? 'Aberta' : enc}
                  </button>
                ))}
              </div>
            </div>
          </div>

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
                  placeholder="Senha da rede"
                  className="brutal-input w-full min-h-[44px] pl-3 pr-12 py-2 text-sm font-mono-tabular"
                />
                <button
                  type="button"
                  onClick={() => setShowWifiPassword((v) => !v)}
                  aria-label={showWifiPassword ? 'Ocultar senha do Wi-Fi' : 'Mostrar senha do Wi-Fi'}
                  className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] flex items-center justify-center text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  {showWifiPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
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
              Rede Wi-Fi Oculta (SSID não transmitido publicamente)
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
                type="text"
                value={fields.vc_phone}
                onChange={(e) => setField('vc_phone', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm font-mono-tabular"
              />
            </div>
            <div>
              <label
                htmlFor="vc_email"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                E-mail
              </label>
              <input
                id="vc_email"
                type="email"
                value={fields.vc_email}
                onChange={(e) => setField('vc_email', e.target.value)}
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
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="vc_title"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Cargo
              </label>
              <input
                id="vc_title"
                type="text"
                value={fields.vc_title}
                onChange={(e) => setField('vc_title', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="vc_url"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Site
              </label>
              <input
                id="vc_url"
                type="text"
                value={fields.vc_url}
                onChange={(e) => setField('vc_url', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="pt-2">
            <button
              type="button"
              onClick={onPrefillCardFromVCard}
              className="brutal-btn min-h-[44px] w-full py-2.5 px-3 bg-[#FACC15] text-[#0C0C0C] text-xs font-bold uppercase flex items-center justify-center gap-2"
            >
              <CreditCard className="w-4 h-4" />
              Montar Cartão de Visita 90×50mm com este Contato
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
              Título do Evento
            </label>
            <input
              id="ev_title"
              type="text"
              value={fields.ev_title}
              onChange={(e) => setField('ev_title', e.target.value)}
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="ev_start"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Início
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
                Término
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
              Evento de Dia Inteiro (All-Day)
            </span>
          </label>
          <div>
            <label
              htmlFor="ev_loc"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Localização ou Link
            </label>
            <input
              id="ev_loc"
              type="text"
              value={fields.ev_loc}
              onChange={(e) => setField('ev_loc', e.target.value)}
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="ev_desc"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Descrição / Pauta (Opcional)
            </label>
            <textarea
              id="ev_desc"
              rows={2}
              value={fields.ev_desc}
              onChange={(e) => setField('ev_desc', e.target.value)}
              placeholder="Detalhes opcionais sobre o evento..."
              className="brutal-input w-full p-2.5 text-sm"
            />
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
              Destinatário(s) (Um por linha)
            </label>
            <textarea
              id="email_list"
              rows={2}
              value={fields.email_list}
              onChange={(e) => setField('email_list', e.target.value)}
              className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="email_subject"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Assunto
              </label>
              <input
                id="email_subject"
                type="text"
                value={fields.email_subject}
                onChange={(e) => setField('email_subject', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="email_body"
                className="block font-mono-tabular text-xs font-bold uppercase mb-1"
              >
                Mensagem
              </label>
              <input
                id="email_body"
                type="text"
                value={fields.email_body}
                onChange={(e) => setField('email_body', e.target.value)}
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
              Números para SMS (Um por linha)
            </label>
            <textarea
              id="sms_numbers"
              rows={2}
              value={fields.sms_numbers}
              onChange={(e) => setField('sms_numbers', e.target.value)}
              className="brutal-input w-full p-2.5 text-sm font-mono-tabular"
            />
          </div>
          <div>
            <label
              htmlFor="sms_msg"
              className="block font-mono-tabular text-xs font-bold uppercase mb-1"
            >
              Texto da Mensagem
            </label>
            <input
              id="sms_msg"
              type="text"
              value={fields.sms_msg}
              onChange={(e) => setField('sms_msg', e.target.value)}
              className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
            />
          </div>
        </div>
      )}

      {currentType === 'tel' && (
        <div>
          <label
            htmlFor="tel_numbers"
            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
          >
            Número(s) de Telefone para Discagem Direta
          </label>
          <textarea
            id="tel_numbers"
            rows={3}
            value={fields.tel_numbers}
            onChange={(e) => setField('tel_numbers', e.target.value)}
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
        </div>
      )}

      {currentType === 'geo' && (
        <div className="space-y-2">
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
                Rótulo do Local
              </label>
              <input
                id="geo_label"
                type="text"
                value={fields.geo_label}
                onChange={(e) => setField('geo_label', e.target.value)}
                className="brutal-input w-full min-h-[44px] px-3 py-2 text-sm"
              />
            </div>
          </div>
        </div>
      )}

      {currentType === 'text' && (
        <div>
          <label
            htmlFor="text_content"
            className="block font-mono-tabular text-xs font-bold uppercase mb-1"
          >
            Texto Livre ou Códigos de Série (Um por linha para lote)
          </label>
          <textarea
            id="text_content"
            rows={4}
            value={fields.text_content}
            onChange={(e) => setField('text_content', e.target.value)}
            className="brutal-input w-full p-3 text-sm font-mono-tabular"
          />
        </div>
      )}
    </section>
  );
};
