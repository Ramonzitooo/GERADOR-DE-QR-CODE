# Regras de Engenharia & Arquitetura — QR PRO (v3.8+)

Este documento estabelece as diretrizes de código, segurança e usabilidade do **QR PRO**, em consonância com as regras globais do Acervo Operacional (`rules/AGENTS.md`), o modelo Elephant-Goldfish (EGM), as heurísticas de `cursorrules-stack` e os fluxos defensivos de `ecc-workflows`.

---

## 1. Stack Tecnológica & Princípios de Engenharia
- **Apresentações Sincronizadas**:
  - **Vanilla PWA (`./src`)**: HTML5 Semântico, CSS3 Moderno (Custom Properties & Tokens) e JavaScript Vanilla (ES6+) em arquivo único (`src/qr-pro.html`) + módulo opcional de IA (`src/ai-helper.js`).
  - **React 19 Studio (`./studio`)**: Aplicação modular em React 19, TypeScript, Vite e Tailwind CSS v4 compartilhando o mesmo motor ISO/IEC 18004 (`studio/src/utils/qrEngine.ts`) e builders/parsers de protocolos (`studio/src/utils/qrProtocols.ts`).
- **Processamento Assíncrono**: Geração em lote via **Web Worker dedicado** (`#qr-engine-core` em `src/qr-pro.html`) ou fatiamento não-bloqueante em chunks (`studio/src/App.tsx`).
- **PWA / Offline First**: `sw.js` (`qr-pro-pwa-v3.8`) e `studio/public/sw.js` (`qrpro-studio-v4.1`) com pré-cache local garantido e fallback de navegação offline.
- **Filosofia Karpathy**: Código enxuto, legível e verificável, mantendo paridade entre `src/` e `studio/src/utils/`.

---

## 2. Acessibilidade (WCAG 2.2 Nível AA)
1. **Rótulos Interativos**:
   - Todo elemento `<button>`, `<input>`, `<select>` ou controle customizado DEVE possuir nome acessível claro via texto visível ou atributo `aria-label`/`aria-labelledby`.
   - Botões mecânicos e de hardware (ECC, DPI, Grade Guia) devem descrever explicitamente sua função para leitores de tela.
2. **Alvos de Toque (Touch Targets)**:
   - Alvos clicáveis em dispositivos móveis devem ter dimensões mínimas de **44×44px** ou espaçamento equivalente conforme WCAG 2.5.8.
3. **Contraste de Cores**:
   - Manter relação de contraste mínima de **4.5:1** para textos comuns (`--fg-muted`: `#545450` no modo claro e `#9E9E96` no modo escuro) e **3.0:1** para componentes gráficos e bordas ativas contra o plano de fundo.
4. **Gerenciamento de Foco**:
   - Focus traps implementados e funcionais em todos os modais/diálogos (`role="dialog"` ou `role="alertdialog"`).
   - Fechamento garantido via tecla `Escape`.

---

## 3. Segurança Defensiva (OWASP)
1. **Sanitização de SVG, Texto e Data URIs**:
   - Qualquer inserção de SVG ou dados de entrada DEVE passar por escape rigoroso de entidades XML/HTML (`esc()` / `escapeXml()`), sanitização de SVG (`DOMPurify.sanitize()` / `sanitizeSvg()`) e validação regex de `logoDataUrl` (`/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/i`).
2. **Resiliência de Contexto Seguro & Câmera**:
   - O leitor de QR Code DEVE verificar antecipadamente se o contexto é seguro (`window.isSecureContext`) ou se está rodando em protocolos restritos (`file:///` ou `content://` no Android/Google Drive).
   - Manter obrigatoriamente o botão de captura nativa (`capture="environment"`) como fallback instantâneo offline.
3. **Validação Estrita de Protocolos e Esquemas**:
   - Validação local e offline para dados estruturados: CPF/CNPJ e CRC16-CCITT (PIX), formatação vCard 4.0, sintaxe Wi-Fi (WPA/WEP/nopass), iCalendar 2.0 e bloqueio de esquemas inseguros (`javascript:`, `data:`, `vbscript:`, `file:`, `about:`).

---

## 4. O Que NUNCA Fazer (Anti-Padrões Proibidos)
- ❌ **Nunca** adicionar bibliotecas externas sem fallback offline seguro (`Promise.allSettled`, guards defensivos e limites CSS de ícones).
- ❌ **Nunca** remover o fallback de câmera nativa offline (`capture="environment"`).
- ❌ **Nunca** divergir cores e tipografia no CSS em relação aos tokens centralizados em `tokens/`.
- ❌ **Nunca** silenciar erros de decodificação ou exceções de hardware; sempre fornecer ao usuário o motivo em linguagem clara e uma ação direta de resolução.
