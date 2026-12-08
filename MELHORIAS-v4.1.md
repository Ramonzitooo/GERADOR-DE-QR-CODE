# QR PRO v4.1 — Relatório de Melhorias (Interface Enxuta & Progressive Disclosure)

Data: 2026-12-08 · Base: `src/qr-pro.html` v4.0 (commit `a3e9b3c`) · Escopo: UX + Visual, identidade Neo-Brutalista preservada, zero funcionalidade removida.

---

## Diagnóstico que motivou a revisão

Auditoria visual da v4.0 apontou, acima da dobra do Gerador:

- **~30 elementos clicáveis** visíveis antes de qualquer conteúdo (3 no header + 8 na barra técnica + 5 abas de estação + 5 kits + 14 tipos de QR).
- **Jargão técnico exposto cedo demais** (Grade Guia, ECC L/M/Q/H, DPI 72/300/600) para o público-alvo real (lojista gerando placa PIX).
- **Grid de tipos quebrado** (11 tipos numa linha + 3 órfãos na segunda), sem agrupamento lógico.
- **Microcopy do header saturada** ("V4.0 OFFLINE SEGURO" + "GERADOR, CARTÕES 300 DPI & ESCUDO ANTI-GOLPE" juntos).
- **Redundância de caminhos** (Kits e tipos resolvendo as mesmas coisas, em cards separados).

Avaliação visual inicial: **6,5/10 de profissionalismo** — identidade forte, organização fraca.

---

## O que mudou

### 1. Topo enxuto (progressive disclosure)
- **Header**: tag de versão reduzida para `v4.1` e microcopy única: `GERADOR · CARTÕES · SCANNER · LOTE — TUDO NO SEU APARELHO` (as claims "300 DPI" e "anti-golpe" saíram da dobra; o selo "100% LOCAL · SEM NUVEM" continua visível na barra de ajustes).
- **Barra técnica → painel "AJUSTES TÉCNICOS" colapsável** (fechado por padrão):
  - Botão único com resumo vivo: `ECC M · 300 DPI · GRADE ON` (atualiza a cada troca de ECC/DPI/grade).
  - Semântica completa: `aria-expanded`, `aria-controls`, alvo de toque ≥ 44px.
  - Estado persistido em `qrpro-advPanelOpen` (localStorage, respeitando o Modo Privacidade via `saveState`).
  - Todos os controles originais (Grade ON/OFF, ECC L/M/Q/H, DPI 72/300/600) e seus handlers foram **preservados integralmente**.

### 2. Card único de criação + tipos agrupados
- Kits 1-clique e os 14 protocolos agora vivem em **um único card** "COMECE RÁPIDO" (antes: dois blocos com bordas e sombras próprias).
- 14 protocolos **agrupados por categoria** com rótulos mono:
  - **Populares**: WhatsApp, PIX, URL, Wi-Fi
  - **Contato & Eventos**: Contato (vCard), Evento, E-mail, SMS, Telefone
  - **Redes & Marketing**: Redes Sociais, Avaliação Google, Campanha UTM
  - **Local & Extras**: Local (GPS), Texto
- **Ritmo único de 7 colunas** para todos os grupos (14 = 2×7): células de largura idêntica em todas as linhas, fim das linhas órfãs.
- Navegação por setas/teclado entre abas continua funcionando através dos grupos (lista plana de `.type-tab` preservada).
- Mobile (≤ 991px): grade fluida `minmax(88px, 1fr)` com quebra natural por grupo; em telas ≤ 640px o ritmo cai para `minmax(76px, 1fr)` para que o grupo **Populares** caiba inteiro em uma linha de 4 colunas (360px+). Kits 1-clique em mobile: duas colunas por linha (`flex: 1 1 auto; min-width: 46%`), com o último ocupando a largura total.

### 3. Acessibilidade (WCAG 2.2 AA)
- **Skip link** "Pular para o conteúdo principal" (primeiro elemento focável, visível apenas em foco de teclado) → `#mainApp`.
- **Marcador não-cromático** na aba de tipo ativa (barra inferior de 4px) — o estado não depende só de cor (WCAG 1.4.1).
- Painel colapsável com ARIA completo; kits e grupos com `role="group"` / `role="tablist"` + `aria-label`.
- Auditoria de contraste executada (script próprio): todos os pares texto/fundo do design system ≥ 4,5:1 (fg-muted #545450 sobre bg #F4F4EF = 6,89:1; sobre surface-2 = 6,33:1; dark theme ≥ 5,75:1) — paleta confirmada AA, sem necessidade de recolorir tokens.

### 4. Feedback visual
- **Toasts com ícone** por severidade (`check_circle` / `error` / `warning` / `info`), com cor ajustada por tema para contraste no fundo invertido.
- **Animação de surgimento do QR** de prévia (pop-in de 0,3s, apenas na transação inválido→válido — não a cada tecla), desativada com `prefers-reduced-motion: reduce`.
- **Confirmação "Baixado!"** transitória no botão Baixar SVG (1,6s), no mesmo padrão já usado pelo botão Copiar Imagem.
- Estados de carregamento existentes (Gerar PNG, Exportar ZIP, Lote) preservados.

### 5. Hardening de segurança (bug pré-existente corrigido)
- `buildSocialUrl('custom', 'javascript:alert(1)')` retornava `https://javascript:alert(1)`; agora identificadores com **esquema embutido são rejeitados** (`''`) antes de montar a URL.
- Isso **corrige o caso 23 da suíte de testes** — a suíte v4.0 reportava 24/25 aprovados; a v4.1 fecha em **25/25**.

### 6. Infraestrutura de release
- Service Worker: cache `qr-pro-pwa-v4.0` → **`qr-pro-pwa-v4.1`** (força atualização da PWA já instalada nos dispositivos).
- `package.json` → `4.1.0`; título do app e `brand-tag` → v4.1.
- Line endings do `src/qr-pro.html` normalizados (CRLF → LF) — sem impacto funcional.

---

## Verificação executada

| Verificação | Resultado |
| :--- | :--- |
| Suíte de regressão `tests/test_suite.html` (25 casos: protocolos, PIX CRC16, escudo anti-phishing, WCAG, cartões, backup JSON) | **25/25 PASS** (v4.0: 24/25) |
| Checagem de sintaxe (`node --check`) de `sw.js` e `src/ai-helper.js` | OK |
| Geração real de QR (WhatsApp, PIX, texto) no navegador | OK, animação de prévia OK |
| Troca das 5 estações (Gerador/Cartões/Scanner/Histórico/Lote) | Sem erros de console |
| Painel de ajustes: abrir/fechar, persistência e resumo dinâmico | OK |
| Navegação por teclado (setas) entre as 14 abas através dos grupos | OK |
| Tema claro/escuro e viewport mobile 375px | OK |
| Downloads SVG/PNG com feedback de confirmação | OK |
| Erros de console em todos os fluxos testados | Zero |

## Compatibilidade

- **Nenhuma funcionalidade foi removida**; todos os IDs, handlers, protocolos, atalhos (F1, Ctrl+S, Ctrl+Shift+C), Web Worker e rotinas de segurança continuam operando.
- `localStorage` antigo continua válido (chaves `qrpro-*` preservadas); a única chave nova é `qrpro-advPanelOpen`.
- PWA instalada em v4.0: ao receber a v4.1 servida por HTTP(S), o novo nome de cache força o download dos arquivos novos no próximo carregamento.

---

# QR PRO v4.1.1 — Modernização guiada por `modern-web-guidance`

Data: 2026-12-08 · Base: v4.1 · Fonte: guias oficiais do repositório [GoogleChrome/modern-web-guidance](https://github.com/GoogleChrome/modern-web-guidance)

Auditoria do catálogo de guias contra o código do QR PRO identificou 3 padrões modernos ausentes. Todos aplicados com fallback progressivo — nenhuma funcionalidade removida.

## 1. Instalação PWA (`pwa/install-web-app.md`)

- **Web Install API primeiro**: `navigator.install()` quando suportado; `beforeinstallprompt` capturado permanece como fallback (uma das duas vias, nunca as duas no mesmo clique).
- Botão revelado **apenas quando um mecanismo de instalação existe** (nunca um botão não funcional).
- `aria-disabled` em vez de `disabled` durante a tentativa — ativar o botão não derruba o foco do teclado.
- **Foco movido para a região de status `#installStatus`** (`role="status"`, `tabindex="-1"`) antes de ocultar o botão (WCAG 2.4.3 Ordem de Foco).
- Cancelamento (`AbortError`) mantém o botão disponível para nova tentativa.
- Evento de uso único (`beforeinstallprompt`) é guardado e limpo antes de aguardar a escolha do usuário.
- Feedback migra de toast para a região de status (toast + redirecionamento de foco simultâneos se anulam para leitores de tela).

## 2. Ceder a thread em tarefas longas (`performance/break-up-long-tasks.md`)

- Fallback local de geração em lote (quando o Web Worker falha): o laço agora cede a thread **por prazo de 50 ms** (`performance.now()`), não mais a cada 5 itens fixos.
- `scheduler.yield()` quando suportado (Chrome/Edge 129+, Firefox 142+); `setTimeout(0)` como fallback (Safari e anteriores) — recurso detectado a cada volta.

## 3. Toasts persistentes acessíveis (`ui-components/persistent-toast-notifications.md`)

- **Botão "Fechar" explícito em cada toast** (alvo ≥ 24×24px, `aria-label`="Fechar notificação") — dispensável por teclado.
- **Descarte automático pausado** enquanto o foco do teclado estiver dentro do toast (ação/fechar), retomando quando o foco sai.
- **`ariaNotify()` progressivo**: quando a API existe (Chrome 141+), o anúncio sai dela e o toast dispensa `role="status"` para não anunciar duas vezes; sem a API, cada toast continua sendo a região viva de sempre.
- Contêiner promovido a **região nomeada**: `role="region"` + `aria-label="Notificações"` — localizável de forma consistente por leitores de tela.

## Infra de release

- Service Worker: cache `qr-pro-pwa-v4.1` → **`qr-pro-pwa-v4.1.1`**; `package.json` → `4.1.1`.
- Regra CSS `[hidden] { display: none !important; }` garante que o atributo `hidden` (novo fluxo de instalação) sempre vença o `display` das classes de botão.

## Verificação

| Verificação | Resultado |
| :--- | :--- |
| Suíte de regressão `tests/test_suite.html` (25 casos) | 25/25 PASS |
| Checagem de sintaxe (`node --check`) de `sw.js` | OK |
| App carregado no navegador sem erros de console (Gerador/Lote/Histórico) | OK |
| Toast com botão fechar + descarte pausado em foco | OK |
