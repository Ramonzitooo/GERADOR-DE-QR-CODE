# QR PRO v4.2 — Relatório de Melhorias (Sequências no Lote, Receber Compartilhamento & Scanner Tolerante)

Data: 2026-12-18 · Base: `main` em `4526942` (release v4.1.1) · Escopo: Vanilla PWA (`./src`, `./sw.js`, `manifest.webmanifest`). O React Studio (`./studio`) não foi alterado nesta versão.

---

## O que mudou

### 1. Gerador de Sequências Numéricas no Lote

Onde: `[05] LOTE`, dentro do bloco **Entrada Rápida**.

- **Campos**: prefixo, primeiro número, último número, passo (padrão 1), sufixo e largura do número (automática = quantidade de dígitos do maior número, ou fixa em 2 a 5 dígitos).
- **Prévia antes de adicionar**: o selo (em região viva, `aria-live="polite"`) mostra o primeiro item, o último e a quantidade, ou o motivo da recusa.
- **Adicionar sem repetir**: os itens entram somados à lista que já existe; os que já estão na lista não entram de novo; o limite de 5.000 itens da lista é respeitado.
- **Recusas explicadas**: último número menor que o primeiro, passo inválido, sequência acima do limite, e prefixo ou sufixo com vírgula, ponto e vírgula, aspas ou tabulação (esses caracteres separam os itens da lista e dividiriam cada item).
- **Aviso de tipo**: se nenhum item da lista valer para o tipo de lote escolhido (por exemplo, uma sequência com o tipo WhatsApp), um aviso diz quais tipos usar.
- **Casos de uso**: `MESA-01` a `MESA-40`, `PAT-0001` a `PAT-0500`, ou links numerados colocando o endereço no prefixo (`https://seusite.com/cardapio?mesa=`).
- A lógica fica em `buildBatchSequence`, uma função pura (sem DOM), coberta pelos casos 26 e 28 da suíte.

### 2. Receber Compartilhamento (Web Share Target)

Com o app instalado, usar **Compartilhar** em um link ou texto e escolher QR PRO abre o Gerador já preenchido.

- **`manifest.webmanifest`**: declara `share_target` (método `POST`, `multipart/form-data`) com `title`, `text`, `url` e arquivos `image/*`.
- **`sw.js`**: intercepta apenas o `POST` de compartilhamento destinado a `src/qr-pro.html`; grava o conteúdo no cache `qr-pro-share-target-v1` e responde com redirecionamento `303` para `src/qr-pro.html#share-target`. Um compartilhamento novo substitui o anterior.
- **App (`consumeWebShareTarget`)**: ao abrir em `#share-target`, lê o cache, apaga o cache e limpa a âncora da barra de endereço. Para onde vai cada conteúdo:
  - link (campo de URL, ou texto que é só um link) → Gerador, tipo URL;
  - texto que é só um telefone → Gerador, tipo WhatsApp, com o número normalizado;
  - imagem → Scanner, na aba de arquivo, sem acionar a câmera;
  - qualquer outro texto → Gerador, tipo Texto.
- **Privacidade**: o conteúdo nunca sai do aparelho. O cache é de uso único (apagado ao consumir); conteúdo com mais de 24 horas é ignorado e apagado; uma abertura comum do app descarta a sobra de um compartilhamento que não chegou a ser consumido. Link com esquema inseguro (`javascript:`) é descartado.
- As entradas do cache são localizadas pelo nome, e não por URL relativa à página, para funcionar tanto na raiz quanto em subpasta (GitHub Pages).

### 3. Scanner Tolerante

Vale para leitura por arquivo: upload, *drag & drop*, colagem e imagem recebida por compartilhamento.

- **Ordem das tentativas** (`decodeImageFileBestEffort`): primeiro a imagem original, na mesma ordem de antes (detector nativo, depois `Html5Qrcode`). Se nada for lido, versões corrigidas da imagem são tentadas na sequência e a primeira que for lida encerra: cinza com contraste, cores invertidas (captura de tela em modo escuro), preto e branco (limiar de Otsu) e, para imagens de até 750 px, ampliação 2×.
- **Desempenho**: as versões corrigidas são limitadas a 1500 px no lado maior e a thread é cedida entre uma tentativa e outra (`scheduler.yield()` ou `setTimeout`).
- **Aviso**: quando a leitura só foi possível por uma versão corrigida, o app avisa qual foi usada.
- **Arquivo que não abre** (corrompido ou em formato não suportado): passa a aparecer como erro de arquivo. Antes caía em "Nenhum QR Code detectado".

### 4. Ajustes de apoio

- `playScanBeep`: só vibra se o usuário já tiver tocado na página. O app aberto por um compartilhamento ainda não teve toque, e o navegador bloquearia a chamada.

### 5. Infra de release

- Service Worker: cache `qr-pro-pwa-v4.1.1` → **`qr-pro-pwa-v4.2`** (força a atualização da PWA instalada). O cache `qr-pro-share-target-v1` é preservado na ativação.
- `package.json` → 4.2.0; título do app e `brand-tag` → v4.2.
- Suíte de regressão: 25 → **28 casos**.

---

## Verificação executada

Ambiente: Google Chrome em modo headless no Windows, controlado pelo protocolo DevTools por scripts em Node (sem dependências). Esse Chrome não oferece `BarcodeDetector`, portanto a leitura de imagens foi exercitada pelo caminho `Html5Qrcode`.

| Verificação | Resultado |
| :--- | :--- |
| Sintaxe: scripts inline de `src/qr-pro.html` e `tests/test_suite.html`, `sw.js`, `src/ai-helper.js`; JSON de `manifest.webmanifest` e `package.json` | OK |
| Suíte de regressão `tests/test_suite.html` | **28/28** (25 anteriores + casos 26, 27 e 28) |
| Sequências no Lote: roteiro com clique de mouse real, em 1280 px e em 375 px, até a geração do lote | **20/20** |
| Scanner tolerante: roteiro com QR Codes gerados pelo motor do app | **12/12** |
| Share Target: roteiro na raiz do servidor local | **23/23** |
| Share Target: roteiro em subpasta (mesmo formato do GitHub Pages) | **23/23** |
| Erros de console nos fluxos acima | Nenhum novo |

Evidências principais:

- **Imagem invertida** (módulos claros sobre fundo escuro): o caminho direto não lê; a retentativa "cores invertidas" lê.
- **Baixo contraste** (cinza 110 sobre cinza 128): lida pela retentativa "cinza com contraste".
- **Imagem de 3200×2400 sem QR** (todas as retentativas falham): cerca de 0,5 s.
- **Share Target**: o `POST` recebe um redirecionamento do Service Worker; o conteúdo guardado é idêntico ao enviado; link, telefone e imagem chegam ao lugar certo; o cache é apagado depois do uso; manifesto lido sem erros.
- **Layout das sequências**: conferido por captura de tela em 1280 px e 375 px; os controles têm a mesma altura dos campos já existentes do app.

---

## Limitações e o que falta testar

- O QR PRO só aparece como destino de **Compartilhar** com o PWA instalado, em navegadores que oferecem Web Share Target (Chrome e Edge). No Safari e no Firefox o app funciona normalmente, só sem esse atalho.
- O `POST` que o sistema envia e o consumo pelo app foram testados. Escolher o QR PRO na folha de compartilhamento do celular **não foi testado**: precisa de um aparelho real com o app instalado e atualizado.
- Imagem acima de 15 MB no compartilhamento é ignorada (o app abre, sem a imagem). Ao compartilhar várias imagens, só a primeira é usada.
- O React Studio (`./studio`) não recebeu os três recursos.

---

## Encontrado durante a verificação (fora do escopo desta versão)

**O Web Worker de lote nunca chega a rodar.** Em `initWebWorker`, o código do worker é montado dentro de uma template literal; as barras invertidas da expressão regular (`\/`, `\(`, `\+`) são consumidas pela template literal e a regex chega quebrada ao worker, que falha com `Uncaught SyntaxError: Unexpected token ';'`. O app cai sempre no fallback na thread principal (`runLocalFallbackGeneration`), por isso o lote funciona, apenas sem o ganho de desempenho do worker. O erro é o mesmo na v4.1.1 publicada.

Não foi alterado aqui: ligar um caminho que nunca rodou em produção pede correção e teste próprios.
