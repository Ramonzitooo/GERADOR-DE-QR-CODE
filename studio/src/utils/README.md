# Studio Core Utilities (`studio/src/utils`)

## Overview
Pure functional core for ISO/IEC 18004 QR Code matrix computation, Reed-Solomon GF(256) error correction, custom vector SVG rendering, WCAG 2.2 AA relative luminance contrast calculation, and standardized RFC/EMVCo payload builders and reverse parsers (`qrEngine.ts` and `qrProtocols.ts`).

## Interface
- `[qrEngine.ts:ErrorCorrectionLevel]` — Type `'L' | 'M' | 'Q' | 'H'`
- `[qrEngine.ts:ModuleStyle]` — Type `'square' | 'rounded' | 'dots'`
- `[qrEngine.ts:EyeStyle]` — Type `'square' | 'rounded' | 'circle'`
- `[qrEngine.ts:FrameStyle]` — Type `'none' | 'badge-bottom' | 'badge-top' | 'brutalist-card' | 'minimal-card'`
- `[qrEngine.ts:QRMatrix]` — Interface `{ modules: boolean[][]; size: number; version: number; ecl: ErrorCorrectionLevel }`
- `[qrEngine.ts:QRRenderOptions]` — Interface `{ width?: number; height?: number; margin?: number; color?: string; background?: string; transparentBg?: boolean; moduleStyle?: ModuleStyle; eyeStyle?: EyeStyle; logoDataUrl?: string | null; frameStyle?: FrameStyle; frameText?: string; ecl?: ErrorCorrectionLevel }`
- `[qrEngine.ts:utf8Encode]` — `(text: string): number[]`
- `[qrEngine.ts:makeQR]` — `(text: string, eclInput?: ErrorCorrectionLevel): QRMatrix`
- `[qrEngine.ts:isFinderPattern]` — `(r: number, c: number, size: number): boolean`
- `[qrEngine.ts:QRMatrixIntegrityResult]` — Interface `{ valid: boolean; reason?: string; version?: number; size?: number; ecl?: ErrorCorrectionLevel }`
- `[qrEngine.ts:validateQrMatrixIntegrity]` — `(qrData: QRMatrix | null | undefined): QRMatrixIntegrityResult`
- `[qrEngine.ts:sanitizeSvg]` — `(svg: string): string`
- `[qrEngine.ts:getRelativeLuminance]` — `(hexColor: string): number`
- `[qrEngine.ts:calculateContrastRatio]` — `(fgHex: string, bgHex: string, transparentBg?: boolean): number`
- `[qrEngine.ts:renderCustomSvg]` — `(qrData: QRMatrix, options?: QRRenderOptions): string`
- `[qrEngine.ts:generateQrSvgString]` — `(payload: string, options?: QRRenderOptions): string`
- `[qrProtocols.ts:QRProtocolType]` — Type `'whatsapp' | 'url' | 'pix' | 'wifi' | 'vcard' | 'event' | 'email' | 'sms' | 'tel' | 'geo' | 'text'`
- `[qrProtocols.ts:PixInput]` — Interface `{ key: string; name: string; city: string; amount?: string; txid?: string }`
- `[qrProtocols.ts:WifiInput]` — Interface `{ ssid: string; password?: string; encryption: 'WPA' | 'WEP' | 'nopass'; hidden?: boolean }`
- `[qrProtocols.ts:VCardInput]` — Interface `{ firstName: string; lastName?: string; phone?: string; email?: string; org?: string; title?: string; url?: string; version?: '3.0' | '4.0' }`
- `[qrProtocols.ts:EventInput]` — Interface `{ title: string; start: string; end?: string; location?: string; description?: string; allDay?: boolean }`
- `[qrProtocols.ts:BusinessCardContact]` — Interface `{ fullName: string; jobTitle: string; company: string; phone: string; email: string; website: string; accentColor?: string; cardTheme?: 'brutalist-light' | 'executive-dark' | 'industrial-yellow' | 'emerald-studio'; qrTarget?: 'vcard' | 'whatsapp' }`
- `[qrProtocols.ts:ParsedPayloadFields]` — Interface `{ type: QRProtocolType; fields: Record<string, string> }`
- `[qrProtocols.ts:isSafeUrlScheme]` — `(url: string): boolean`
- `[qrProtocols.ts:buildMailto]` — `(to: string, sub?: string, body?: string): string`
- `[qrProtocols.ts:buildSms]` — `(num: string, msg?: string): string`
- `[qrProtocols.ts:formatPhone]` — `(num: string): string`
- `[qrProtocols.ts:normalizeWhatsappNumber]` — `(raw: string): string`
- `[qrProtocols.ts:buildWhatsappUrl]` — `(rawPhone: string, message?: string): string`
- `[qrProtocols.ts:buildVCard]` — `(input: VCardInput): string`
- `[qrProtocols.ts:buildICalendar]` — `(input: EventInput): string`
- `[qrProtocols.ts:buildWifi]` — `(input: WifiInput): string`
- `[qrProtocols.ts:crc16]` — `(str: string): string`
- `[qrProtocols.ts:parsePixAmount]` — `(amt?: string): number`
- `[qrProtocols.ts:validateCPF]` — `(cpf: string): boolean`
- `[qrProtocols.ts:validateCNPJ]` — `(cnpj: string): boolean`
- `[qrProtocols.ts:detectPixKey]` — `(key: string): { type: 'CPF' | 'CNPJ' | 'E-mail' | 'Telefone' | 'Aleatória' | 'Vazia' | 'Desconhecida'; valid: boolean }`
- `[qrProtocols.ts:buildPix]` — `(input: PixInput): string`
- `[qrProtocols.ts:detectPayloadType]` — `(str: string): QRProtocolType`
- `[qrProtocols.ts:parseEmvTlv]` — `(str: string): Record<string, string>`
- `[qrProtocols.ts:parseScannedPayloadToFields]` — `(payload: string): ParsedPayloadFields`
- `[qrProtocols.ts:splitCsvLine]` — `(line: string): string[]`
- `[qrProtocols.ts:parseBatchItemsFromText]` — `(text: string, typeKey: QRProtocolType): string[]`
- `[qrProtocols.ts:renderBusinessCardSvg]` — `(contact: BusinessCardContact, qrSvgInner: string, includeCropMarks?: boolean): string`
- `[qrProtocols.ts:sanitizeCsvCell]` — `(val: string | number | null | undefined): string`
- `[qrProtocols.ts:CsvHistoryItem]` — Interface `{ id: string; type: string; source: string; label: string; payload: string; timestamp: number }`
- `[qrProtocols.ts:formatHistoryCsv]` — `(items: CsvHistoryItem[]): string`
- `[aiHelper.ts:getGeminiApiKey]` — `(): string`
- `[aiHelper.ts:setGeminiApiKey]` — `(key: string): void`
- `[aiHelper.ts:hasGeminiApiKey]` — `(): boolean`
- `[aiHelper.ts:explainPayloadWithAi]` — `(payload: string): Promise<string>`
- `[aiHelper.ts:suggestWhatsappMessagesWithAi]` — `(contexto: string): Promise<string[]>`

## Invariants
- `[qrEngine.ts:glog]` Throws `Error('glog(n)')` when `n < 1`.
- `[qrEngine.ts:makeQR]` Encodes UTF-8 byte mode payloads across QR versions 1..20 (`moduleCount = version * 4 + 17`), throwing an `Error` if `version > 20`; sets the ISO 18004 dark module at `modules[moduleCount - 8][8] = true`, embeds 18-bit BCH version info for `version >= 7`, and evaluates all 8 mask patterns (`0..7`) via `getLostPoint` to apply the minimum-penalty mask.
- `[qrEngine.ts:renderCustomSvg]` Only accepts `options.logoDataUrl` matching `/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i` (otherwise `null`), truncates `frameText` to 32 chars with XML entity escaping, and omits non-finder modules overlapping the central logo badge region (`logoDim = qrUnits * 0.18`, `badgeDim = logoDim * 1.18`).
- `[qrEngine.ts:generateQrSvgString]` Forces `ErrorCorrectionLevel` `'H'` whenever `options.logoDataUrl` is truthy (`options.logoDataUrl ? 'H' : options.ecl || 'M'`).
- `[qrProtocols.ts:isSafeUrlScheme]` Rejects empty strings and URLs starting with `javascript:`, `data:`, `vbscript:`, `file:`, or `about:` (case-insensitive).
- `[qrProtocols.ts:normalizeWhatsappNumber]` Strips non-digits and prepends country code `'55'` when the digit count is 10 or 11.
- `[qrProtocols.ts:buildVCard]` Escapes `\`, `;`, `,`, and newlines, wraps output in `BEGIN:VCARD` / `END:VCARD` (default `VERSION:4.0`), and formats v4.0 `TEL` with `tel:+` prefix.
- `[qrProtocols.ts:buildICalendar]` Joins VCALENDAR 2.0 / VEVENT lines with CRLF (`\r\n`) and formats dates in UTC (`YYYYMMDDTHHmmssZ` or `VALUE=DATE:YYYYMMDD` when `allDay` is true).
- `[qrProtocols.ts:buildWifi]` Escapes `\`, `;`, `:`, `,`, and `"` in SSID and password, omitting `P:` when `encryption === 'nopass'`.
- `[qrProtocols.ts:crc16]` Computes 4-character uppercase hexadecimal CRC-16/CCITT-FALSE (polynomial `0x1021`, initial value `0xFFFF`).
- `[qrProtocols.ts:validateCPF]` Requires exactly 11 digits not all identical and validates both modulo-11 check digits.
- `[qrProtocols.ts:validateCNPJ]` Requires exactly 14 digits not all identical and validates both modulo-11 check digits.
- `[qrProtocols.ts:buildPix]` Normalizes merchant name (NFD ASCII uppercase alphanumeric/space, max 25 chars, default `'BENEFICIARIO'`) and city (max 15 chars, default `'BRASIL'`), sanitizes `txid` to alphanumeric max 25 chars (default `'***'`), builds EMVCo TLV with GUI `'BR.GOV.BCB.PIX'`, currency `'986'`, country `'BR'`, and appends `'6304'` + `crc16`.
- `[qrProtocols.ts:parseBatchItemsFromText]` Caps input at 5000 lines, deduplicates entries via `Set`, and filters cells by protocol rules (`8..15` digits for whatsapp/tel/sms, `isSafeUrlScheme` containing `.` or `:` for url, email regex for email).
- `[qrProtocols.ts:renderBusinessCardSvg]` XML-escapes contact text fields and renders a `1063x591px` SVG canvas (plus `36px` bleed per side when `includeCropMarks` is true).
- `[qrEngine.ts:validateQrMatrixIntegrity]` Verifies `size >= 21`, `(size - 17) % 4 === 0`, dark module at `[size - 8][8]`, finder centers at `(3,3)`, `(3,size-4)`, `(size-4,3)`, and white 8-module finder separators.
- `[qrEngine.ts:sanitizeSvg]` Strips `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, `<audio>`, `<video>`, `on*` event attributes, `xlink:href`, and `javascript:` URIs.
- `[qrProtocols.ts:sanitizeCsvCell]` Prefixes cells starting with `=`, `+`, `-`, `@`, `\t`, or `\r` with `'` (OWASP CWE-1236) and wraps in RFC 4180 double quotes.
- `[aiHelper.ts:explainPayloadWithAi]` Requires a non-empty key in `localStorage` (`qrpro-gemini-key`) and sends the key via `x-goog-api-key` header to `gemini-2.5-flash`.

## Side Effects
- `[aiHelper.ts:getGeminiApiKey]` / `[aiHelper.ts:setGeminiApiKey]` Reads and writes `'qrpro-gemini-key'` in `localStorage`.
- `[aiHelper.ts:explainPayloadWithAi]` / `[aiHelper.ts:suggestWhatsappMessagesWithAi]` Executes HTTPS `POST` requests to `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` when explicitly triggered by the user.

## Verification
- Run: `npx tsx --test src/utils/qrEngine.test.ts` (from `studio/`)
