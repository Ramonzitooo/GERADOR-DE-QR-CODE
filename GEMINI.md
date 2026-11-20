# QR PRO — Especificação Técnica, Regras de Negócio e Design System (GEMINI.md)

> **Documento Oficial de Engenharia, Regras de Negócio, Telas e Design System do QR PRO (v3.8+)**  
> *Versão do Documento: 2.0 | Data: Novembro de 2026 | Arquitetura: 100% Client-Side / Dual Runtime (`src/` Vanilla PWA + `studio/` React 19) / Neo-Brutalist*

---

## 1. Visão Geral do Projeto

O **QR PRO** é uma aplicação web progressiva (PWA) para **geração, customização gráfica, criação de cartões de visita a 300 DPI e decodificação óptica de códigos QR**.

O repositório mantém duas apresentações client-side sincronizadas sobre o mesmo motor matemático ISO/IEC 18004 (Reed-Solomon em corpo finito GF(256)) e as mesmas regras de negócio:
1. **Vanilla PWA ([`./src`](./src/README.md))**: Aplicação single-file sem etapa de build ([`src/qr-pro.html`](./src/qr-pro.html)) com Web Worker inline (`#qr-engine-core`) e módulo opcional de assistência via IA ([`src/ai-helper.js`](./src/ai-helper.js)).
2. **React 19 Studio ([`./studio`](./studio/README.md))**: Aplicação modular em React 19, TypeScript, Vite e Tailwind CSS v4 ([`studio/src/App.tsx`](./studio/src/App.tsx)), com motor puro isolado em [`studio/src/utils/`](./studio/src/utils/README.md) e suíte de testes unitários via CLI.

### 1.1 Pilares Fundamentais
- **Armazenamento Local (Sem Telemetria)**: Dados gerados, escaneados e importados permanecem na memória do navegador, `localStorage` (`qrpro_history_v1`, `qrpro-*`) e `sessionStorage` (`qrpro-wifi_pw`), sem transmissão a servidores externos — exceto quando o usuário aciona manualmente o assistente opcional da API Google Gemini (`src/ai-helper.js`).
- **Operação Offline-First**: Através dos Service Workers [`sw.js`](./sw.js) (`qr-pro-pwa-v3.8`) e [`studio/public/sw.js`](./studio/public/sw.js) (`qrpro-studio-v4.1`), o aplicativo pre-cacheia os arquivos locais essenciais e trata dependências de CDN via `Promise.allSettled` e guards defensivos.
- **Tratamento de Contextos Restritos**: Verifica `window.isSecureContext` e protocolos restritos (`content://` e `file:///` no Android/Google Drive), disponibilizando captura direta pelo aplicativo de câmera do sistema (`<input capture="environment">`).
- **Conformidade WCAG 2.2 Nível AA**: Textos com relação de contraste superior a 4.5:1 (`--fg-muted`: `#545450` no modo claro e `#9E9E96` no modo escuro), alvos de toque mínimos de 44×44px, navegação por teclado e trap de foco em modais.
- **Design Neo-Brutalista Funcional**: Geometria de cantos vivos (`border-radius: 0px`), sombras sólidas sem difusão (`box-shadow` sem blur), bordas espessas contrastantes e tokens centralizados em [`tokens/`](./tokens/).

---

## 2. Principais Recursos do Projeto

### 2.1 Gerador Multiformato (11 Módulos Estruturados)
O gerador oferece formulários dedicados para 11 categorias de payload:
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

### 2.2 Studio de Cartões de Visita Executivos (90×50mm @ 300 DPI — Modo `[02] CARTÕES`)
O modo `[02] CARTÕES` renderiza cartões de visita prontos para pré-impressão gráfica (`renderBusinessCardSvg`):
- **Dimensões e Sangria Técnica**: Escala 90×50mm (`1063×591px` @ 300 DPI) ou com sangria técnica de 3mm por lado (`1135×663px` @ 300 DPI) e marcas de corte vetoriais opcionais (`includeCropMarks`).
- **4 Temas Predefinidos (`CARD_THEMES`)**:
  - `brutalist-light`: Fundo marfim (`#F4F4EF`), texto e bordas pretas (`#0C0C0C`) e acento verde (`#25D366`).
  - `executive-dark`: Fundo escuro (`#0E0E11`), borda `#27272A`, texto claro (`#F4F4EF`) e acento verde-água (`#32BCAD`).
  - `industrial-yellow`: Fundo amarelo industrial (`#FACC15`) com texto, bordas e acentos em preto (`#0C0C0C`).
  - `emerald-studio`: Fundo esmeralda (`#064E3B`), texto claro (`#ECFDF5`) e acento `#34D399`.
- **Seletor de Alvo do QR Code (`qrTarget`)**: Alterna entre vCard 4.0 completo e link direto de WhatsApp.
- **Gestão de Equipes Multi-Contatos**: Suporte a múltiplos contatos em memória, alternância por chips na interface e importação em massa via CSV/TXT (`Nome; Cargo; Empresa; Telefone; Email; Website`).
- **Exportação Multiformato**:
  - Vetorial (`.svg`) e rasterizada a 300 DPI (`.png` via `renderCardPngBlob`).
  - Download assíncrono em lote de toda a equipe em arquivo compactado ZIP (`cartoes_equipe_300dpi.zip` via `JSZip`).
- **Atalho do Formulário vCard**: Botão *"Montar Cartão de Visita 90×50mm com este Contato"* (`prefillCardFromContact`) no formulário vCard.

### 2.3 Scanner e Decodificador Óptico (Modo `[03] SCANNER`)
- **Leitura via Câmera Contínua (Live Video)**: Utiliza `navigator.mediaDevices.getUserMedia` com mira animada; no Vanilla PWA (`src/qr-pro.html`), processa quadros via `BarcodeDetector` nativo com fallback para `Html5Qrcode`, enquanto no React Studio (`studio/src/components/ScannerView.tsx`) utiliza `jsQR`.
- **Filtro de Alto Contraste (200%)**: Controle `#scannerHighContrastBtn` que aplica `contrast(200%) grayscale(100%)` em canvas dedicado (`willReadFrequently: true`) para leitura de códigos desbotados ou sob baixa iluminação.
- **Decodificador Reverso Multi-Protocolo (`parseEmvTlv` & `parseScannedPayloadToFields`)**: Decodifica automaticamente payloads lidos ou reabertos do histórico (incluindo tags TLV EMVCo de PIX, vCard, Wi-Fi, WhatsApp, Evento iCal, E-mail, SMS, Telefone, Geo e URL), preenchendo os campos do formulário correspondente (`fillPayloadIntoForm`).
- **Modo Câmera Nativa do Sistema (Fallback Offline & Google Drive)**: Botão `#scannerSnapPhotoBtn` com atributo `capture="environment"` que aciona a câmera nativa do sistema operacional e decodifica a foto capturada sem depender de `getUserMedia` ou HTTPS.
- **Upload e Arraste de Arquivos (Drag & Drop)**: Decodifica arquivos de imagem locais (PNG, JPG, WEBP, SVG).

### 2.4 Histórico Local e Offline (Modo `[04] HISTÓRICO`)
- Registro automático em `localStorage` (`qrpro_history_v1`, limite máximo de 100 itens em `HISTORY_MAX_ITEMS`) de códigos gerados (`source: 'gen'`) e escaneados (`source: 'scan'`), desativado automaticamente quando o modo incógnito (`isIncognito()` / `#privacyToggle`) está ativo.
- Filtros rápidos por origem (*Todos*, *Gerados*, *Escaneados*) e por categoria (*WhatsApp*, *PIX*, *Wi-Fi*, *URL*, *vCard*), além de busca textual em tempo real.
- Ações por item: Cópia de payload, reabertura com autopreenchimento no Gerador e exclusão individual.
- Limpeza total com confirmação modal e exportação estruturada em `.json` (`exportHistoryJson`).

### 2.5 Geração em Lote (Modo `[05] LOTE`)
- Geração de múltiplos códigos a partir de listas de texto ou importação de arquivos `.csv` e `.txt` (limite de segurança de 2 MB por arquivo e teto de 5.000 linhas deduplicadas via `Set` em `parseBatchItemsFromText`).
- Processamento fora da thread principal via **Web Worker dedicado** (`#qr-engine-core` em `src/qr-pro.html` com fallback chunked após timeout dinâmico) ou fatiamento assíncrono em chunks (`studio/src/App.tsx`).
- Renderização preguiçosa da grade via `IntersectionObserver` quando o lote excede 50 itens (`renderBatchGrid`).
- Download individual ou empacotamento em arquivo `.zip` (`handleDownloadAll`).

### 2.6 Motor Gráfico e Exportação em Alta Resolução
- **Exportação Vetorial (SVG)**: Geração direta da árvore SVG (`renderCustomSvg` / `generateQrSvgString`).
- **Exportação Raster (PNG)**: Rasterização em `<canvas>` 2D (`svgToPngBlob`) com resoluções de 400px até 3600px.
- **Cópia para a Área de Transferência**: Cópia da imagem PNG via `navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])`.

### 2.7 Personalização Visual e de Marca
- **Presets de 1 Clique (`StylePresets`)**: 6 paletas predefinidas (Clássico, Minimal, Cyber, Industrial, PIX e WhatsApp).
- **Formatos de Módulos (`moduleStyle`)**: Quadrados (`square`), arredondados (`rounded`) e círculos (`dots`).
- **Marcadores de Canto (`eyeStyle`)**: Quadrado (`square`), canto arredondado (`rounded`) e círculo (`circle`).
- **Logotipo Central (`logoDataUrl`)**: Upload de imagem (PNG, JPG, WEBP ou SVG sanitizado, até 2 MB) dimensionada a 18% da área do QR Code (`logoDim = qrUnits * 0.18`, `badgeDim = logoDim * 1.18`), limpando os módulos subjacentes e forçando nível de correção de erro `H`.
- **Moldura com Call To Action (`frameStyle` & `frameText`)**: Molduras externas (`none`, `badge-bottom`, `badge-top`, `brutalist-card`, `minimal-card`) com texto CTA escapado (até 32 caracteres).

### 2.8 Suporte PWA (Progressive Web App)
- [`manifest.webmanifest`](./manifest.webmanifest) e [`studio/public/manifest.webmanifest`](./studio/public/manifest.webmanifest) configurados com `display: standalone` e ícones vetoriais.
- Service Workers [`sw.js`](./sw.js) (`qr-pro-pwa-v3.8`) e [`studio/public/sw.js`](./studio/public/sw.js) (`qrpro-studio-v4.1`).

### 2.9 Assistente Contextual Opcional (Google Gemini 2.5 Flash API)
- Módulo isolado em [`src/ai-helper.js`](./src/ai-helper.js) (`window.QR_AI`) integrando o modelo **`gemini-2.5-flash`** (`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent`).
- O aplicativo mantém todas as funcionalidades principais ativas sem chave de API.
- Quando configurada pelo usuário, a chave é armazenada em `localStorage` (`qrpro-gemini-key`) e enviada via cabeçalho `x-goog-api-key`.
- **Funções expostas**:
  - `QR_AI.explainPayload(payload)`: Resume em até 3 frases a finalidade e aparentes riscos de um payload lido.
  - `QR_AI.suggestWhatsappMessages(contexto)`: Retorna um array JSON com 4 sugestões de mensagens para WhatsApp.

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
1. **Sanitização de HTML, SVG e Data URIs**:
   - Todo texto dinâmico inserido em templates HTML/SVG DEVE passar por escape de entidades (`esc()` / `escapeXml()`).
   - SVGs customizados e de cartões de visita DEVEM ser sanitizados com `DOMPurify.sanitize()` ou com o parser de fallback `sanitizeSvg()` (que remove `<script>`, `<foreignObject>`, `<iframe>`, `<object>`, `<embed>` e atributos `on*`/`xlink:`).
   - O atributo `logoDataUrl` DEVE ser validado pela expressão regular `/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i` antes de ser embutido em `<image href="...">`.
2. **Isolamento de Credenciais e Limites de Entrada**:
   - A função `saveState` NUNCA persiste a senha de Wi-Fi (`wifi_pw`) em `localStorage`, isolando-a em `sessionStorage` (`qrpro-wifi_pw`).
   - Quando o modo de privacidade (`isIncognito()` / `#privacyToggle`) está ativo, `saveHistoryItem` ignora o registro no histórico e `saveState` persiste apenas preferências visuais (`SAFE_PERSIST_KEYS`).
   - Uploads de logotipo e importações de arquivos de lote rejeitam arquivos maiores que **2 MB** (`2 * 1024 * 1024` bytes), e o parser de lote limita a entrada a **5.000 linhas**.
3. **Contexto Seguro e Câmera**:
   - O scanner verifica `window.isSecureContext` e protocolos restritos (`file:` e `content:`). Quando bloqueado, exibe o card de diagnóstico (`#scannerNoticeCard`) e destaca o botão de câmera nativa (`#scannerSnapPhotoBtn` com `capture="environment"`).

### 3.3 Integridade Óptica e Correção de Erros (ISO/IEC 18004)
1. **Motor Reed-Solomon e Limite de Versão**:
   - O motor `makeQR` codifica payloads em modo Byte UTF-8 das versões **1 a 20** (`size = version * 4 + 17`, de 21×21 a 97×97 módulos), posicionando padrões localizadores (finders), separadores, padrões de alinhamento, timing patterns, dark module em `(size - 8, 8)`, informações de versão BCH (para `version >= 7`) e selecionando a máscara (`0..7`) de menor penalidade.
   - A função `validateQrMatrixIntegrity` verifica estruturalmente a matriz gerada antes da exportação.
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
│  QR PRO [v3.8]   [01] GERADOR   [02] CARTÕES   [03] SCANNER   [04] HISTÓRICO   [05] LOTE │
└────────────────────────────────────────────────────────────────────────────────────────┘
```

### 4.1 Modo `[01] GERADOR` (`#viewGenerator`)
- **Painel de Tipos (`#typeTabs`)**: Grade de botões para alternar entre os 11 protocolos com ícones e cores de acento dinâmicas (`--accent`).
- **Área de Formulário Dinâmico**: Campos específicos por protocolo com validação de CPF/CNPJ, chave PIX, URL e normalização de DDI.
- **Painel de Estilização**:
  - Seletor de 6 Presets Rápidos (`StylePresets`).
  - Seletores de cor principal (`fgColor`), cor de fundo (`bgColor`) e fundo transparente (`transparentBg`) com medidor de contraste WCAG em tempo real e alerta de polaridade invertida (`isInvertedContrast`).
  - Seletores de formato de módulo (`square`, `rounded`, `dots`), olhos de canto (`square`, `rounded`, `circle`), moldura (`frameStyle`) e texto CTA (`frameText`).
  - Upload de logotipo central (`logoDataUrl`, escala fixa de 18% com elevação automática para `ECC H`).
- **Live Preview Card**: Atualiza o QR Code com debounce de `180ms` (`triggerPreview`) e oferece verificação óptica instantânea (`verifyCurrentQrReadability`).
- **Toolbar de Exportação**: Seletor `SVG` vs `PNG`, resolução (`400px` a `3600px`), botão de download e cópia direta para a área de transferência.

### 4.2 Modo `[02] CARTÕES` (`#viewCards` / `BusinessCardStudio`)
- **Editor de Contato e Equipe**: Campos de Nome Completo, Cargo, Empresa, Telefone, E-mail e Website, seletor de alvo do QR (`vcard` ou `whatsapp`) e chips para alternar, adicionar ou remover membros da equipe.
- **Importação de Equipe**: Importação via texto/CSV (`Nome; Cargo; Empresa; Telefone; Email; Website`).
- **Seletor de Tema Gráfico**: 4 temas (`brutalist-light`, `executive-dark`, `industrial-yellow`, `emerald-studio`), cor de destaque customizável e chave de marcas de corte e sangria de 3mm (`includeCropMarks`).
- **Preview & Exportação 300 DPI**: Prévia vetorial em proporção 90×50mm com exportação individual em `.svg`, `.png` (`1135×663px` com sangria ou `1063×591px` sem sangria) e pacote `.zip` de toda a equipe (`cartoes_equipe_300dpi.zip`).

### 4.3 Modo `[03] SCANNER` (`#viewScanner` / `ScannerView`)
- **Viewfinder Interativo**: Vídeo da câmera ao vivo (`#scannerVideo`), mira laser animada e controles de alternância de câmera frontal/traseira (`toggleCameraFacing`), filtro de alto contraste 200% (`#scannerHighContrastBtn`) e iniciar/parar.
- **Fallback de Câmera Nativa (`#scannerSnapPhotoBtn`)**: Botão com `capture="environment"` e card de diagnóstico acessível (`#scannerNoticeCard`) para contextos sem `getUserMedia` (`file:///`, `content://`).
- **Dropzone de Imagens**: Upload ou arraste de imagens da galeria para decodificação local.
- **Cartão de Resultado**: Exibe badge do protocolo detectado, payload sanitizado e ações: *Abrir Link*, *Copiar*, *Explicar com IA* (no Vanilla PWA quando `QR_AI` possui chave) e *Carregar no Gerador* (autopreenchimento via `parseScannedPayloadToFields`).

### 4.4 Modo `[04] HISTÓRICO` (`#viewHistory` / `HistoryView`)
- **Barra de Ferramentas**: Busca textual em tempo real, filtros por origem/protocolo, botão de exportação `.json` (`exportHistoryJson`) e botão de limpeza total com confirmação modal.
- **Lista de Cartões**: Exibe tipo, origem (`GERADO` / `ESCANEADO`), data/hora, payload em fonte monoespaçada e botões para copiar, reabrir no gerador ou excluir.

### 4.5 Modo `[05] LOTE` (`#viewBatch`)
- **Painel de Entrada Massiva**: Textarea e importação de arquivo `.csv`/`.txt` (até 2 MB / 5.000 itens válidos deduplicados).
- **Processamento e Galeria**: Barra de progresso, grade virtualizada de cartões (`IntersectionObserver` acima de 50 itens) e download individual ou pacote completo `.zip`.

### 4.6 Modais e Diálogos de Apoio
- **Modal de Ajuda e Atalhos (`#helpModal`, tecla `F1`)**: Guia de atalhos de teclado, impressão a 300 DPI e uso da câmera no Google Drive.
- **Modais de Assistente IA e Confirmação**: Configurador de chave da API Gemini (`qrpro-gemini-key`), sugestões de mensagens para WhatsApp e diálogo de confirmação com focus-trap e fechamento via `Escape`.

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
| **Sanitização (OWASP)** | `DOMPurify` + `sanitizeSvg` (`DOMParser`) + `esc()` | `escapeXml()` + Regex Data URI / URL | Mitigação contra XSS em payloads, SVGs e logotipos. |
| **Armazenamento** | `localStorage` + `sessionStorage` + Cache Storage (`v3.8`) | `localStorage` + Cache Storage (`v4.1`) | Persistência local do histórico, tema, estado e funcionamento offline. |
| **Inteligência Artificial** | `src/ai-helper.js` (`gemini-2.5-flash` REST) | — | Explicação opcional de payloads e geração de textos para WhatsApp. |
| **Verificação & QA** | `tests/test_suite.html` (16 casos) + `visual_consistency_runner.html` | `npx.cmd tsx --test src/utils/qrEngine.test.ts` (8 suítes) | Testes automatizados de matriz ISO 18004, builders/parsers RFC e WCAG. |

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
├── sw.js                       # Service Worker raiz (qr-pro-pwa-v3.8)
├── icon.svg                    # Ícone vetorial Neo-Brutalista do QR PRO
│
├── docs/
│   └── designs/                # Documentos de arquitetura EGM (Stage 1 Design Docs)
│       ├── README.md           # Sitemap dos documentos de design
│       └── dual_runtime_architecture.md # Arquitetura sincronizada Vanilla + React Studio
│
├── src/                        # Apresentação 1: Aplicação Vanilla PWA (Zero-Build)
│   ├── README.md               # Contrato EGM (Peanut) do pacote src/
│   ├── qr-pro.html             # SPA completa (v3.8 PRO com 5 modos e Web Worker inline)
│   └── ai-helper.js            # Assistente opcional Google Gemini 2.5 Flash
│
├── studio/                     # Apresentação 2: Aplicação Modular React 19 + TypeScript + Vite
│   ├── README.md               # Contrato EGM do subprojeto studio/
│   ├── package.json            # Manifesto npm, scripts de build, lint e test
│   ├── vite.config.ts          # Configuração Vite + Tailwind v4
│   ├── public/                 # Assets PWA do Studio
│   │   ├── README.md           # Contrato EGM de studio/public/
│   │   ├── sw.js               # Service Worker (qrpro-studio-v4.1)
│   │   ├── manifest.webmanifest# Manifesto PWA do Studio
│   │   └── icon.svg            # Ícone vetorial
│   └── src/                    # Código-fonte TypeScript/React do Studio
│       ├── README.md           # Contrato EGM de studio/src/
│       ├── App.tsx             # Shell principal dos 5 modos e geração em lote
│       ├── main.tsx            # Ponto de montagem React DOM
│       ├── index.css           # Tokens CSS e classes Neo-Brutalistas
│       ├── components/         # Visualizações especializadas
│       │   ├── README.md       # Contrato EGM de studio/src/components/
│       │   ├── BusinessCardStudio.tsx # Studio de Cartões 90×50mm @ 300 DPI
│       │   ├── ScannerView.tsx # Scanner óptico com jsQR e filtro 200%
│       │   └── HistoryView.tsx # Gerenciador de histórico LocalStorage
│       └── utils/              # Núcleo funcional puro
│           ├── README.md       # Contrato EGM de studio/src/utils/
│           ├── qrEngine.ts     # Motor ISO/IEC 18004 Reed-Solomon GF(256) e SVG
│           ├── qrProtocols.ts  # Builders/parsers dos 11 protocolos e Cartões SVG
│           └── qrEngine.test.ts# Suíte de 8 testes unitários (Node/TSX test runner)
│
├── tokens/                     # Fonte única da verdade para Design Tokens (Style Dictionary)
│   ├── color/                  # base.json e semantic.json (Light e Dark)
│   ├── spacing/                # base.json (Grade 8pt e touch-targets 44px/48px)
│   ├── typography/             # base.json (Archivo Black, Space Grotesk, JetBrains Mono)
│   └── elevation/              # base.json (Bordas secas e sombras sem blur)
│
├── tests/                      # Suíte de verificação no navegador
│   ├── test_suite.html         # 16 asserções automatizadas (protocolos, WCAG, Cartões, ISO 18004)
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
Abra `tests/test_suite.html` em um navegador moderno (via servidor HTTP local ou diretamente). A suíte executa **16 asserções automatizadas** (`recordTest(1..16)`):
1. Inicialização do motor QR (`makeQR`, `generateLocalSvg`) e geração de SVG válido.
2. Builder PIX EMVCo BR Code com sufixo CRC16-CCITT (`6304` + 4 dígitos hexadecimais).
3. Builder Wi-Fi com escape de caracteres especiais (`;`, `:`) na senha.
4. Presença do botão de fallback de câmera nativa (`#scannerSnapPhotoBtn`) com `aria-label`.
5. Região de aviso de bloqueio de câmera (`#scannerNoticeCard`) com `role="region"` e `aria-labelledby`.
6. Presença de `aria-label` nos 4 botões de nível ECC (`.hardware-btn[data-ecc]`).
7. Semântica `role="tab"` e `aria-selected` nas abas de modo (`.mode-tab`).
8. Validação matemática local de CPF (`validateCPF`) rejeitando sequências inválidas e aprovando dígitos válidos.
9. Região de anúncio para leitores de tela (`#a11yAnnouncer`) com `aria-live="polite"`.
10. Existência da modal de ajuda (`#helpModal`, `role="dialog"`) e botão de acionamento (`#helpF1Btn`).
11. Abertura de `openHelpModal()` e fechamento via evento de tecla `Escape`.
12. Decodificador reverso (`parseScannedPayloadToFields`) extraindo campos estruturados de vCard, Wi-Fi e PIX EMV.
13. Normalização automática de números de WhatsApp brasileiros com DDI `55` (`normalizeWhatsappNumber`).
14. Renderização vetorial do Cartão de Visita 90×50mm + 3mm de sangria (`viewBox="0 0 1135 663"`) com marcas de corte (`renderBusinessCardSvg`).
15. Alternância funcional para o modo `[02] CARTÕES` (`switchAppMode('cards')`) ativando `#viewCards` e `#modeCardsBtn`.
16. Validação estrutural ISO/IEC 18004 (`validateQrMatrixIntegrity`), Format Info, Alignment Patterns (`v>=7`) e Reed-Solomon `11H`.

### 8.3 Runner de Consistência Visual Multi-Viewport (`tests/visual_consistency_runner.html`)
Abra `tests/visual_consistency_runner.html` (recomendado via servidor HTTP local como `npx serve .` para permitir inspeção same-origin dos iframes). O runner instancia 5 viewports simultâneas (`360×640`, `390×844`, `412×915`, `768×1024` e `1280×800`) e executa 3 verificações programáticas por viewport (15 checks no total):
1. **Ausência de Overflow Horizontal**: Verifica `scrollWidth <= clientWidth + 2`.
2. **Alvos de Toque (WCAG)**: Verifica dimensões mínimas de botões visíveis em telas móveis.
3. **Sem Colisão na Barra Superior**: Verifica ausência de sobreposição entre os `getBoundingClientRect()` dos botões em `.top-bar`.
