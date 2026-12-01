# QR PRO — Especificação Técnica, Regras de Negócio e Design System (GEMINI.md)

> **Documento Oficial de Engenharia, Regras de Negócio, Telas e Design System do QR PRO (v4.2+)**  
> *Versão do Documento: 3.2 | Data: Novembro de 2026 | Arquitetura: 100% Client-Side / Dual Runtime (`src/` Vanilla PWA + `studio/` React 19) / Neo-Brutalist*

---

## 1. Visão Geral do Projeto

O **QR PRO** é uma aplicação web progressiva (PWA) para **geração, customização gráfica, criação de cartões de visita a 300 DPI, impressão de placas de balcão e decodificação óptica com Escudo Anti-Phishing e Conferência PIX Transparente**.

O repositório mantém duas apresentações client-side sincronizadas sobre o mesmo motor matemático ISO/IEC 18004 (Reed-Solomon em corpo finito GF(256)) e as mesmas regras de negócio:
1. **Vanilla PWA ([`./src`](./src/README.md))**: Aplicação single-file sem etapa de build ([`src/qr-pro.html`](./src/qr-pro.html)) com Web Worker inline (`#qr-engine-core`) e módulo opcional de assistência via IA ([`src/ai-helper.js`](./src/ai-helper.js)).
2. **React 19 Studio ([`./studio`](./studio/README.md))**: Aplicação modular em React 19, TypeScript, Vite e Tailwind CSS v4 ([`studio/src/App.tsx`](./studio/src/App.tsx)), com motor puro isolado em [`studio/src/utils/`](./studio/src/utils/README.md) e suíte de testes unitários via CLI.

### 1.1 Pilares Fundamentais
- **Armazenamento Local (Sem Telemetria)**: Dados gerados, escaneados e importados permanecem na memória do navegador, `localStorage` (`qrpro_history_v1`, `qrpro-*`) e `sessionStorage` (`qrpro-wifi_pw`, `qrpro-gemini-key` por padrão), sem transmissão a servidores externos — exceto quando o usuário aciona manualmente o assistente opcional da API Google Gemini (`src/ai-helper.js` / `studio/src/utils/aiHelper.ts`) com mascaramento prévio de credenciais.
- **Operação Offline-First Resiliente**: Através dos Service Workers [`sw.js`](./sw.js) (`qr-pro-pwa-v4.0`) e [`studio/public/sw.js`](./studio/public/sw.js) (`qrpro-studio-v4.3`), o aplicativo pré-cacheia os arquivos locais essenciais, valida origens externas contra *Cache Poisoning* e trata dependências de CDN via `Promise.allSettled` e guards defensivos.
- **Tratamento de Contextos Restritos**: Verifica `window.isSecureContext` e protocolos restritos (`content://` e `file:///` no Android/Google Drive), disponibilizando captura direta pelo aplicativo de câmera do sistema (`<input capture="environment">`).
- **Conformidade WCAG 2.2 Nível AA**: Textos com relação de contraste superior a 4.5:1 (`--fg-muted`: `#545450` no modo claro e `#9E9E96` no modo escuro), alvos de toque mínimos de 44×44px em todas as resoluções, navegação simétrica em telas pequenas, navegação por teclado e trap de foco em modais.
- **Design Neo-Brutalista Funcional**: Geometria de cantos vivos (`border-radius: 0px`), sombras sólidas sem difusão (`box-shadow` sem blur), bordas espessas contrastantes e tokens centralizados em [`tokens/`](./tokens/).

---

## 2. Principais Recursos do Projeto

### 2.1 Gerador Multiformato (14 Módulos Estruturados) & Kits Prontos de Negócio
O gerador oferece **Kits Prontos de Negócio 1-Clique** (*Placa PIX Balcão*, *Wi-Fi Clientes*, *Avalie no Google 5★*, *Instagram / Bio* e *WhatsApp Comercial*) e formulários dedicados para 14 categorias de payload:
1. **WhatsApp**: Gera links `https://wa.me/NUMERO?text=MENSAGEM`, removendo caracteres não-numéricos e prefixando automaticamente o DDI `55` em números brasileiros de 10 ou 11 dígitos (`normalizeWhatsappNumber`).
2. **URL / Deep Links**: Cria links web com prefixação automática de `https://` quando omitido e bloqueio de esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`) via `isSafeUrlScheme`.
3. **PIX (Banco Central do Brasil)**: Gera payload estático padrão BR Code / EMV® QR Code (`buildPix`) com cálculo do checksum polinomial **CRC16-CCITT (`0xFFFF`, polinômio `0x1021`)**, validação de chaves (CPF, CNPJ, E-mail, Telefone e Chave Aleatória EVP), valor em BRL, nome do recebedor (normalizado em ASCII até 25 caracteres), cidade (até 15 caracteres) e `txId` (até 25 caracteres alfanuméricos ou `***`).
4. **Wi-Fi**: Gera sintaxe `WIFI:T:WPA;S:SSID;P:SENHA;H:false;;` (`buildWifi`) com escape de caracteres especiais (`\`, `;`, `,`, `:`, `"`) para redes WPA/WPA2, WEP, abertas (`nopass`) e ocultas.
5. **Contato / vCard (RFC 6350)**: Cartão de visita digital em padrão vCard 4.0 (`buildVCard`) contendo Nome (`firstName`), Sobrenome (`lastName`), Empresa (`org`), Cargo (`title`), Telefone (`phone`), E-mail (`email`) e Website (`url`).
6. **Evento / Calendário (iCalendar RFC 5545)**: Bloco `BEGIN:VCALENDAR... BEGIN:VEVENT` (`buildICalendar`) com título, local, data/hora de início e término em formato UTC compacto (`YYYYMMDDTHHmmssZ` ou `VALUE=DATE:YYYYMMDD`) e descrição.
7. **E-mail**: Protocolo `mailto:` (`buildMailto`) com destinatário, assunto e corpo codificados via `encodeURIComponent`.
8. **SMS**: Padrão `SMSTO:NUMERO:MENSAGEM` (`buildSms`).
9. **Telefone**: Protocolo `tel:` para discagem direta.
10. **Localização Geográfica (GPS)**: Formato `geo:latitude,longitude` para abertura em aplicativos de mapas.
11. **Texto Livre**: Campo aberto para textos, códigos de série ou payloads customizados (até o limite da Versão 20 do QR Code).
12. **Redes Sociais (`social`)**: Normaliza `@usuario` para URL oficial HTTPS do Instagram, LinkedIn, TikTok, YouTube, X ou link customizado seguro (`buildSocialUrl`).
13. **Avaliação Google (`review`)**: Constrói links diretos de avaliação do Google Meu Negócio a partir de Place ID (`ChIJ...` → `https://search.google.com/local/writereview?placeid=...`) ou URL `g.page/r/` (`buildGoogleReviewUrl`).
14. **Campanha UTM (`utm`)**: Adiciona parâmetros rastreáveis `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` e `utm_term` a URLs seguras (`buildUtmUrl`).

### 2.2 Studio de Cartões de Visita Executivos Frente & Verso (90×50mm @ 300 DPI — Modo `[02] CARTÕES`)
O modo `[02] CARTÕES` renderiza cartões de visita **Frente (`renderBusinessCardSvg`) e Verso (`renderBusinessCardBackSvg`)** prontos para pré-impressão gráfica:
- **Dimensões e Sangria Técnica**: Escala 90×50mm (`1063×591px` @ 300 DPI) ou com sangria técnica de 3mm por lado (`1135×663px` @ 300 DPI) e marcas de corte vetoriais opcionais (`includeCropMarks`).
- **Verso Dedicado (Dupla Face)**: Identidade visual do mesmo tema, marca/empresa em destaque, `tagline` opcional, QR Code centralizado e faixa CTA.
- **4 Temas Predefinidos (`CARD_THEMES`)**:
  - `brutalist-light`: Fundo marfim (`#F4F4EF`), texto e bordas pretas (`#0C0C0C`) e acento verde (`#25D366`).
  - `executive-dark`: Fundo escuro (`#0E0E11`), borda `#27272A`, texto claro (`#F4F4EF`) e acento verde-água (`#32BCAD`).
  - `industrial-yellow`: Fundo amarelo industrial (`#FACC15`) com texto, bordas e acentos em preto (`#0C0C0C`).
  - `emerald-studio`: Fundo esmeralda (`#064E3B`), texto claro (`#ECFDF5`) e acento `#34D399`.
- **Seletor de Alvo do QR Code (`qrTarget`)**: Alterna entre **vCard 4.0**, **WhatsApp**, **Website** e **PIX** (`pixKey` opcional).
- **Gestão de Equipes Multi-Contatos**: Suporte a múltiplos contatos em memória, alternância por chips na interface, **Duplicar Contato** em 1 clique, download de **Modelo `.CSV`** e importação em massa via CSV/TXT (`Nome; Cargo; Empresa; Telefone; Email; Website`).
- **Exportação Multiformato & Impressão A4**:
  - Vetorial (`.svg`) e rasterizada a 300 DPI (`.png` via `renderCardPngBlob`) para Frente ou Verso.
  - **Folha A4 para Corte (10 cartões 90×50mm)**: Grade 2×5 em escala real 100% pronta para impressão local (Frente ou Verso, 10 cópias do cartão ativo ou distribuição da equipe).
  - Download assíncrono em lote de toda a equipe em arquivo compactado ZIP (`cartoes_equipe_300dpi.zip` via `JSZip`).
- **Atalho do Formulário vCard**: Botão *"Montar Cartão de Visita 90×50mm com este Contato"* (`prefillCardFromContact`) e download direto **`.VCF`** no formulário vCard (e **`.ICS`** no formulário Evento).

### 2.3 Scanner, Escudo Anti-Phishing e Inspetor PIX (Modo `[03] SCANNER`)
- **Leitura via Câmera Contínua (Live Video)**: Utiliza `navigator.mediaDevices.getUserMedia` com mira animada; no Vanilla PWA (`src/qr-pro.html`), processa quadros via `BarcodeDetector` nativo com fallback para `Html5Qrcode`, enquanto no React Studio (`studio/src/components/ScannerView.tsx`) combina `BarcodeDetector` nativo com `jsQR`, lanterna (`torch`) e colagem da área de transferência (`Ctrl+V`).
- **Escudo Anti-Phishing Local (`analyzePayloadSecurity`)**: Avalia 100% offline qualquer código escaneado antes de abrir links externos, detectando domínios homógrafos Punycode (`xn--`), spoofing de credenciais na URL (`@`), IPs numéricos diretos, conexões HTTP sem TLS, encurtadores de link, extensões executáveis (`.apk`, `.exe`, `.msi`, `.scr`, `.bat`) e redes Wi-Fi abertas (`nopass`) ou WEP.
- **Inspetor PIX Transparente com CRC16-CCITT (`inspectPixPayload`)**: Decompõe payloads EMVCo do PIX exibindo Recebedor, Cidade, Valor em R$ (ou valor livre), Chave PIX ou URL dinâmica, `TxID` e selo de integridade **`CRC16 Válido ✓`** vs **`CRC16 Adulterado ✗`** recalculado localmente.
- **Ações Inteligentes de 1 Clique Pós-Scan**: Botões contextuais para **Salvar Contato (`.VCF`)**, **Salvar Evento (`.ICS`)**, **Copiar Senha Wi-Fi**, **Copiar PIX Copia e Cola** (com trava de aviso se o CRC16 estiver adulterado), **Compartilhar (`navigator.share`)** e **Explicar com IA**.
- **Filtro de Alto Contraste (200%)**: Controle `#scannerHighContrastBtn` que aplica `contrast(200%) grayscale(100%)` em canvas dedicado (`willReadFrequently: true`) para leitura de códigos desbotados ou sob baixa iluminação.
- **Decodificador Reverso Multi-Protocolo (`parseEmvTlv` & `parseScannedPayloadToFields`)**: Decodifica automaticamente payloads lidos ou reabertos do histórico, preenchendo os campos do formulário correspondente (`fillPayloadIntoForm`).
- **Modo Câmera Nativa do Sistema (Fallback Offline & Google Drive)**: Botão `#scannerSnapPhotoBtn` com atributo `capture="environment"` que aciona a câmera nativa do sistema operacional e decodifica a foto capturada sem depender de `getUserMedia` ou HTTPS.
- **Upload e Arraste de Arquivos (Drag & Drop)**: Decodifica arquivos de imagem locais (PNG, JPG, WEBP, SVG).

### 2.4 Histórico Local e Offline (Modo `[04] HISTÓRICO`)
- Registro automático em `localStorage` (`qrpro_history_v1`, limite máximo de 100 itens em `HISTORY_MAX_ITEMS`) de códigos gerados (`source: 'gen'`) e escaneados (`source: 'scan'`), desativado automaticamente com banner visível quando o modo incógnito (`isIncognito()` / `#privacyToggle`) está ativo.
- **Mini Estatísticas Locais & Favoritos Fixados (`pinned`)**: Exibe totais de Gerados, Lidos, Fixados e Top Protocolo; fixa códigos importantes no topo da lista protegendo-os contra descarte automático ao atingir 100 itens.
- Filtros completos por origem e protocolo (*Todos*, *Fixados*, *Gerados*, *Lidos*, *WhatsApp*, *PIX*, *Contato*, *Wi-Fi*, *Evento*, *Links*, *Redes*, *Avaliação*, *UTM*), além de busca textual em tempo real.
- Ações por item: Fixar/desafixar, cópia de conteúdo, download rápido de PNG (1200px), reabertura com autopreenchimento no Gerador e exclusão individual.
- Exportação estruturada em **`.CSV`** (protegida contra CSV Formula Injection via `sanitizeCsvCell` / `formatHistoryCsv`), **`.JSON`** (`exportHistoryJson`) e **Importação/Restauração de Backup `.JSON`** validada por `validateHistoryImportJson` (mesclando sem duplicar por `(payload, source)` e preservando fixados).

### 2.5 Geração em Lote & Folhas de Etiquetas Adesivas A4 (Modo `[05] LOTE`)
- **Entrada Rápida & Planilhas**: Caixa de texto direta com contador ao vivo de itens válidos, botão de preenchimento de exemplo, download de **Modelo `.CSV`** por protocolo e importação de arquivos `.csv`/`.txt` (limite de segurança de 2 MB por arquivo e teto de 5.000 linhas deduplicadas via `Set` em `parseBatchItemsFromText`).
- Processamento fora da thread principal via **Web Worker dedicado** (`#qr-engine-core` em `src/qr-pro.html` com fallback chunked após timeout dinâmico) ou fatiamento assíncrono em chunks (`studio/src/App.tsx`).
- Renderização preguiçosa da grade via `IntersectionObserver` quando o lote excede 50 itens (`renderBatchGrid`).
- Download individual, empacotamento em arquivo `.zip` (`handleDownloadAll`) e **Impressão de Folha de Etiquetas Adesivas A4 multi-página** com 3 presets (`2×5 Grande`, `3×7 Pimaco`, `4×10 Patrimônio`) sem scripts inline.

### 2.6 Motor Gráfico, Compartilhamento e Placa de Balcão
- **Exportação Vetorial (SVG) & Raster (PNG)**: Geração direta da árvore SVG (`renderCustomSvg` / `generateQrSvgString`) e rasterização em `<canvas>` 2D (`svgToPngBlob`) de 400px até 3600px.
- **Compartilhamento Nativo & Área de Transferência**: Compartilhamento direto via `navigator.share` (com arquivo PNG quando suportado) e cópia via `ClipboardItem`.
- **Impressão de Placa de Balcão (A4 / A5)**: Monta placas limpas prontas para impressão de PIX (com Recebedor e Valor), Wi-Fi (com SSID e opção de exibir/ocultar senha escrita) ou Cardápio/Atendimento.

### 2.7 Personalização Visual e de Marca
- **Presets de 1 Clique (`StylePresets`)**: 6 paletas predefinidas (Clássico, Minimal, Cyber, Industrial, PIX e WhatsApp), além de botões rápidos para **Inverter Cores** e **Restaurar Estilo Padrão**.
- **Formatos de Módulos (`moduleStyle`)**: Quadrados (`square`), arredondados (`rounded`), círculos (`dots`), **Losango (`diamond`)** e **Clássico Suave (`classy`)**.
- **Marcadores de Canto (`eyeStyle`) & Cor Independente (`eyeColor`)**: Quadrado (`square`), canto arredondado (`rounded`) e círculo (`circle`), com opção de cor independente para os 3 olhos.
- **Gradiente Linear (`gradientEnabled`, `gradientColor2`, `gradientAngle`)**: Gradiente vetorial `userSpaceOnUse` em ângulos `0°`, `45°`, `90°` e `135°` com cálculo WCAG baseado na pior taxa de contraste entre as duas cores.
- **Logotipo Central (`logoDataUrl`)**: Upload de imagem (PNG, JPG, WEBP ou SVG sanitizado, até 2 MB) dimensionada a 18% da área do QR Code (`logoDim = qrUnits * 0.18`, `badgeDim = logoDim * 1.18`), limpando os módulos subjacentes e forçando nível de correção de erro `H`.
- **Moldura com Call To Action (`frameStyle` & `frameText`)**: Molduras externas (`none`, `badge-bottom`, `badge-top`, `brutalist-card`, `minimal-card`) com texto CTA escapado (até 32 caracteres).
- **Calculadora de Distância de Impressão (Regra 10:1)**: Calcula em tempo real o tamanho físico mínimo e ideal em centímetros (`getRecommendedPrintSizeCm`) para Mesa 30cm, Balcão 1m, Vitrine 3m e Banner 5m conforme a densidade da versão ISO.

### 2.8 Suporte PWA (Progressive Web App)
- [`manifest.webmanifest`](./manifest.webmanifest) e [`studio/public/manifest.webmanifest`](./studio/public/manifest.webmanifest) configurados com `display: standalone` e ícones vetoriais.
- Service Workers [`sw.js`](./sw.js) (`qr-pro-pwa-v4.0`) e [`studio/public/sw.js`](./studio/public/sw.js) (`qrpro-studio-v4.3`).

### 2.9 Assistente Contextual Opcional & Privado (Google Gemini 2.5 Flash API)
- Módulos isolados em [`src/ai-helper.js`](./src/ai-helper.js) (`window.QR_AI`) e [`studio/src/utils/aiHelper.ts`](./studio/src/utils/aiHelper.ts) integrando o modelo **`gemini-2.5-flash`** (`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`).
- O aplicativo mantém 100% das funcionalidades principais ativas sem chave de API.
- **Isolamento de Chave & Mascaramento de Segredos**: Por padrão, a chave informada pelo usuário é salva apenas em **`sessionStorage`** ("Apenas nesta sessão", apagando ao fechar a aba), com opção explícita de `localStorage`. Antes de qualquer chamada à API, `redactSensitivePayload(payload)` mascara automaticamente senhas de redes Wi-Fi (`P:...`) e parâmetros/tokens sensíveis em URLs. Respeita o Modo Privacidade bloqueando envios externos enquanto ativo.
- **Funções expostas**:
  - `explainPayload(payload)`: Resume em até 3 frases a finalidade e aparentes riscos de um payload lido (já higienizado por `redactSensitivePayload`).
  - `suggestWhatsappMessages(contexto)`: Retorna um array JSON com 4 sugestões curtas de mensagens para WhatsApp.

---

## 3. Regras de Negócio (Business Rules)

### 3.1 Conformidade com Padrões Estruturados e RFCs
1. **PIX Banco Central / EMV® QR Code (`buildPix` / `parseEmvTlv`)**:
   - O builder PIX DEVE formatar os campos em estrutura EMV Tag-Length-Value (TLV) com GUI `BR.GOV.BCB.PIX` (Tag 26), moeda `986` (Tag 53) e país `BR` (Tag 58).
   - O builder PIX DEVE normalizar o nome do recebedor (remoção de acentos via NFD, maiúsculas ASCII, máximo de 25 caracteres, padrão `'BENEFICIARIO'`), a cidade (máximo de 15 caracteres ASCII, padrão `'BRASIL'`) e o `txId` (alfanumérico até 25 caracteres, padrão `'***'`).
   - O builder PIX DEVE calcular o checksum **CRC16-CCITT (`0xFFFF`, polinômio `0x1021`)** sobre a string completa até a tag `6304`.
   - Chaves do tipo Telefone sem DDI DEVEM receber o prefixo internacional `+55`.
2. **vCard (`buildVCard` — RFC 6350)**:
   - O builder vCard DEVE iniciar com `BEGIN:VCARD` e `VERSION:4.0` (ou `3.0`) e finalizar com `END:VCARD`.
   - O builder vCard DEVE escapar barras invertidas, ponto-e-vírgula, vírgulas e quebras de linha (`\\`, `\;`, `\,`, `\n`).
3. **iCalendar (`buildICalendar` — RFC 5545)**:
   - O builder iCalendar DEVE emitir blocos `BEGIN:VCALENDAR` (`VERSION:2.0`) e `BEGIN:VEVENT` unidos por CRLF (`\r\n`).
   - O builder iCalendar DEVE formatar datas e horários no padrão UTC compacto `YYYYMMDDTHHmmssZ` (ou `VALUE=DATE:YYYYMMDD` para eventos de dia inteiro).
4. **Wi-Fi (`buildWifi`)**:
   - O builder Wi-Fi DEVE emitir string iniciada por `WIFI:` e finalizada por `;;`, escapando `\`, `;`, `:`, `,` e `"` em SSID e senha, e omitindo `P:` quando `encryption === 'nopass'`.
5. **URLs e Prevenção de XSS (`isSafeUrlScheme`)**:
   - O validador de URL DEVE rejeitar esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`) antes da geração ou abertura de links.
   - URLs válidas sem protocolo recebem automaticamente o prefixo `https://`.

### 3.2 Segurança Defensiva, Sanitização e Privacidade (OWASP)
1. **Sanitização de HTML, SVG, CSS Inline, CSV e Data URIs**:
   - Todo texto dinâmico inserido em templates HTML/SVG DEVE passar por escape de entidades (`esc()` / `escapeXml()`).
   - Cabeçalho `<meta http-equiv="Content-Security-Policy">` endurecido com `form-action 'none'`, `object-src 'none'` e `base-uri 'self'`.
   - SVGs customizados e de cartões de visita DEVEM ser sanitizados com `DOMPurify.sanitize()` e/ou `sanitizeSvg()` (que remove `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>`, atributos `on*`/`xlink:`/`formaction` e estilos inline contendo `url(...)`, `@import` ou `expression(...)`).
   - Células exportadas em `.CSV` DEVEM passar por `sanitizeCsvCell()` prefixando `'` quando iniciadas por `=`, `+`, `-`, `@`, `\t` ou `\r` (prevenção de OWASP CSV Formula Injection).
   - O atributo `logoDataUrl` DEVE ser validado pela expressão regular `/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i` antes de ser embutido em `<image href="...">`.
2. **Escudo Anti-Phishing & Inspetor PIX (`analyzePayloadSecurity` / `inspectPixPayload`)**:
   - Payloads lidos no Scanner passam por inspeção local imediata, classificando o nível de risco em `safe`, `caution` ou `danger` (cobrindo Punycode `xn--`, `@` na URL, IP literal, HTTP sem TLS, encurtadores, downloads `.apk`/`.exe`, Wi-Fi aberto/WEP e integridade CRC16-CCITT de cobranças PIX).
3. **Isolamento de Credenciais e Limites de Entrada**:
   - A função `saveState` NUNCA persiste a senha de Wi-Fi (`wifi_pw`) em `localStorage`, isolando-a em `sessionStorage` (`qrpro-wifi_pw`). A chave opcional da API Gemini usa `sessionStorage` por padrão e aplica `redactSensitivePayload` antes de requisições externas.
   - Quando o modo de privacidade (`isIncognito()` / `#privacyToggle`) está ativo, `saveHistoryItem` ignora o registro no histórico e `saveState` persiste apenas preferências visuais (`SAFE_PERSIST_KEYS`).
   - Uploads de logotipo e importações de arquivos de lote rejeitam arquivos maiores que **2 MB** (`2 * 1024 * 1024` bytes), e o parser de lote limita a entrada a **5.000 linhas**.
4. **Contexto Seguro e Câmera**:
   - O scanner verifica `window.isSecureContext` e protocolos restritos (`file:` e `content:`). Quando bloqueado, exibe o card de diagnóstico (`#scannerNoticeCard`) e destaca o botão de câmera nativa (`#scannerSnapPhotoBtn` com `capture="environment"`).

### 3.3 Integridade Óptica e Correção de Erros (ISO/IEC 18004)
1. **Motor Reed-Solomon Multi-Modo e Limite de Versão**:
   - O motor `makeQR` detecta automaticamente o modo mais compacto conforme ISO/IEC 18004 — **Numérico (`0b0001`)**, **Alfanumérico (`0b0010`)** ou **Byte UTF-8 (`0b0100`)** — retornando `encodingMode` nas versões **1 a 20** (`size = version * 4 + 17`, de 21×21 a 97×97 módulos), posicionando padrões localizadores (finders), separadores, padrões de alinhamento, timing patterns, dark module em `(size - 8, 8)`, informações de versão BCH (para `version >= 7`) e selecionando a máscara (`0..7`) de menor penalidade.
   - A função `validateQrMatrixIntegrity` verifica estruturalmente a matriz gerada antes da exportação, e `getRecommendedPrintSizeCm` calcula o tamanho físico mínimo de impressão pela regra 10:1 ajustada à densidade da versão.
2. **Seleção de Nível ECC (`ErrorCorrectionLevel`)**:
   - **Nível L (~7%)**, **Nível M (~15% - Padrão)**, **Nível Q (~25%)** e **Nível H (~30%)**.
   - **Elevação Automática para Nível H**: Quando `logoDataUrl` está presente, tanto `generateLocalSvg` / `initWebWorker` (`src/qr-pro.html`) quanto `generateQrSvgString` (`studio/src/utils/qrEngine.ts`) forçam automaticamente `ecl = 'H'` e limpam os módulos não-estruturais sob o emblema central (`badgeDim`).
3. **Margem (Quiet Zone)**:
   - O renderizador SVG aplica `margin: 3` módulos na pré-visualização ao vivo, `margin: 2` na exportação dedicada e `margin: 1` quando embutido dentro do cartão de visita (que já fornece caixa branca isolada ao redor do QR).

### 3.4 Concorrência, Web Worker e Rasterização
1. **Geração de Matrizes e SVGs em Lote**:
   - Na PWA Vanilla (`src/qr-pro.html`), `handleGenerate` delega a geração de matrizes e strings SVG em lote ao **Web Worker dedicado** (`#qr-engine-core`), aplicando timeout dinâmico de `Math.max(12000, items.length * 200)` ms com fallback para processamento em chunks na thread principal.
   - No React Studio (`studio/src/App.tsx`), `handleGenerateBatch` processa lotes de forma assíncrona cedendo o loop de eventos a cada 5 itens (`setTimeout(r, 0)`).
2. **Rasterização PNG (`svgToPngBlob`)**:
   - A conversão de SVG para `Blob` PNG (400px a 3600px e cartões a `1135×663px`) ocorre sob demanda via elemento `<canvas>` 2D na thread principal no momento do download ou cópia.

---

## 4. Telas e Modos de Operação (Estrutura de Visualizações)

A aplicação organiza sua navegação superior em **5 modos indexados de `[01]` a `[05]`**:

```text
┌────────────────────────────────────────────────────────────────────────────────────────┐
│  QR PRO [v4.0]   [01] GERADOR   [02] CARTÕES   [03] SCANNER   [04] HISTÓRICO   [05] LOTE │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Modo `[01] GERADOR` (`#viewGenerator`)
- **Painel de Tipos (`#typeTabs`)**: Grade de botões para alternar entre os 11 protocolos com ícones e cores de acento dinâmicas (`--accent`).
- **Área de Formulário Dinâmico**: Campos específicos por protocolo com validação de CPF/CNPJ, chave PIX, URL, normalização de DDI, botão **"Sugerir com IA"** (WhatsApp) e downloads diretos **`.VCF`** (vCard) e **`.ICS`** (Evento).
- **Painel de Estilização**:
  - Seletor de 6 Presets Rápidos (`StylePresets`), **Inverter Cores** e **Restaurar Estilo Padrão**.
  - Seletores de cor principal (`fgColor`), cor de fundo (`bgColor`) e fundo transparente (`transparentBg`) com medidor de contraste WCAG em tempo real e alerta de polaridade invertida (`isInvertedContrast`).
  - Seletores de formato de módulo (`square`, `rounded`, `dots`), olhos de canto (`square`, `rounded`, `circle`), moldura (`frameStyle`) e texto CTA (`frameText`).
  - Upload de logotipo central (`logoDataUrl`, escala fixa de 18% com elevação automática para `ECC H`).
- **Live Preview Card**: Atualiza o QR Code com debounce de `180ms` (`triggerPreview`), exibe barra de densidade óptica (`V1–V20`), oferece verificação óptica real (`verifyCurrentQrReadability`), compartilhamento nativo (`navigator.share`) e **Impressão de Placa de Balcão**.
- **Toolbar de Exportação**: Seletor `SVG` vs `PNG`, resolução (`400px` a `3600px`), botão de download e cópia direta para a área de transferência.

### 4.2 Modo `[02] CARTÕES` (`#viewCards` / `BusinessCardStudio`)
- **Editor de Contato e Equipe**: Campos de Nome Completo, Cargo, Empresa, Telefone, E-mail e Website, seletor de alvo do QR (`vcard` ou `whatsapp`) e chips para alternar, adicionar, **duplicar** ou remover membros da equipe.
- **Importação de Equipe**: Download de **Modelo `.CSV`** pronto e importação via texto/CSV (`Nome; Cargo; Empresa; Telefone; Email; Website`).
- **Seletor de Tema Gráfico**: 4 temas (`brutalist-light`, `executive-dark`, `industrial-yellow`, `emerald-studio`), cor de destaque customizável e chave de marcas de corte e sangria de 3mm (`includeCropMarks`).
- **Preview, Impressão A4 & Exportação 300 DPI**: Prévia vetorial em proporção 90×50mm com exportação individual em `.svg`, `.png` (`1135×663px` com sangria ou `1063×591px` sem sangria), **Folha A4 pronta para impressão e corte com 10 cartões** e pacote `.zip` de toda a equipe (`cartoes_equipe_300dpi.zip`).

### 4.3 Modo `[03] SCANNER` (`#viewScanner` / `ScannerView`)
- **Viewfinder Interativo**: Vídeo da câmera ao vivo (`#scannerVideo`), mira laser animada e controles de alternância de câmera frontal/traseira (`toggleCameraFacing`), lanterna (`torch` quando suportada), filtro de alto contraste 200% (`#scannerHighContrastBtn`) e iniciar/parar.
- **Fallback de Câmera Nativa (`#scannerSnapPhotoBtn`)**: Botão com `capture="environment"` e card de diagnóstico acessível (`#scannerNoticeCard`) para contextos sem `getUserMedia` (`file:///`, `content://`).
- **Dropzone de Imagens**: Upload, colagem (`Ctrl+V`) ou arraste de imagens da galeria para decodificação local.
- **Cartão de Resultado & Escudo Anti-Golpe**: Exibe badge do protocolo detectado, painel do **Escudo Anti-Phishing** (`safe`/`caution`/`danger`), **Inspetor PIX Transparente com CRC16-CCITT**, ações inteligentes de 1 clique (**Salvar `.VCF`**, **Salvar `.ICS`**, **Copiar Senha Wi-Fi**, **Copiar PIX Copia e Cola**) e ações rápidas: *Abrir Link* (oculto em links de risco crítico), *Copiar*, *Compartilhar*, *Explicar com IA* e *Editar no Gerador*.

### 4.4 Modo `[04] HISTÓRICO` (`#viewHistory` / `HistoryView`)
- **Barra de Ferramentas**: Busca textual em tempo real, 10 filtros por origem/favoritos/protocolo, exportação **`.CSV`** (`exportHistoryCsv` com `sanitizeCsvCell`) e **`.JSON`** (`exportHistoryJson`), e limpeza com opção de manter favoritos fixados.
- **Lista de Cartões**: Exibe selo `★ FIXADO`, tipo, origem (`GERADO` / `LIDO`), data/hora, payload em fonte monoespaçada e botões para fixar/desafixar, copiar, baixar PNG (1200px), reabrir no gerador ou excluir.

### 4.5 Modo `[05] LOTE` (`#viewBatch`)
- **Painel de Entrada Massiva**: Caixa de entrada rápida com contador ao vivo de itens válidos, botão de preenchimento de exemplo, download de **Modelo `.CSV`** por protocolo e importação de arquivo `.csv`/`.txt` (até 2 MB / 5.000 itens válidos deduplicados).
- **Processamento e Galeria**: Barra de progresso, grade virtualizada de cartões (`IntersectionObserver` acima de 50 itens) e download individual ou pacote completo `.zip`.

### 4.6 Modais e Diálogos de Apoio
- **Modal de Ajuda e Guia Rápido (`openHelpModal`, tecla `F1`)**: Guia de atalhos de teclado, Escudo Anti-Golpe & PIX CRC16, impressão de Placas e Folha A4 (10 cartões) e uso da câmera offline no Google Drive.
- **Modais de Assistente IA, Palco de Impressão e Confirmação**: Configurador de chave da API Gemini (`sessionStorage` por padrão + mascaramento automático de segredos), sugestões de mensagens para WhatsApp, palco de pré-impressão (`#printStageOverlay`) e diálogo de confirmação com focus-trap e fechamento via `Escape`.

---

## 5. Tecnologias Utilizadas (Tech Stack)

| Camada | Vanilla PWA (`./src`) | React 19 Studio (`./studio`) | Função no Sistema |
| :--- | :--- | :--- | :--- |
| **Interface & Marcação** | HTML5 Semântico (`src/qr-pro.html`) | React 19 + JSX (`studio/src/*.tsx`) | Estrutura acessível (`role="tablist"`, `role="dialog"`, `aria-live`). |
| **Estilização** | CSS3 Custom Properties | Tailwind CSS v4 + CSS Variables (`studio/src/index.css`) | Design System Neo-Brutalista sincronizado com `tokens/*.json`. |
| **Linguagem & Tipagem** | JavaScript ES6+ Vanilla | TypeScript 5.7 + Vite 8 | Lógica de aplicação, validação de protocolos e empacotamento. |
| **Concorrência em Lote** | Inline Blob Web Worker (`#qr-engine-core`) | Async Event-Loop Chunking (`setTimeout`) | Geração de lotes sem bloquear a resposta da interface. |
| **Motor QR (ISO 18004)** | `makeQR` + `validateQrMatrixIntegrity` (GF(256) nativo) | `makeQR` em `studio/src/utils/qrEngine.ts` | Codificação Reed-Solomon UTF-8 (Versões 1–20, níveis L/M/Q/H). |
| **Gráficos & Exportação** | SVG DOM + HTML5 `<canvas>` 2D + `JSZip` | SVG String + `<canvas>` 2D + `JSZip` | Renderização vetorial e rasterização PNG até 3600px / 300 DPI. |
| **Decodificação Óptica** | `BarcodeDetector` API + `Html5Qrcode` | `jsQR` + Canvas 2D (`willReadFrequently`) | Leitura óptica por vídeo ao vivo, câmera nativa e upload de imagem. |
| **Sanitização (OWASP)** | `DOMPurify` + `sanitizeSvg` + `sanitizeCsvCell` + `analyzePayloadSecurity` | `sanitizeSvg` + `sanitizeCsvCell` + `analyzePayloadSecurity` | Mitigação contra XSS, CSS exfiltration, CSV Injection e Phishing/PIX adulterado. |
| **Armazenamento** | `localStorage` + `sessionStorage` + Cache Storage (`v4.0`) | `localStorage` + `sessionStorage` + Cache Storage (`v4.3`) | Persistência local do histórico (`pinned`), tema, estado e funcionamento offline. |
| **Inteligência Artificial** | `src/ai-helper.js` (`gemini-2.5-flash` REST + `redactSensitivePayload`) | `studio/src/utils/aiHelper.ts` (`gemini-2.5-flash` REST + `redactSensitivePayload`) | Explicação opcional de payloads e sugestões para WhatsApp com chave em `sessionStorage` por padrão. |
| **Verificação & QA** | `tests/test_suite.html` (21 casos) + `visual_consistency_runner.html` | `npx.cmd tsx --test src/utils/qrEngine.test.ts` (suítes ISO/RFC/OWASP) | Testes automatizados de matriz ISO 18004, Escudo PIX/URL, CSV OWASP e WCAG. |

---

## 6. Design System Neo-Brutalista & Tokens

Os tokens de design residem em [`tokens/`](./tokens/) no formato JSON (Style Dictionary) e são espelhados nas variáveis CSS de [`src/qr-pro.html`](./src/qr-pro.html) e [`studio/src/index.css`](./studio/src/index.css).

### 6.1 Tokens de Cores (`tokens/color/base.json` & `tokens/color/semantic.json`)

#### Paleta Base (`tokens/color/base.json`)
- `color.base.black`: `#0C0C0C`
- `color.base.white`: `#FFFFFF`
- `color.base.offWhite`: `#F4F4EF`
- `color.base.darkSurface`: `#191919`
- `color.base.darkSurface2`: `#242424`
- `color.base.lightSurface2`: `#EBEBDF`
- `color.base.gray.500`: `#545450` (Texto secundário modo claro — contraste `>= 5.4:1`)
- `color.base.gray.600`: `#9E9E96` (Texto secundário modo escuro — contraste `>= 5.8:1`)

#### Paleta de Marca e Categorias (`color.base.brand`)
- **WhatsApp**: `#25D366` (`whatsappDark`: `#075E54`)
- **PIX**: `#32BCAD` (`pixDark`: `#1B6B63`)
- **URL**: `#00CFFF`
- **Contato (vCard)**: `#A78BFA`
- **Evento**: `#F43F5E`
- **E-mail**: `#FB923C`
- **SMS**: `#F472B6`
- **Telefone**: `#60A5FA`
- **Local (GPS)**: `#34D399`
- **Cyber**: `#A855F7`
- **Industrial / Wi-Fi**: `#FACC15`

#### Semântica de Modos (`tokens/color/semantic.json`)
| Token CSS | Modo Claro (Light) | Modo Escuro (Dark) | Função na Interface |
| :--- | :--- | :--- | :--- |
| `--bg` | `#F4F4EF` | `#0C0C0C` | Plano de fundo geral da página |
| `--surface` | `#FFFFFF` | `#191919` | Fundo de cartões, painéis e inputs |
| `--surface-2` | `#EBEBDF` | `#242424` | Fundo de hover, toolbars e headers |
| `--fg` | `#0C0C0C` | `#F4F4EF` | Cor principal de textos, títulos e ícones |
| `--fg-2` | `#3A3A3A` | `#E2E8F0` | Texto secundário de suporte |
| `--fg-muted` | `#545450` | `#9E9E96` | Legendas, rótulos auxiliares e dicas (WCAG AA `>= 4.5:1`) |
| `--border-col` | `#0C0C0C` | `#F4F4EF` | Cor das bordas sólidas dos componentes |
| `--shadow-col` | `#0C0C0C` | `#000000` | Cor da sombra mecânica dura |
| `--accent` | `#25D366` (dinâmico) | `#25D366` (dinâmico) | Cor de destaque ativa sincronizada com a aba de protocolo |

### 6.2 Tokens de Tipografia (`tokens/typography/base.json`)

1. **Display / Títulos (`--font-display`)**: `'Archivo Black', sans-serif` (peso 800).
2. **Body / Interface (`--font-body`)**: `'Space Grotesk', system-ui, -apple-system, sans-serif` (pesos 400, 600, 700).
3. **Monoespaçado / Código (`--font-mono`)**: `'JetBrains Mono', 'Courier New', monospace` (pesos 500, 700).
4. **Resiliência de Ícones Offline**: A classe `.material-symbols-outlined` define `max-width: 24px; max-height: 24px; overflow: hidden; text-overflow: clip;` para impedir quebra de layout caso a fonte de ícones não carregue em execução `file:///` offline.

### 6.3 Tokens de Espaçamento e Alvos de Toque (`tokens/spacing/base.json`)

- **Grade Modular de 8pt**: `4px` (`space.1`), `8px` (`space.2`), `12px` (`space.3`), `16px` (`space.4`), `20px` (`space.5`), `24px` (`space.6`), `32px` (`space.8`), `40px` (`space.10`), `48px` (`space.12`).
- **Touch Targets (WCAG 2.5.8)**: Mínimo de `44px × 44px` (`touchTarget.min`) e `48px × 48px` (`touchTarget.comfortable`).

### 6.4 Tokens de Elevação, Bordas e Sombras (`tokens/elevation/base.json`)

- **Bordas**: `1px` (`thin`), `2px` (`--border-sm` / `medium`), `3px` (`--border` / `thick`), `4px` (`heavy`), sempre com `border-radius: 0px`.
- **Sombras Sólidas Sem Blur**: `2px 2px 0 var(--shadow-col)` (`sm`), `4px 4px 0 var(--shadow-col)` (`md`), `6px 6px 0 var(--shadow-col)` (`lg`), `8px 8px 0 var(--shadow-col)` (`xl`).
- **Interação Mecânica (`:active`)**: Botões e cartões aplicam `transform: translate(2px, 2px)` e reduzem a sombra proporcionalmente.
- **Foco Acessível (`:focus-visible`)**: Anel de alto contraste `outline: 3px solid var(--accent); outline-offset: 2px;`.

### 6.5 Presets Visuais de 1 Clique (`StylePresets`)

| Preset | Cor dos Módulos (`color`) | Cor de Fundo (`bg`) | Formato dos Módulos (`moduleStyle`) | Olhos de Canto (`eyeStyle`) | Aplicação |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Clássico (`classic`)** | `#000000` | `#FFFFFF` | `square` | `square` | Padrão universal de alto contraste |
| **Minimal (`minimal`)** | `#1E293B` | `#F8FAFC` | `rounded` | `square` | Tons ardósia com módulos suaves |
| **Cyber (`cyber`)** | `#3B0764` | `#F3E8FF` | `dots` | `circle` | Roxo escuro sobre lavanda claro (polaridade direta) |
| **Industrial (`industrial`)** | `#0C0C0C` | `#FACC15` | `square` | `square` | Preto sobre amarelo de sinalização |
| **PIX (`pix`)** | `#1B6B63` | `#FFFFFF` | `dots` | `circle` | Paleta verde-água para recebedores PIX |
| **WhatsApp (`whatsapp`)** | `#075E54` | `#FFFFFF` | `rounded` | `rounded` | Paleta verde escuro para atendimento |

---

## 7. Estrutura de Pastas e Módulos do Repositório

```text
QR CODE/
├── GEMINI.md                   # Especificação técnica, regras de negócio e Design System
├── README.md                   # Blueprint raiz EGM (Hay) e guia rápido do repositório
├── AGENTS.md                   # Diretrizes defensivas para agentes de IA e engenharia
├── index.html                  # Redirecionador raiz para src/qr-pro.html
├── manifest.webmanifest        # Manifesto PWA raiz (Vanilla)
├── sw.js                       # Service Worker raiz (qr-pro-pwa-v4.0)
├── icon.svg                    # Ícone vetorial Neo-Brutalista do QR PRO
│
├── docs/
│   └── designs/                # Documentos de arquitetura EGM (Stage 1 Design Docs)
│       ├── README.md           # Sitemap dos documentos de design
│       └── dual_runtime_architecture.md # Arquitetura sincronizada Vanilla + React Studio
│
├── src/                        # Apresentação 1: Aplicação Vanilla PWA (Zero-Build)
│   ├── README.md               # Contrato EGM (Peanut) do pacote src/
│   ├── qr-pro.html             # SPA completa (v4.0 PRO com 5 modos, Escudo Anti-Golpe e Web Worker)
│   └── ai-helper.js            # Assistente opcional Google Gemini 2.5 Flash (sessionStorage + redaction)
│
├── studio/                     # Apresentação 2: Aplicação Modular React 19 + TypeScript + Vite
│   ├── README.md               # Contrato EGM do subprojeto studio/
│   ├── package.json            # Manifesto npm, scripts de build, lint e test
│   ├── vite.config.ts          # Configuração Vite + Tailwind v4
│   ├── public/                 # Assets PWA do Studio
│   │   ├── README.md           # Contrato EGM de studio/public/
│   │   ├── sw.js               # Service Worker (qrpro-studio-v4.3)
│   │   ├── manifest.webmanifest# Manifesto PWA do Studio
│   │   └── icon.svg            # Ícone vetorial
│   └── src/                    # Código-fonte TypeScript/React do Studio
│       ├── README.md           # Contrato EGM de studio/src/
│       ├── App.tsx             # Shell principal dos 5 modos e geração em lote
│       ├── main.tsx            # Ponto de montagem React DOM
│       ├── index.css           # Tokens CSS e classes Neo-Brutalistas
│       ├── components/         # Visualizações especializadas
│       │   ├── README.md       # Contrato EGM de studio/src/components/
│       │   ├── BusinessCardStudio.tsx # Studio de Cartões 90×50mm @ 300 DPI + Folha A4
│       │   ├── ScannerView.tsx # Scanner óptico com Escudo Anti-Phishing e Inspetor PIX
│       │   └── HistoryView.tsx # Gerenciador de histórico LocalStorage (pinned + CSV OWASP)
│       └── utils/              # Núcleo funcional puro
│           ├── README.md       # Contrato EGM de studio/src/utils/
│           ├── qrEngine.ts     # Motor ISO/IEC 18004 Reed-Solomon GF(256) e SVG
│           ├── qrProtocols.ts  # Builders/parsers dos 11 protocolos, Escudo e Cartões SVG
│           └── qrEngine.test.ts# Suíte de testes unitários (Node/TSX test runner)
│
├── tokens/                     # Fonte única da verdade para Design Tokens (Style Dictionary)
│   ├── color/                  # base.json e semantic.json (Light e Dark)
│   ├── spacing/                # base.json (Grade 8pt e touch-targets 44px/48px)
│   ├── typography/             # base.json (Archivo Black, Space Grotesk, JetBrains Mono)
│   └── elevation/              # base.json (Bordas secas e sombras sem blur)
│
├── tests/                      # Suíte de verificação no navegador
│   ├── test_suite.html         # 21 asserções automatizadas (protocolos, Escudo PIX/URL, CSV OWASP, WCAG, Cartões)
│   └── visual_consistency_runner.html # Auditoria programática em 5 viewports (360px a 1280px)
│
└── docs/                       # Documentação de arquitetura e auditoria EGM
    ├── designs/                # Decisões arquiteturais (dual_runtime_architecture.md)
    └── verification/           # Relatório consolidado de revisão (goldfish_review_report.md)
```

---

## 8. Procedimentos de Verificação e Garantia de Qualidade

Valide qualquer alteração no código executando tanto as verificações de linha de comando (CLI) quanto as suítes de navegador:

### 8.1 Verificação Automatizada via CLI (Node.js / TSX)
1. **Testes Unitários do Motor ISO 18004 e Protocolos (`studio/src/utils/qrEngine.test.ts`)**:
   ```powershell
   Set-Location studio; npx.cmd tsx --test src/utils/qrEngine.test.ts
   ```
   Executa 8 suítes de teste validando:
   - Posicionamento estrito de Finder Patterns e Dark Module (ISO/IEC 18004).
   - Codificação Reed-Solomon e renderização SVG com estilos e molduras.
   - Geração de PIX EMVCo BR Code (CRC16-CCITT) e decodificação reversa (`parseEmvTlv`).
   - Validação de dígitos verificadores de CPF e CNPJ e detecção de chaves PIX.
   - Normalização automática do DDI `55` no WhatsApp e parser reverso.
   - Geração e parsing reverso de vCard 4.0 e Wi-Fi.
   - Parser de lotes CSV/TXT com deduplicação e filtragem por protocolo.
   - Cálculo de contraste WCAG 2.2 AA e gerador SVG de Cartões de Visita 300 DPI.
2. **Verificação de Sintaxe JavaScript**:
   ```powershell
   node --check sw.js
   node --check src/ai-helper.js
   node --check studio/public/sw.js
   ```

### 8.2 Suíte de Regressão no Navegador (`tests/test_suite.html`)
Abra `tests/test_suite.html` em um navegador moderno (via servidor HTTP local ou diretamente). A suíte executa **21 asserções automatizadas** (`recordTest(1..21)`):
1. Builder PIX EMVCo BR Code com sufixo CRC16-CCITT válido (`6304` + 4 dígitos hexadecimais).
2. Builder Wi-Fi WPA/WPA2 (`buildWifi`).
3. Builder vCard 4.0 RFC 6350 (`buildVCard`).
4. Presença do botão de fallback de câmera nativa (`#scannerSnapPhotoBtn`) com `aria-label`.
5. Região de aviso de bloqueio de câmera (`#scannerNoticeCard`) com `role="region"` e `aria-labelledby`.
6. Presença de `aria-label` nos 4 botões de nível ECC (`.hardware-btn[data-ecc]`).
7. Semântica `role="tab"` e `aria-selected` nas abas de modo (`.mode-tab`).
8. Validação matemática local de CPF (`validateCPF`) rejeitando sequências inválidas e aprovando dígitos válidos.
9. Região de anúncio para leitores de tela (`#a11yAnnouncer`) com `aria-live="polite"`.
10. Rotina de limpeza de memória e câmera (`stopScannerCamera`).
11. Existência da Central de Ajuda (`#helpF1Btn` e `openHelpModal()`).
12. Decodificador reverso (`parseScannedPayloadToFields`) extraindo campos estruturados de vCard, Wi-Fi e PIX EMV.
13. Normalização automática de números de WhatsApp brasileiros com DDI `55` (`normalizeWhatsappNumber`).
14. Renderização vetorial do Cartão de Visita 90×50mm + 3mm de sangria (`viewBox="0 0 1135 663"`) com marcas de corte (`renderBusinessCardSvg`).
15. Alternância funcional para o modo `[02] CARTÕES` (`switchAppMode('cards')`) ativando `#viewCards` e `#modeCardsBtn`.
16. Validação estrutural ISO/IEC 18004 (`validateQrMatrixIntegrity`), Format Info, Alignment Patterns (`v>=7`) e Reed-Solomon `11H`.
17. Escudo PIX CRC16 (`analyzePayloadSecurity`): aprovação de PIX íntegro e detecção de `PIX_CRC_INVALID` em PIX adulterado.
18. Escudo Anti-Phishing de URLs (`analyzePayloadSecurity`): detecção de homógrafo Punycode (`xn--`) e credencial enganosa (`@`).
19. Alerta preventivo de segurança em redes Wi-Fi abertas (`nopass`) e criptografia obsoleta (`WEP`).
20. Proteção contra OWASP CSV Formula Injection (`sanitizeCsvCell`) e exportação `formatHistoryCsv` com coluna `Fixado`.
21. Endurecimento de CSP (`form-action 'none'`), `sanitizeSvg` contra `url()` em estilos inline e presença dos controles v4.0 (`#aiConfigBtn`, `#batchQuickTextarea`, `#cardDuplicateContactBtn`, `#cardPrintA4SheetBtn`, `#exportHistoryCsvBtn`, `#printCounterSignBtn`).

### 8.3 Runner de Consistência Visual Multi-Viewport (`tests/visual_consistency_runner.html`)
Abra `tests/visual_consistency_runner.html` (recomendado via servidor HTTP local como `npx serve .` para permitir inspeção same-origin dos iframes). O runner instancia 5 viewports simultâneas (`360×640`, `390×844`, `412×915`, `768×1024` e `1280×800`) e executa 3 verificações programáticas por viewport (15 checks no total):
1. **Ausência de Overflow Horizontal**: Verifica `scrollWidth <= clientWidth + 2`.
2. **Alvos de Toque (WCAG)**: Verifica dimensões mínimas de botões visíveis em telas móveis.
3. **Sem Colisão na Barra Superior**: Verifica ausência de sobreposição entre os `getBoundingClientRect()` dos botões em `.top-bar`.
