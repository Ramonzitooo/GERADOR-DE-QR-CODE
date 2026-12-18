# QR PRO Blueprint — Gerador, Studio de Cartões & Scanner Universal Neo-Brutalista

> **Ecossistema completo de geração, customização gráfica, criação de cartões de visita a 300 DPI, processamento em lote e leitura óptica de QR Codes — 100% client-side, offline-first, sem trackers ou telemetria.**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-25D366?style=for-the-badge&logo=githubpages&logoColor=white)](https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/)
[![Release](https://img.shields.io/badge/Download-Latest_Release-00CFFF?style=for-the-badge&logo=github&logoColor=black)](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest)
![HTML5](https://img.shields.io/badge/HTML5-Vanilla_PWA_v4.2-E34F26?style=for-the-badge&logo=html5&logoColor=white)
![React 19](https://img.shields.io/badge/React_19-TypeScript_%2B_Vite_8-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![WCAG 2.2](https://img.shields.io/badge/WCAG_2.2-AA_Compliant-15803D?style=for-the-badge)
![Offline First](https://img.shields.io/badge/PWA-Offline_First-A855F7?style=for-the-badge)

---

## 🆕 v4.2 — Sequências no Lote, Receber Compartilhamento & Scanner Tolerante

Três recursos para o dia a dia de quem imprime etiquetas, recebe links de outros apps e lê imagens difíceis (detalhes e verificação em [`MELHORIAS-v4.2.md`](./MELHORIAS-v4.2.md)):

- **Gerador de Sequências no Lote** (`buildBatchSequence`): gera a lista sozinha a partir de prefixo, intervalo, passo, sufixo e largura do número — `MESA-01` a `MESA-40`, `PAT-0001` a `PAT-0500`, ou links numerados como `https://seusite.com/cardapio?mesa=01`. A prévia mostra o primeiro e o último item antes de adicionar, itens repetidos não entram duas vezes e, se o tipo de lote escolhido não aceitar os itens (por exemplo, uma sequência com o tipo WhatsApp), o app avisa na hora.
- **Receber Compartilhamento (Web Share Target)**: com o app instalado, usar "Compartilhar" em um link ou texto e escolher QR PRO abre o Gerador já preenchido; uma imagem compartilhada abre direto no Scanner, na aba de arquivo. O conteúdo fica em um cache de uso único, é apagado assim que o app consome e nunca sai do aparelho.
- **Scanner Tolerante** (`decodeImageFileBestEffort`): quando a leitura de uma imagem falha, o app tenta versões corrigidas dela — cinza com contraste, cores invertidas (captura de tela em modo escuro), preto e branco e ampliação 2× para imagens pequenas — e avisa quando a leitura só foi possível por esse caminho. Arquivo que não consegue ser aberto aparece como erro de arquivo, e não como "nenhum QR encontrado".
- **Infra**: cache do Service Worker `qr-pro-pwa-v4.2`; `package.json` 4.2.0; suíte de regressão com 28 casos (3 novos).

---

## 🆕 v4.1.1 — Modernização guiada por `modern-web-guidance`

Padrões modernos aplicados a partir dos guias oficiais do [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance), sempre com fallback progressivo (detalhes em [`MELHORIAS-v4.1.md`](./MELHORIAS-v4.1.md)):

- **Instalação PWA (Web Install API)**: `navigator.install()` quando suportado, com `beforeinstallprompt` como fallback; botão revelado só quando a instalação é possível; `aria-disabled` em vez de `disabled` (não derruba o foco); foco movido para a região de status antes de ocultar o botão (WCAG 2.4.3); cancelamento mantém o botão para nova tentativa.
- **Ceder a thread em tarefas longas**: o fallback de geração em lote agora usa prazo de 50 ms + `scheduler.yield()` (Chrome/Edge 129+, Firefox 142+) com `setTimeout` como fallback (Safari e demais) — UI responsiva durante lotes grandes.
- **Toasts persistentes acessíveis**: botão "Fechar" explícito em cada toast (≥ 24×24px), descarte automático **pausado** enquanto o foco do teclado está dentro do toast, `ariaNotify()` progressivo (Chrome 141+) com região viva como fallback e contêiner promovido a região nomeada (`role="region"` + `aria-label="Notificações"`).
- **Infra**: cache do Service Worker `qr-pro-pwa-v4.1.1`; `package.json` 4.1.1.

---

## 🆕 v4.1 — Interface Enxuta & Progressive Disclosure

Revisão de UX com a identidade Neo-Brutalista preservada (detalhes completos em [`MELHORIAS-v4.1.md`](./MELHORIAS-v4.1.md)):

- **Topo enxuto**: controles técnicos (Grade Guia / ECC / DPI) agora ficam em painel **colapsável por padrão**, com resumo vivo `ECC M · 300 DPI · GRADE ON` e estado persistente (`qrpro-advPanelOpen`).
- **Card único de criação**: Kits 1-clique + os 14 protocolos reunidos em um só card, com grupos por categoria (**Populares**, **Contato & Eventos**, **Redes & Marketing**, **Local & Extras**) em ritmo único de 7 colunas (14 = 2×7).
- **Acessibilidade reforçada**: skip link "Pular para o conteúdo", marcador não-cromático (barra inferior) na aba de tipo ativa (WCAG 1.4.1), painel colapsável com `aria-expanded`/`aria-controls` e microcopy do header reduzida a uma linha.
- **Feedback visual**: toasts com ícones por severidade, animação de surgimento do QR de prévia (respeitando `prefers-reduced-motion`) e confirmação transitória "Baixado!" no download SVG.
- **Hardening**: `buildSocialUrl('custom', …)` agora rejeita identificadores com esquema embutido (`javascript:`, `data:` etc.) — corrige o caso 23 da suíte de testes.
- **Service Worker**: cache atualizado para `qr-pro-pwa-v4.1`, forçando a atualização da PWA instalada.

---

## 🌐 Acesso Online & Downloads Diretos

| Recurso | Descrição | Link Direto |
| :--- | :--- | :--- |
| **Aplicação Web (GitHub Pages)** | Execute direto no navegador ou instale como PWA no desktop/celular | [Abrir QR PRO Online](https://ramonzitooo.github.io/GERADOR-DE-QR-CODE/) |
| **React 19 Studio (Standalone HTML)** | Build compilado em arquivo HTML único (`qr-pro-studio-standalone.html`), pronto para abrir localmente | [Download Studio Standalone](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest/download/qr-pro-studio-standalone.html) |
| **Vanilla PWA Offline (Pacote ZIP)** | `src/qr-pro.html` + `src/ai-helper.js` + manifesto e Service Worker sem etapa de build | [Download Vanilla PWA (.zip)](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases/latest/download/qr-pro-vanilla-pwa-v4.1.1.zip) |
| **Todas as Versões & Pacotes** | Histórico de releases, código-fonte compactado e artefatos oficiais | [Ver Releases no GitHub](https://github.com/Ramonzitooo/GERADOR-DE-QR-CODE/releases) |

---

## 🧩 Ferramentas e Recursos Integrados

O **QR PRO** reúne **5 estações de trabalho** integradas em uma interface Neo-Brutalista de alto contraste com paridade completa entre **Vanilla PWA (`./src`)** e **React 19 Studio (`./studio`)**:

### 1. `[01] GERADOR` — Motor ISO/IEC 18004 Multi-Modo, 14 Protocolos, Kits 1-Clique & Regra 10:1
- **Motor ISO/IEC 18004 Inteligente (`makeQR`)**: Detecção automática do modo mais compacto (**Numérico `0b0001`**, **Alfanumérico `0b0010`** ou **Byte UTF-8 `0b0100`**), reduzindo o número de módulos em até 35% para códigos numéricos, URLs em maiúsculas e etiquetas patrimoniais, com badge em tempo real (`encodingMode`) e **Calculadora de Tamanho Mínimo de Impressão (Regra 10:1)** (`getRecommendedPrintSizeCm` para Mesa 30cm, Balcão 1m, Vitrine 3m e Banner 5m).
- **Kits Prontos de Negócio (1 Clique)**: *Placa PIX Balcão*, *Wi-Fi Clientes*, *Avalie no Google 5★*, *Instagram / Bio* e *WhatsApp Comercial* — aplicam protocolo, paleta, olhos, moldura CTA e exemplo coerentes com 1 clique.
- **WhatsApp**: Formata `https://wa.me/...` removendo caracteres não numéricos, aplicando DDI `55` automático em números brasileiros de 10 ou 11 dígitos (`normalizeWhatsappNumber`), frases prontas e botão **"Sugerir com IA"**.
- **URL / Deep Links**: Prefixação automática de `https://` e bloqueio de esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`) via `isSafeUrlScheme`.
- **PIX (Banco Central / EMVCo BR Code)**: Validação de chaves (CPF, CNPJ, E-mail, Telefone, EVP), normalização ASCII, `txId` e cálculo de checksum polinomial **CRC16-CCITT (`0xFFFF`, polinômio `0x1021`)**.
- **Wi-Fi**: Sintaxe padrão `WIFI:T:WPA;S:...;P:...;H:...;;` com suporte a WPA/WPA2, WEP, rede aberta (`nopass`) e SSID oculto; senha isolada em `sessionStorage`.
- **vCard 4.0 (RFC 6350)**: Cartão de contato digital completo com download direto **`.VCF`** e atalho para o Studio de Cartões (`prefillCardFromContact`).
- **Evento / Calendário (iCalendar RFC 5545)**: Geração de blocos `VCALENDAR` / `VEVENT` em UTC ou dia inteiro (`VALUE=DATE`), com download direto **`.ICS`**.
- **Redes Sociais (`social`), Avaliação Google (`review`) & Campanha UTM (`utm`)**: Normalização de `@usuario` para Instagram, LinkedIn, TikTok, YouTube e X (`buildSocialUrl`), link direto de avaliação por Place ID ou `g.page/r/` (`buildGoogleReviewUrl`) e construtor de links rastreáveis `utm_source`/`utm_medium`/`utm_campaign`/`utm_content` (`buildUtmUrl`).
- **E-mail (`mailto:`), SMS (`SMSTO:`), Telefone (`tel:`), Localização GPS (`geo:lat,lng`) e Texto Livre**.
- **Customização Gráfica Avançada, Verificação Óptica & Impressão**: Módulos (`square`, `rounded`, `dots`, **`diamond`** e **`classy`**), olhos (`square`, `rounded`, `circle`) com **Cor Independente dos Olhos (`eyeColor`)**, **Gradiente Linear (`gradientEnabled`, `gradientColor2`, ângulos `0°/45°/90°/135°`)** com contraste WCAG calculado pela pior cor, 5 estilos de moldura, 6 presets visuais (`StylePresets`), logotipo central com elevação automática para ECC `'H'`, verificador óptico, compartilhamento nativo (`navigator.share`), **Impressão de Placa de Balcão**, SVG vetorial, PNG até `3600px` e atalhos `Ctrl+S` (baixar) e `Ctrl+Shift+C` (copiar PNG).

### 2. `[02] CARTÕES` — Studio de Cartões de Visita Frente & Verso (90×50mm @ 300 DPI + Folha A4)
- **Frente & Verso (Dupla Face) Pronto para Gráfica & Impressão Caseira**: Alternância ao vivo entre **Frente** (`renderBusinessCardSvg`) e **Verso** (`renderBusinessCardBackSvg`, com marca em destaque, `tagline` opcional e QR centralizado) em `1063×591px` (90×50mm @ 300 DPI) ou `1135×663px` com sangria técnica de 3mm e marcas de corte vetoriais (`includeCropMarks`), além de **Folha A4 pronta para impressão e corte com 10 cartões (Frente ou Verso, grade 2×5 em escala real 90×50mm)**.
- **4 Temas Predefinidos (`CARD_THEMES`)**: `brutalist-light`, `executive-dark`, `industrial-yellow` e `emerald-studio`, com cor de destaque customizável.
- **4 Alvos Dinâmicos de QR & Equipes em Lote**: Alterna o QR entre **vCard 4.0**, **WhatsApp**, **Website** e **PIX**, duplica cartões em 1 clique, baixa modelo `.CSV` pronto, importa CSV/TXT e exporta todos os cartões em `.zip` (`cartoes_equipe_300dpi.zip`).

### 3. `[03] SCANNER` — Leitor Óptico, Escudo Anti-Golpe & Inspetor PIX Transparente
- **Câmera ao Vivo, lanterna/torch & Fallbacks Offline**: Leitura contínua via `getUserMedia` (`BarcodeDetector` / `Html5Qrcode` no Vanilla PWA e `BarcodeDetector` + `jsQR` no React Studio), fallback garantido de captura nativa (`<input capture="environment">`) para contextos `file:///` e `content://`, leitura por upload / *drag & drop* e colagem de imagem (`Ctrl+V`).
- **Leitura de Imagens Difíceis (`decodeImageFileBestEffort`)**: A imagem original é tentada primeiro; sem resultado, o app gera versões corrigidas em canvas (cinza com contraste, cores invertidas, preto e branco por Otsu e ampliação 2×) e tenta de novo, cedendo a thread entre uma e outra. Resolve capturas de tela em modo escuro, fotos lavadas e QR Codes pequenos.
- **Escudo Anti-Phishing Local (`analyzePayloadSecurity`)**: Inspeção 100% offline antes de abrir qualquer link (incluindo `url`, `whatsapp`, `social`, `review` e `utm`) — detecta domínios homógrafos Punycode (`xn--`), credenciais enganosas com `@` na URL, IPs numéricos diretos, HTTP sem criptografia, encurtadores opacos, downloads executáveis (`.apk`, `.exe`, `.msi`, `.scr`, `.bat`) e redes Wi-Fi abertas/WEP.
- **Inspetor PIX Transparente com CRC16-CCITT**: Decompõe qualquer QR Code PIX lido exibindo **Recebedor, Cidade, Valor em R$, Chave ou URL Dinâmica, TxID** e valida matematicamente a assinatura **`CRC16 Válido ✓`** vs **`CRC16 Adulterado ✗`** antes do pagamento.
- **Ações Inteligentes de 1 Clique**: Botões contextuais pós-leitura para **Salvar Contato (`.VCF`)**, **Salvar Evento (`.ICS`)**, **Copiar Senha Wi-Fi**, **Copiar PIX Copia e Cola**, **Compartilhar**, **Explicar com IA** e **Autopreenchimento Reverso no Gerador** (todos os 14 protocolos).

### 4. `[04] HISTÓRICO` — Favoritos Fixados, Estatísticas, Backup/Restore `.JSON` & CSV OWASP
- Armazena até 100 códigos gerados e escaneados em `localStorage` (`qrpro_history_v1`), com **Mini Estatísticas Locais** (Gerados, Lidos, Fixados e Top Protocolo), **Fixar no Topo (`pinned`)**, busca instantânea, filtros completos (`Todos`, `Fixados`, `Gerados`, `Lidos`, `WhatsApp`, `PIX`, `Contato`, `Wi-Fi`, `Evento`, `Links`, `Redes`, `Avaliação`, `UTM`), download individual em PNG, exportação **`.CSV`** (protegida contra CSV Formula Injection via `sanitizeCsvCell`), exportação **`.JSON`** e **Importação/Restauração de Backup `.JSON`** validada por `validateHistoryImportJson` (mesclando sem duplicar e preservando fixados), além de bloqueio total quando o **Modo Privacidade (Incógnito)** está ativo.

### 5. `[05] LOTE` — Entrada Rápida, Sequências Numéricas, Folhas de Etiquetas A4 & Processamento Assíncrono
- Permite colar listas diretamente na **Caixa de Entrada Rápida** com contador ao vivo de itens válidos, **gerar sequências numéricas** (`buildBatchSequence`: prefixo, primeiro e último número, passo, sufixo e zeros à esquerda — mesas, patrimônio, ingressos e links numerados) ou importar arquivos `.csv`/`.txt` (até 2 MB e 5.000 linhas deduplicadas), baixar **Modelo `.CSV`** por protocolo, gerar códigos em background via **Web Worker inline (`#qr-engine-core`)** no Vanilla PWA ou em chunks não-bloqueantes no React Studio, renderizar grades grandes sob demanda via `IntersectionObserver`, empacotar em `.zip` e **Imprimir Folhas de Etiquetas Adesivas A4** multi-página com 3 presets (`2×5 Grande`, `3×7 Pimaco`, `4×10 Patrimônio`).

### 6. Assistente de IA Opcional & Privado (`ai-helper.js` / `aiHelper.ts`)
- Integração client-side opcional com a API **Google Gemini (`gemini-2.5-flash`)** para explicar payloads escaneados e sugerir mensagens de WhatsApp. **Zero chaves embutidas**: por padrão a chave do usuário fica restrita apenas à aba atual (`sessionStorage`, com opção explícita de `localStorage`), **mascara automaticamente senhas de Wi-Fi (`P:...`) e tokens secretos (`redactSensitivePayload`)** antes do envio e respeita integralmente o Modo Privacidade.

---

## System Overview

O repositório **QR PRO** mantém duas apresentações sincronizadas sobre o mesmo domínio de regras de negócio e motor matemático ISO/IEC 18004 (Reed-Solomon GF(256)):
1. **Vanilla PWA ([`./src`](./src/README.md))**: Aplicação monolítica offline-first em arquivo único (`src/qr-pro.html`) com Web Worker inline (`#qr-engine-core`) e módulo opcional de IA (`src/ai-helper.js`).
2. **React 19 Studio ([`./studio`](./studio/README.md))**: Implementação modular em React 19 + TypeScript + Vite + Tailwind CSS v4 com suíte de testes unitários automatizados (`studio/src/utils/qrEngine.test.ts`).

---

## Local Interface & Invariants

- `[sw.js:CACHE_NAME]` — Identificador do Cache Storage raiz (`'qr-pro-pwa-v4.2'`).
- `[sw.js:SHARE_TARGET_CACHE]` — Cache de uso único do Web Share Target (`'qr-pro-share-target-v1'`): guarda o conteúdo recebido por "Compartilhar" até o app consumi-lo e apagá-lo; preservado na ativação e substituído a cada novo compartilhamento.
- `[sw.js:LOCAL_ASSETS]` — Lista de assets locais garantidos na instalação (`'./'`, `'./index.html'`, `'./src/qr-pro.html'`, `'./src/ai-helper.js'`, `'./manifest.webmanifest'`, `'./icon.svg'`).
- `[sw.js:EXTERNAL_ASSETS]` — Bibliotecas e fontes de CDN pré-cacheadas via `Promise.allSettled` para não abortar a instalação offline em caso de falha de rede.
- `[sw.js:fetch]` — Intercepta apenas o `POST` de compartilhamento destinado a `src/qr-pro.html` (Web Share Target: grava o conteúdo e responde com redirecionamento `303` para o app) e ignora as demais requisições não-`GET`; bloqueia estritamente endpoints de API externa; serve do cache com revalidação em background (*Stale-While-Revalidate*) apenas para origens confiáveis e respostas `status === 200` válidas (anti-cache poisoning); em falha de navegação (`event.request.mode === 'navigate'`), retorna `./src/qr-pro.html` ou `./index.html`.
- `[index.html]` — Redirecionador HTTP/JS imediato para `src/qr-pro.html`.

---

## Subdirectories & System Boundaries

- **[Vanilla PWA (`./src`)](./src/README.md)**: Aplicação completa single-file (`qr-pro.html`) com Web Worker inline, motor ISO multi-modo, 14 protocolos RFC/EMVCo, Escudo Anti-Phishing & Inspetor PIX CRC16, Studio de Cartões Frente & Verso 90×50mm @ 300 DPI + Folha A4, Etiquetas Adesivas A4, Scanner Óptico resiliente e módulo de IA opcional (`ai-helper.js`).
- **[React 19 Studio (`./studio`)](./studio/README.md)**: Arquitetura modular React 19 + TypeScript (`./studio/src`), componentes de visualização ([`./studio/src/components`](./studio/src/components/README.md)), motor puro ISO/IEC 18004 e protocolos ([`./studio/src/utils`](./studio/src/utils/README.md)) e assets PWA ([`./studio/public`](./studio/public/README.md)).
- **Design Tokens (`./tokens`)**: Tokens JSON multi-plataforma (Style Dictionary) para cores (`color/base.json`, `color/semantic.json`), espaçamento e touch targets (`spacing/base.json`), tipografia (`typography/base.json`) e elevação Neo-Brutalista (`elevation/base.json`).
- **Verification Suites (`./tests`)**: Suíte de regressão automatizada no navegador (`test_suite.html`, 28 casos) e auditor multi-viewport (`visual_consistency_runner.html`, 360px a 1280px).
- **Architecture & Verification Docs (`./docs`)**: Especificações de arquitetura ([`./docs/designs`](./docs/designs/README.md)) e relatório consolidado de revisão ([`./docs/verification`](./docs/verification/README.md)).

---

## Global Invariants

- **ISO/IEC 18004 & Nível ECC `'H'` Obrigatório com Logotipo**: Tanto `[src/qr-pro.html:generateLocalSvg]` quanto `[studio/src/utils/qrEngine.ts:generateQrSvgString]` forçam automaticamente `ecl = 'H'` (~30% de recuperação Reed-Solomon) sempre que `logoDataUrl` está definido, limpando os módulos centrais sob o emblema.
- **Sanitização Defensiva contra XSS, CSS Exfiltration & CSV Injection (OWASP)**: URLs com esquemas `javascript:`, `data:`, `vbscript:`, `file:` ou `about:` são bloqueadas por `isSafeUrlScheme`; `logoDataUrl` aceita exclusivamente URIs `data:image/(png|jpeg|jpg|webp|svg+xml);base64,...`; SVGs passam por CSP estrita (`form-action 'none'`) e sanitização que remove `url(...)`, `@import` e `expression(...)` em estilos inline; exportações CSV neutralizam fórmulas (`=`, `+`, `-`, `@`, `\t`, `\r`) via `sanitizeCsvCell`.
- **Escudo Anti-Phishing & Inspetor PIX Transparente**: Todo payload escaneado é avaliado localmente por `analyzePayloadSecurity` (detectando `xn--`, `@` spoofing, IP literal, HTTP sem TLS, encurtadores, `.apk`/`.exe` e Wi-Fi aberto/WEP) e `inspectPixPayload` (recalculando CRC16-CCITT e exibindo Recebedor, Cidade, Valor e validade da assinatura).
- **Conformidade estrita de Protocolos**:
  - **PIX (EMVCo BR Code)**: Normaliza recebedor (até 25 caracteres ASCII maiúsculos), cidade (até 15 caracteres), `txid` (até 25 caracteres alfanuméricos ou `'***'`) e calcula CRC16-CCITT (`0xFFFF`, polinômio `0x1021`) sobre a tag `'6304'`.
  - **WhatsApp**: Higieniza não-dígitos e prefixa automaticamente o DDI `'55'` em números nacionais de 10 ou 11 dígitos.
  - **vCard 4.0 (RFC 6350) & iCalendar 2.0 (RFC 5545) & Wi-Fi**: Escapam delimitadores reservados (`\`, `;`, `,`, `:`) e suportam caminho reverso integral via `parseEmvTlv` e `parseScannedPayloadToFields`.
- **Acessibilidade WCAG 2.2 AA**: Contraste mínimo de 4.5:1 para textos (`--fg-muted`: `#545450` no modo claro e `#9E9E96` no modo escuro) e alvos de toque mínimos de 44×44px em todas as resoluções.

---

## Global Side Effects

- **Armazenamento Local (`localStorage` / `sessionStorage`)**: Persistência estritamente local da chave `'qrpro_history_v1'` (máximo de 100 itens com preservação de itens `pinned`, desativada em modo incógnito), preferências `'qrpro-*'`, `'qrpro-gemini-key'` (`sessionStorage` por padrão, `localStorage` opcional) e `'qrpro-wifi_pw'` restrita ao `sessionStorage`.
- **Cache Storage & Service Workers**: Registro offline em `'qr-pro-pwa-v4.2'` (`./sw.js`) e `'qrpro-studio-v4.3'` (`./studio/public/sw.js`). O cache `'qr-pro-share-target-v1'` guarda temporariamente o conteúdo recebido por "Compartilhar"; o app o apaga assim que o consome (conteúdo com mais de 24 horas é ignorado e apagado da mesma forma).
- **Compartilhamento Recebido (Web Share Target)**: Com o PWA instalado, o sistema pode entregá-lo como destino de "Compartilhar" (texto, link ou imagem). O conteúdo vai do Service Worker para o cache de uso único acima e nunca é enviado a nenhum servidor.
- **Hardware & APIs de Mídia**: Acesso sob demanda a `navigator.mediaDevices.getUserMedia` (com fallback instantâneo `<input capture="environment">` em contextos restritos `file:` / `content:`), `AudioContext` (beep de leitura), `navigator.vibrate`, `navigator.share` e `navigator.clipboard`.
- **Rede Externa (Opcional)**: Chamadas `POST` para `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent` ocorrem exclusivamente quando o usuário aciona o assistente de IA tendo configurado sua própria chave e após mascaramento local de segredos (`redactSensitivePayload`).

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
├── sw.js                       # Service Worker com estratégia Cache-First segura e Web Share Target
├── icon.svg                    # Ícone vetorial oficial do app
├── README.md                   # Blueprint raiz EGM e documentação do projeto
├── AGENTS.md                   # Regras de engenharia, arquitetura e heurísticas defensivas
├── GEMINI.md                   # Especificação técnica detalhada e Design System
│
├── src/                        # Código-fonte da aplicação ativa (Vanilla PWA)
│   ├── README.md               # Contrato de pacote EGM (Peanut) para src/
│   ├── qr-pro.html             # Aplicação completa (v4.2 PRO com Motor Multi-Modo, 14 Protocolos, Etiquetas A4, Frente/Verso + IA)
│   └── ai-helper.js            # Módulo de IA opcional (Gemini 2.5 Flash com redaction e sessionStorage)
│
├── studio/                     # Implementação modular em React 19 + TypeScript + Vite + Tailwind v4
│   ├── README.md               # Contrato de pacote EGM para studio/
│   ├── public/                 # Manifesto, ícone e Service Worker do Studio (v4.3, com README.md)
│   └── src/                    # Shell App.tsx, components/, lib/ e utils/ (todos com contratos README.md)
│
├── tokens/                     # Design tokens multi-plataforma (Style Dictionary)
│   ├── color/                  # Cores base e semânticas (Claro / Escuro)
│   ├── spacing/                # Grade de 8pt e touch-targets WCAG (44px / 48px)
│   ├── typography/             # Fontes (Archivo Black, Space Grotesk, JetBrains Mono)
│   └── elevation/              # Bordas secas e sombras duras sem blur
│
├── tests/                      # Suíte de verificação automatizada
│   ├── test_suite.html         # Testes de regressão (28 casos), Motor Multi-Modo, 14 Protocolos, Escudo PIX/URL, Backup JSON, Cartões, Sequências e Share Target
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
   Abra `src/qr-pro.html` diretamente em qualquer navegador moderno (zero instalação, 100% offline) ou execute `npm run dev` para iniciar o servidor local em `http://localhost:7100/`. O comando aceita `-- --port <porta> --host <endereço>` quando necessário.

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
   - **Navegador**: Abra `tests/test_suite.html` no navegador para rodar a suíte completa de 28 verificações de protocolos, Escudo Anti-Phishing/PIX CRC16, CSV OWASP, cartões de visita, acessibilidade, sequências de lote e recebimento de compartilhamento.

---

## 👤 Autor

**Ramon Cavalcanti** (`@Ramonzitooo`)
