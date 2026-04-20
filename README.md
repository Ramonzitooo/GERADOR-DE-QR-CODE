# QR PRO — Gerador Universal de QR Codes

> Gerador brutalista de QR Codes para WhatsApp, URL, PIX, Wi-Fi, vCard, E-mail, SMS, Telefone, Local e Texto. 100% client-side, sem API externa.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat&logo=javascript&logoColor=black)

## ✨ Funcionalidades

| Tipo | Descrição |
|------|------------|
| **WhatsApp** | Mensagem direta com contexto opcional, importação CSV |
| **URL** | Links normais e deep links (spotify://, etc.) |
| **PIX** | Chaves CPF, CNPJ, e-mail, telefone ou aleatória com validação |
| **Wi-Fi** | WPA/WPA2/WEP ou rede aberta, senha oculta |
| **vCard** | Contato completo com foto opcional |
| **E-mail** | Com assunto e corpo |
| **SMS** | Mensagem direta |
| **Telefone** | Discagem direta |
| **Local** | Coordenadas GPS |
| **Texto** | Texto livre |

### Recursos

- ✅ Preview em tempo real
- ✅ Cores personalizadas (frente/fundo)
- ✅ Logo central opcional
- ✅ Exporta SVG (vetor) ou PNG
- ✅ Download individual ou ZIP em lote
- ✅ Tema claro/escuro
- ✅ Dados salvos localmente (localStorage)
- ✅ Acessibilidade (ARIA, focus trap)
- ✅ Validação de CPF/CNPJ para PIX

## 🚀 Como Usar

1. Clone o repositório:
```bash
git clone https://github.com/SEU_USUARIO/gerador-qr-pro.git
```

2. Abra o arquivo `QR PRO.html` no navegador

3. Selecione o tipo de QR Code, preencha os dados e clique em **Gerar**

## 📁 Estrutura

```
gerador-qr-pro/
├── QR PRO.html      # Aplicação completa (HTML + CSS + JS)
├── .gitignore       # Arquivos ignorados pelo Git
└── README.md        # Este arquivo
```

## 🔒 Segurança

- **CSP** (Content Security Policy) configurada contra XSS
- **DOMPurify** para sanitizar SVG injetado
- **Escape HTML** em todos os textos exibidos
- **Validação local** de CPFs e CNPJs

## 📄 Licença

MIT © Ramon Cavalcanti