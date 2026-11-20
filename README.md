# QR PRO Blueprint — Gerador, Studio de Cartões & Scanner Universal Neo-Brutalista

> **Ecossistema completo de geração, customização gráfica, criação de cartões de visita a 300 DPI, processamento em lote e leitura óptica de QR Codes — 100% client-side, offline-first, sem trackers ou telemetria.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-25D366?style=for-the-badge&logo=githubpages&logoColor=white)](https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/)
[![Release](https://img.shields.io/badge/Download-Latest_Release-00CFFF?style=for-the-badge&logo=github&logoColor=black)](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest)
![HTML5](https://img.shields.io/badge/HTML5-Vanilla_PWA_v3.8-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-TypeScript_%2B_Vite_8-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![WCAG 2.2](https://img.shields.io/badge/WCAG_2.2-AA_Compliant-15803D?style=for-the-badge)
![Offline First](https://img.shields.io/badge/PWA-Offline_First-A855F7?style=for-the-badge)

---

## 🌐 Acesso Online & Downloads Diretos

| Recurso | Descrição | Link Direto |
| :--- | :--- | :--- |
| **Aplicação Web (GitHub Pages)** | Execute direto no navegador ou instale como PWA no desktop/celular | [Abrir QR PRO Online](https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/) |
| **React 19 Studio (Standalone HTML)** | Build compilado em arquivo HTML único (`qr-pro-studio-standalone.html`), pronto para abrir localmente | [Download Studio Standalone](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest/download/qr-pro-studio-standalone.html) |
| **Vanilla PWA Offline (Pacote ZIP)** | `src/qr-pro.html` + `src/ai-helper.js` + manifesto e Service Worker sem etapa de build | [Download Vanilla PWA (.zip)](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest/download/qr-pro-vanilla-pwa-v3.8.zip) |
| **Todas as Versões & Pacotes** | Histórico de releases, código-fonte compactado e artefatos oficiais | [Ver Releases no GitHub](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases) |

---

## 🧩 Ferramentas e Recursos Integrados

O **QR PRO** reúne **5 estações de trabalho** integradas em uma interface Neo-Brutalista de alto contraste:

### 1. `[01] GERADOR` — Motor ISO/IEC 18004 & 11 Protocolos Estruturados
- **WhatsApp**: Formata `https://wa.me/...` removendo caracteres não numéricos e aplicando DDI `55` automático em números brasileiros de 10 ou 11 dígitos (`normalizeWhatsappNumber`).
- **URL / Deep Links**: Prefixação automática de `https://` e bloqueio de esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`) via `isSafeUrlScheme`.
- **PIX (Banco Central / EMVCo BR Code)**: Validação de chaves (CPF, CNPJ, E-mail, Telefone, EVP), normalização ASCII, `txId` e cálculo de checksum polinomial **CRC16-CCITT (`0xFFFF`, polinômio `0x1021`)**.
- **Wi-Fi**: Sintaxe padrão `WIFI:T:WPA;S:...;P:...;H:...;;` com suporte a WPA/WPA2, WEP, rede aberta (`nopass`) e SSID oculto; senha isolada em `sessionStorage`.
- **vCard 4.0 (RFC 6350)**: Cartão de contato digital completo com atalho direto para envio ao Studio de Cartões (`prefillCardFromContact`).
- **Evento / Calendário (iCalendar RFC 5545)**: Geração de blocos `VCALENDAR` / `VEVENT` em UTC ou dia inteiro (`VALUE=DATE`).
- **E-mail (`mailto:`), SMS (`SMSTO:`), Telefone (`tel:`), Localização GPS (`geo:lat,lng`) e Texto Livre**.
- **Customização Gráfica & Exportação**: Módulos (`square`, `rounded`, `dots`), olhos (`square`, `rounded`, `circle`), 5 estilos de moldura, 6 presets visuais (`StylePresets`), logotipo central com elevação automática para ECC `'H'`, SVG vetorial, PNG até `3600px` e cópia direta para a área de transferência.

### 2. `[02] CARTÕES` — Studio de Cartões de Visita (90×50mm @ 300 DPI)
- **Pronto para Gráfica**: Canvas exato de `1063×591px` (90×50mm a 300 DPI) ou `1135×663px` com sangria técnica de 3mm e marcas de corte vetoriais (`includeCropMarks`).
- **4 Temas Predefinidos (`CARD_THEMES`)**: `brutalist-light`, `executive-dark`, `industrial-yellow` e `emerald-studio`.
- **Alvo Dinâmico & Equipes em Lote**: Alterna o QR entre vCard 4.0 e link direto de WhatsApp, gerencia múltiplos contatos na sessão, importa CSV/TXT e exporta todos os cartões em `.zip` (`cartoes_equipe_300dpi.zip`).

### 3. `[03] SCANNER` — Leitor Óptico & Decodificador Reverso
- **Câmera ao Vivo & Fallbacks Offline**: Leitura contínua via `getUserMedia` (`BarcodeDetector` / `Html5Qrcode` no Vanilla PWA e `jsQR` no React Studio), fallback de captura nativa (`<input capture="environment">`) para contextos `file:///` e `content://`, e leitura por upload / *drag & drop*.
- **Filtro de Alto Contraste (200%)**: Realce em tempo real (`contrast(200%) grayscale(100%)`) para códigos impressos com baixo contraste ou pouca luz.
- **Autopreenchimento Reverso**: Decodifica payloads lidos (`parseEmvTlv` e `parseScannedPayloadToFields`) e reabre qualquer QR diretamente nos campos editáveis do Gerador.

### 4. `[04] HISTÓRICO` — Registro Local Offline & Modo Incógnito
- Armazena até 100 códigos gerados e escaneados em `localStorage` (`qrpro_history_v1`), com busca instantânea, filtros por origem/protocolo, exportação `.json`/`.csv` (protegida contra CSV Injection) e bloqueio total de gravação quando o **Modo Privacidade (Incógnito)** está ativo.

### 5. `[05] LOTE` — Processamento Assíncrono & Exportação ZIP
- Importa listas `.csv`/`.txt` (até 2 MB e 5.000 linhas deduplicadas), gera códigos em background via **Web Worker inline (`#qr-engine-core`)** no Vanilla PWA ou em chunks não-bloqueantes no React Studio, renderiza grades grandes sob demanda via `IntersectionObserver` e empacota todos os arquivos em `.zip`.

### 6. Assistente de IA Opcional (`ai-helper.js` / `aiHelper.ts`)
- Integração client-side opcional com a API **Google Gemini (`gemini-2.5-flash`)** para explicar payloads escaneados e sugerir mensagens de WhatsApp. **Zero chaves embutidas**: o uso só ocorre se o próprio usuário informar sua chave pessoal no navegador (`qrpro-gemini-key` no `localStorage`).

---

## System Overview

O repositório **QR PRO** mantém duas apresentações sincronizadas sobre o mesmo domínio de regras de negócio e motor matemático ISO/IEC 18004 (Reed-Solomon GF(256)):
1. **Vanilla PWA ([`./src`](./src/README.md))**: Aplicação monolítica offline-first em arquivo único (`src/qr-pro.html`) com Web Worker inline (`#qr-engine-core`) e módulo opcional de IA (`src/ai-helper.js`).
2. **React 19 Studio ([`./studio`](./studio/README.md))**: Implementação modular em React 19 + TypeScript + Vite + Tailwind CSS v4 com suíte de testes unitários automatizados (`studio/src/utils/qrEngine.test.ts`).

---

## Local Interface & Invariants

- `[sw.js:CACHE_NAME]` — Identificador do Cache Storage raiz (`'qr-pro-pwa-v3.8'`).
- `[sw.js:LOCAL_ASSETS]` — Lista de assets locais garantidos na instalação (`'./'`, `'./index.html'`, `'./src/qr-pro.html'`, `'./src/ai-helper.js'`, `'./manifest.webmanifest'`, `'./icon.svg'`).
- `[sw.js:EXTERNAL_ASSETS]` — Bibliotecas e fontes de CDN pré-cacheadas via `Promise.allSettled` para não abortar a instalação offline em caso de falha de rede.
- `[sw.js:fetch]` — Ignora requisições não-`GET`; serve do cache com revalidação em background (*Stale-While-Revalidate*) e armazena respostas `status === 200`, `cors` e `opaque`; em falha de navegação (`event.request.mode === 'navigate'`), retorna `./src/qr-pro.html` ou `./index.html`.
- `[index.html]` — Redirecionador HTTP/JS imediato para `src/qr-pro.html`.

---

## Subdirectories & System Boundaries

- **[Vanilla PWA (`./src`)](./src/README.md)**: Aplicação completa single-file (`qr-pro.html`) com Web Worker inline, 11 protocolos RFC/EMVCo, Studio de Cartões 90×50mm @ 300 DPI, Scanner Óptico resiliente e módulo de IA opcional (`ai-helper.js`).
- **[React 19 Studio (`./studio`)](./studio/README.md)**: Arquitetura modular React 19 + TypeScript (`./studio/src`), componentes de visualização ([`./studio/src/components`](./studio/src/components/README.md)), motor puro ISO/IEC 18004 e protocolos ([`./studio/src/utils`](./studio/src/utils/README.md)) e assets PWA ([`./studio/public`](./studio/public/README.md)).
- **Design Tokens (`./tokens`)**: Tokens JSON multi-plataforma (Style Dictionary) para cores (`color/base.json`, `color/semantic.json`), espaçamento e touch targets (`spacing/base.json`), tipografia (`typography/base.json`) e elevação Neo-Brutalista (`elevation/base.json`).
- **Verification Suites (`./tests`)**: Suíte de regressão automatizada no navegador (`test_suite.html`, 16 casos) e auditor multi-viewport (`visual_consistency_runner.html`, 360px a 1280px).
- **Architecture & Verification Docs (`./docs`)**: Especificações de arquitetura ([`./docs/designs`](./docs/designs/README.md)) e relatório consolidado de revisão ([`./docs/verification`](./docs/verification/README.md)).

---

## Global Invariants

- **ISO/IEC 18004 & Nível ECC `'H'` Obrigatório com Logotipo**: Tanto `[src/qr-pro.html:generateLocalSvg]` quanto `[studio/src/utils/qrEngine.ts:generateQrSvgString]` forçam automaticamente `ecl = 'H'` (~30% de recuperação Reed-Solomon) sempre que `logoDataUrl` está definido, limpando os módulos centrais sob o emblema.
- **Sanitização Defensiva contra XSS (OWASP)**: URLs com esquemas `javascript:`, `data:`, `vbscript:`, `file:` ou `about:` são bloqueadas por `isSafeUrlScheme`; `logoDataUrl` aceita exclusivamente URIs `data:image/(png|jpeg|jpg|webp|svg+xml);base64,...`; SVGs e textos passam por escape de entidades XML/HTML e sanitização `DOMPurify`.
- **Conformidade estrita de Protocolos**:
  - **PIX (EMVCo BR Code)**: Normaliza recebedor (até 25 caracteres ASCII maiúsculos), cidade (até 15 caracteres), `txid` (até 25 caracteres alfanuméricos ou `'***'`) e calcula CRC16-CCITT (`0xFFFF`, polinômio `0x1021`) sobre a tag `'6304'`.
  - **WhatsApp**: Higieniza não-dígitos e prefixa automaticamente o DDI `'55'` em números nacionais de 10 ou 11 dígitos.
  - **vCard 4.0 (RFC 6350) & iCalendar 2.0 (RFC 5545) & Wi-Fi**: Escapam delimitadores reservados (`\`, `;`, `,`, `:`) e suportam caminho reverso integral via `parseEmvTlv` e `parseScannedPayloadToFields`.
- **Acessibilidade WCAG 2.2 AA**: Contraste mínimo de 4.5:1 para textos (`--fg-muted`: `#545450` no modo claro e `#9E9E96` no modo escuro) e alvos de toque mínimos de 44×44px.

---

## Global Side Effects

- **Armazenamento Local (`localStorage` / `sessionStorage`)**: Persistência estritamente local da chave `'qrpro_history_v1'` (máximo de 100 itens, desativada em modo incógnito), preferências `'qrpro-*'`, `'qrpro-gemini-key'` (`src/ai-helper.js`) e `'qrpro-wifi_pw'` restrita ao `sessionStorage`.
- **Cache Storage & Service Workers**: Registro offline em `'qr-pro-pwa-v3.8'` (`./sw.js`) e `'qrpro-studio-v4.1'` (`./studio/public/sw.js`).
- **Hardware & APIs de Mídia**: Acesso sob demanda a `navigator.mediaDevices.getUserMedia` (com fallback instantâneo `<input capture="environment">` em contextos restritos `file:` / `content:`), `AudioContext` (beep de leitura), `navigator.vibrate` e `navigator.clipboard`.
- **Rede Externa (Opcional)**: Chamadas `POST` para `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` ocorrem exclusivamente quando o usuário aciona o assistente de IA tendo configurado sua própria chave em `src/ai-helper.js`.

---

## System Verification

- **Testes Unitários do Motor e Protocolos (CLI)**:
  ```powershell
  Set-Location studio; npx.cmd tsx --test src/utils/qrEngine.test.ts
  ```
- **Checagem de Sintaxe JS (CLI)**:
  ```powershell
  node --check sw.js
  node --check src/ai-helper.js
  node --check studio/public/sw.js
  ```
- **Suíte de Regressão e Acessibilidade no Navegador**:
  Abra `tests/test_suite.html` e `tests/visual_consistency_runner.html` em qualquer navegador moderno.

---

## 📁 Estrutura Organizada do Projeto

```text
QR CODE/
├── index.html                  # Ponto de entrada (redireciona para src/qr-pro.html)
├── manifest.webmanifest        # Configuração PWA para instalação no desktop e mobile
├── sw.js                       # Service Worker com estratégia Cache-First offline (v3.8)
├── icon.svg                    # Ícone vetorial oficial do app
├── README.md                   # Blueprint raiz EGM e documentação do projeto
├── AGENTS.md                   # Regras de engenharia, arquitetura e heurísticas defensivas
├── GEMINI.md                   # Especificação técnica detalhada e Design System
│
├── src/                        # Código-fonte da aplicação ativa (Vanilla PWA)
│   ├── README.md               # Contrato de pacote EGM (Peanut) para src/
│   ├── qr-pro.html             # Aplicação completa (v3.8 PRO com Scanner + Cartões + UI)
│   └── ai-helper.js            # Módulo de inteligência contextual via Google Gemini 2.5 Flash
│
├── studio/                     # Implementação modular em React 19 + TypeScript + Vite + Tailwind v4
│   ├── README.md               # Contrato de pacote EGM para studio/
│   ├── public/                 # Manifesto, ícone e Service Worker do Studio (com README.md)
│   └── src/                    # Shell App.tsx, components/ e utils/ (todos com contratos README.md)
│
├── tokens/                     # Design tokens multi-plataforma (Style Dictionary)
│   ├── color/                  # Cores base e semânticas (Claro / Escuro)
│   ├── spacing/                # Grade de 8pt e touch-targets WCAG (44px / 48px)
│   ├── typography/             # Fontes (Archivo Black, Space Grotesk, JetBrains Mono)
│   └── elevation/              # Bordas secas e sombras duras sem blur
│
├── tests/                      # Suíte de verificação automatizada
│   ├── test_suite.html         # Testes de regressão (16 casos), builders RFC, WCAG e Cartões
│   └── visual_consistency_runner.html # Auditoria multi-viewport (360px a 1280px)
│
└── docs/                       # Documentação de arquitetura e auditoria EGM
    ├── designs/                # Decisões arquiteturais (dual_runtime_architecture.md)
    └── verification/           # Relatório consolidado de revisão (goldfish_review_report.md)
```

---

## 🚀 Como Executar

1. **Uso Direto Online (Sem Instalação)**:
   Acesse **[https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/](https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/)** ou baixe o arquivo standalone na aba [Releases](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest).

2. **Uso Direto Local (Vanilla PWA)**:
   Abra `src/qr-pro.html` diretamente em qualquer navegador moderno (zero instalação, 100% offline).

3. **Como PWA (Recomendado para Celular/Tablet)**:
   Sirva a pasta do projeto via qualquer servidor estático HTTP local ou HTTPS:
   ```bash
   npx serve .
   # ou
   python -m http.server 8080
   ```
   Acesse no navegador e clique em **"Instalar App"** na barra superior para fixar na tela inicial do seu celular.

4. **Modo React 19 Studio (`studio/`)**:
   ```bash
   cd studio
   npm install
   npm run dev
   ```

5. **Execução de Testes**:
   - **CLI (Node/TSX)**: `cd studio && npx.cmd tsx --test src/utils/qrEngine.test.ts`
   - **Navegador**: Abra `tests/test_suite.html` no navegador para rodar a suíte completa de 16 verificações de protocolos, integridade, cartões de visita e acessibilidade.

---

## 👤 Autor

**Ramon Cavalcanti** (`@Ramonzitooo`)
