import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {
  makeQR,
  renderCustomSvg,
  calculateContrastRatio,
  generateQrSvgString,
  validateQrMatrixIntegrity,
  sanitizeSvg,
  utf8Encode,
  escapeXml,
  isValidHexColor,
  type ErrorCorrectionLevel,
  type QRMatrix,
} from './qrEngine.ts';
import {
  buildPix,
  crc16,
  detectPixKey,
  parsePixAmount,
  parseEmvTlv,
  validateCPF,
  validateCNPJ,
  buildVCard,
  buildICalendar,
  buildWifi,
  buildWhatsappUrl,
  buildMailto,
  buildSms,
  isSafeUrlScheme,
  detectPayloadType,
  parseScannedPayloadToFields,
  parseBatchItemsFromText,
  renderBusinessCardSvg,
  sanitizeCsvCell,
  formatHistoryCsv,
} from './qrProtocols.ts';

function rasterizeQrMatrixToRgba(
  qr: QRMatrix,
  scale = 4,
  quietZone = 4
): { data: Uint8ClampedArray; width: number; height: number } {
  const totalModules = qr.size + quietZone * 2;
  const width = totalModules * scale;
  const height = totalModules * scale;
  const data = new Uint8ClampedArray(width * height * 4);
  data.fill(255); // Fundo branco opaco

  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (!qr.modules[r][c]) continue;
      const startY = (r + quietZone) * scale;
      const startX = (c + quietZone) * scale;
      for (let dy = 0; dy < scale; dy++) {
        for (let dx = 0; dx < scale; dx++) {
          const idx = ((startY + dy) * width + (startX + dx)) * 4;
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 255;
        }
      }
    }
  }
  return { data, width, height };
}

test('ISO 18004 QR matrix generation: Dark Module and Finder Patterns are strictly placed', () => {
  const qr = makeQR('https://wa.me/5511999998888', 'M');
  assert.equal(qr.size, qr.version * 4 + 17);
  // Dark module must always be at row (size - 8), col 8
  assert.equal(qr.modules[qr.size - 8][8], true);
  // Top-left finder center (row 3, col 3) must be dark
  assert.equal(qr.modules[3][3], true);
  // Top-right finder center (row 3, col size - 4) must be dark
  assert.equal(qr.modules[3][qr.size - 4], true);
  // Bottom-left finder center (row size - 4, col 3) must be dark
  assert.equal(qr.modules[qr.size - 4][3], true);
});

test('Reed-Solomon and SVG rendering supports custom styles and frames without error', () => {
  const svg = generateQrSvgString('QR PRO Studio Test', {
    color: '#0C0C0C',
    background: '#FFFFFF',
    moduleStyle: 'rounded',
    eyeStyle: 'circle',
    frameStyle: 'brutalist-card',
    frameText: 'ESCANEIE AQUI',
  });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('ESCANEIE AQUI'));
  assert.ok(svg.endsWith('</svg>'));
});

test('PIX EMVCo BR Code generates valid CRC16 and normalizes keys', () => {
  const payload = buildPix({
    key: '(11) 98765-4321',
    name: 'Ramon Cavalcanti',
    city: 'São Paulo',
    amount: '150,50',
    txid: 'PEDIDO123',
  });
  assert.ok(payload.startsWith('000201'));
  assert.ok(payload.includes('BR.GOV.BCB.PIX'));
  assert.ok(payload.includes('+5511987654321'));
  assert.ok(payload.includes('5406150.50'));
  assert.ok(payload.includes('RAMON CAVALCANTI'));
  assert.ok(payload.includes('SAO PAULO'));
  // Verify CRC16 at the end matches calculation over prefix
  const withoutCrc = payload.slice(0, -4);
  const expectedCrc = crc16(withoutCrc);
  assert.equal(payload.slice(-4), expectedCrc);
});

test('CPF and CNPJ validation and PIX key detection work accurately', () => {
  assert.equal(validateCPF('111.111.111-11'), false);
  assert.equal(validateCPF('52998224725'), true);
  assert.equal(validateCNPJ('11.222.333/0001-81'), true);
  assert.equal(detectPixKey('52998224725').type, 'CPF');
  assert.equal(detectPixKey('11987654321').type, 'Telefone');
  assert.equal(detectPixKey('contato@empresa.com.br').type, 'E-mail');
});

test('WhatsApp automatic DDI 55 normalization and reverse payload parser', () => {
  const url = buildWhatsappUrl('11999887766', 'Olá, vim pelo cartão de visita!');
  assert.equal(
    url,
    'https://wa.me/5511999887766?text=Ol%C3%A1%2C%20vim%20pelo%20cart%C3%A3o%20de%20visita!'
  );

  const parsed = parseScannedPayloadToFields(url);
  assert.equal(parsed.type, 'whatsapp');
  assert.equal(parsed.fields.wa_numbers, '5511999887766');
  assert.equal(parsed.fields.wa_message, 'Olá, vim pelo cartão de visita!');
});

test('vCard 4.0 and Wi-Fi payload generation and reverse parsing', () => {
  const vcard = buildVCard({
    firstName: 'Ramon',
    lastName: 'Cavalcanti',
    phone: '+5511999998888',
    email: 'ramon@studio.com',
    org: 'QR PRO Studio',
    title: 'Product Lead',
    url: 'https://qrpro.studio',
  });
  const parsedVCard = parseScannedPayloadToFields(vcard);
  assert.equal(parsedVCard.type, 'vcard');
  assert.equal(parsedVCard.fields.vc_firstName, 'Ramon');
  assert.equal(parsedVCard.fields.vc_lastName, 'Cavalcanti');
  assert.equal(parsedVCard.fields.vc_org, 'QR PRO Studio');

  const wifi = buildWifi({ ssid: 'Studio_5G', password: 'secret;password', encryption: 'WPA' });
  const parsedWifi = parseScannedPayloadToFields(wifi);
  assert.equal(parsedWifi.type, 'wifi');
  assert.equal(parsedWifi.fields.wifi_ssid, 'Studio_5G');
  assert.equal(parsedWifi.fields.wifi_pw, 'secret;password');

  // Test PIX reverse parsing
  const pix = buildPix({
    key: 'contato@qrpro.studio',
    name: 'RAMON CAVALCANTI',
    city: 'SAO PAULO',
    amount: '150,00',
    txid: 'PEDIDO01',
  });
  const parsedPix = parseScannedPayloadToFields(pix);
  assert.equal(parsedPix.type, 'pix');
  assert.equal(parsedPix.fields.pix_key, 'contato@qrpro.studio');
  assert.equal(parsedPix.fields.pix_name, 'RAMON CAVALCANTI');
  assert.equal(parsedPix.fields.pix_city, 'SAO PAULO');
  assert.equal(parsedPix.fields.pix_amount, '150,00');
  assert.equal(parsedPix.fields.pix_txid, 'PEDIDO01');
});

test('Batch CSV parser extracts deduplicated phones, URLs, and emails', () => {
  const rawCsv = '11999991111;11999992222\n11999991111\n+5521988887777';
  const phones = parseBatchItemsFromText(rawCsv, 'whatsapp');
  assert.deepEqual(phones, ['11999991111', '11999992222', '5521988887777']);
});

test('WCAG Contrast ratio and Business Card SVG generator', () => {
  const ratio = calculateContrastRatio('#000000', '#FFFFFF', false);
  assert.equal(Number(ratio.toFixed(0)), 21);

  const qrSvg = renderCustomSvg(makeQR('https://qrpro.studio', 'M'));
  const cardSvg = renderBusinessCardSvg(
    {
      fullName: 'Ramon Cavalcanti',
      jobTitle: 'Diretor Criativo',
      company: 'QR PRO Studio',
      phone: '5511999998888',
      email: 'ramon@qrpro.studio',
      website: 'qrpro.studio',
      cardTheme: 'brutalist-light',
      qrTarget: 'vcard',
    },
    qrSvg,
    true
  );
  assert.ok(cardSvg.includes('Ramon Cavalcanti'));
  assert.ok(cardSvg.includes('FORMATO FINAL: 90x50mm'));
});

test('ISO 18004 structural validator and OWASP SVG/CSV sanitizers', () => {
  const validQr = makeQR('https://qrpro.studio', 'H');
  const check = validateQrMatrixIntegrity(validQr);
  assert.equal(check.valid, true);
  assert.equal(check.ecl, 'H');

  // Corrupt dark module and verify detection
  validQr.modules[validQr.size - 8][8] = false;
  const corruptedCheck = validateQrMatrixIntegrity(validQr);
  assert.equal(corruptedCheck.valid, false);
  assert.equal(corruptedCheck.reason, 'Dark Module ausente');

  // OWASP SVG sanitizer strips scripts and event handlers
  const dirtySvg =
    '<svg onload="alert(1)"><script>evil()</script><foreignObject>bad</foreignObject><rect width="10" height="10"/></svg>';
  const cleanSvg = sanitizeSvg(dirtySvg);
  assert.ok(!cleanSvg.includes('<script'));
  assert.ok(!cleanSvg.includes('<foreignObject'));
  assert.ok(!cleanSvg.includes('onload='));
  assert.ok(cleanSvg.includes('<rect'));

  // OWASP CSV formula injection sanitizer
  assert.equal(sanitizeCsvCell('=cmd|"/c calc"!A0'), '"\'=cmd|""/c calc""!A0"');
  assert.equal(sanitizeCsvCell('+5511999998888'), '"\'+5511999998888"');
  assert.equal(sanitizeCsvCell('   =SUM(A1:A2)'), '"\'   =SUM(A1:A2)"');
  assert.equal(sanitizeCsvCell('\n-1+2'), '"\'\n-1+2"');
  const csv = formatHistoryCsv([
    {
      id: 'h_1',
      type: 'whatsapp',
      source: 'gen',
      label: '=SUM(1,2)',
      payload: 'https://wa.me/5511999998888',
      timestamp: 1730980000000,
    },
    {
      id: 'h_corrupt',
      type: 'text',
      source: 'scan',
      label: 'Invalid Date',
      payload: 'ok',
      timestamp: Number.NaN,
    },
  ]);
  assert.ok(csv.includes('"\'=SUM(1,2)"'));
  assert.ok(csv.includes('"https://wa.me/5511999998888"'));
  assert.ok(csv.includes('"h_corrupt";""'));
});

test('Optical round-trip decoding with jsQR across V1, V7, V20 x L/M/Q/H and UTF-8', () => {
  const levels: ErrorCorrectionLevel[] = ['L', 'M', 'Q', 'H'];
  const samples = [
    { label: 'V1 short', text: 'QRPRO-V1' },
    {
      label: 'V7 medium (62 bytes -> V7-H / 104 bytes -> V7-M)',
      text: 'https://qrpro.studio/checkout?order=2026-987654&city=Recife-PE',
    },
    {
      label: 'V7-M 107 bytes',
      text: 'https://qrpro.studio/checkout?order=2026-987654&customer=RamonCavalcanti&city=Recife&token=ABCDEF0123456789',
    },
    {
      label: 'V20 large (~370 bytes)',
      text: 'QRPRO-V20-STRESS:' + 'A1B2C3D4E5F6G7H8I9J0'.repeat(17) + ':END',
    },
  ];

  for (const sample of samples) {
    for (const ecl of levels) {
      const qr = makeQR(sample.text, ecl);
      const integrity = validateQrMatrixIntegrity(qr);
      assert.equal(integrity.valid, true, `Integrity failed for ${sample.label} (${ecl})`);

      const { data, width, height } = rasterizeQrMatrixToRgba(qr, 3, 4);
      const decoded = jsQR(data, width, height);
      assert.ok(decoded, `jsQR failed to decode ${sample.label} at ECC ${ecl} (V${qr.version})`);
      assert.equal(decoded.data, sample.text);
    }
  }

  // Verifica especificamente que V1, V7 e V20 foram atingidos
  assert.equal(makeQR('QRPRO-V1', 'M').version, 1);
  assert.equal(makeQR('https://qrpro.studio/checkout?order=2026-987654&city=Recife-PE', 'H').version, 7);
  assert.equal(
    makeQR(
      'https://qrpro.studio/checkout?order=2026-987654&customer=RamonCavalcanti&city=Recife&token=ABCDEF0123456789',
      'M'
    ).version,
    7
  );
  assert.equal(makeQR('QRPRO-V20-STRESS:' + 'A1B2C3D4E5F6G7H8I9J0'.repeat(17) + ':END', 'H').version, 20);

  // Round-trip UTF-8 multibyte e emojis
  const utf8Text = 'Olá São Paulo! Pagamento PIX R$ 150,50 — Café & Pão 🚀✨';
  const qrUtf8 = makeQR(utf8Text, 'H');
  const rgbaUtf8 = rasterizeQrMatrixToRgba(qrUtf8, 4, 4);
  const decodedUtf8 = jsQR(rgbaUtf8.data, rgbaUtf8.width, rgbaUtf8.height);
  assert.ok(decodedUtf8);
  assert.equal(decodedUtf8.data, utf8Text);
});

test('Regression: parseEmvTlv resists malformed negative/non-digit lengths without infinite loop', () => {
  const malformed1 = '00020126-4';
  const res1 = parseEmvTlv(malformed1);
  assert.equal(res1['00'], '01');
  assert.equal(res1['26'], undefined);

  const malformed2 = '00020126ab0000';
  const res2 = parseEmvTlv(malformed2);
  assert.equal(res2['00'], '01');

  const parsedPix = parseScannedPayloadToFields('00020126-4');
  assert.equal(parsedPix.type, 'pix');
  assert.equal(parsedPix.fields.pix_key, '');
});

test('Regression: detectPixKey and buildPix preserve UUIDv4/EVP keys and sanitize +55 phones', () => {
  // UUIDv4 com 11 dígitos numéricos não pode virar Telefone
  const uuid11Digits = 'a1b2c3d4-eafb-4a7b-8c9d-e0faabecad56';
  const detUuid = detectPixKey(uuid11Digits);
  assert.equal(detUuid.type, 'Aleatória');
  assert.equal(detUuid.valid, true);

  const builtUuidPix = buildPix({
    key: uuid11Digits,
    name: 'Studio',
    city: 'Recife',
  });
  assert.ok(builtUuidPix.includes(uuid11Digits));
  assert.ok(!builtUuidPix.includes('+5512344789056'));

  // Telefone iniciado com '+' e contendo espaços/parênteses/hífen deve sair em E.164 puro
  const formattedPhone = '+55 (11) 98765-4321';
  assert.equal(detectPixKey(formattedPhone).type, 'Telefone');
  const builtPhonePix = buildPix({
    key: formattedPhone,
    name: 'Studio',
    city: 'Recife',
    amount: 'R$ 1.234,56',
  });
  assert.ok(builtPhonePix.includes('0114+5511987654321'));
  assert.ok(builtPhonePix.includes('54071234.56'));

  // Texto arbitrário com letras e 10 dígitos não pode ser Telefone
  assert.equal(detectPixKey('pedido 1234567890').type, 'Desconhecida');

  // parsePixAmount formatos diversos
  assert.equal(parsePixAmount('R$ 150,50'), 150.5);
  assert.equal(parsePixAmount('1.234,56'), 1234.56);
  assert.equal(parsePixAmount('1234.56'), 1234.56);
});

test('Regression: parseScannedPayloadToFields handles literal %, SMSTO, Wi-Fi trailing backslash/NOPASS, and vCard params', () => {
  // Literal % sem lançar URIError
  const badPctUrl = 'https://wa.me/5511999998888?text=Promo%2050%OFF';
  const parsedWa = parseScannedPayloadToFields(badPctUrl);
  assert.equal(parsedWa.type, 'whatsapp');
  assert.equal(parsedWa.fields.wa_numbers, '5511999998888');
  assert.equal(parsedWa.fields.wa_message, 'Promo%2050%OFF');

  // SMSTO:NUM:MSG
  const parsedSmsto = parseScannedPayloadToFields('SMSTO:+5511988887777: Codigo 123');
  assert.equal(parsedSmsto.type, 'sms');
  assert.equal(parsedSmsto.fields.sms_numbers, '5511988887777');
  assert.equal(parsedSmsto.fields.sms_msg, ' Codigo 123');

  // Wi-Fi com barra invertida no final, SSID com "p:" e NOPASS maiúsculo
  const wifiRaw = 'WIFI:T:NOPASS;S:CAFE_p:1\\;2;P:abc\\\\;H:true;;';
  const parsedWifi = parseScannedPayloadToFields(wifiRaw);
  assert.equal(parsedWifi.type, 'wifi');
  assert.equal(parsedWifi.fields.wifi_enc, 'nopass');
  assert.equal(parsedWifi.fields.wifi_ssid, 'CAFE_p:1;2');
  assert.equal(parsedWifi.fields.wifi_pw, 'abc\\');
  assert.equal(parsedWifi.fields.wifi_hidden, 'true');

  // vCard com ORG;CHARSET=UTF-8: e caracteres escapados
  const vcardRaw =
    'BEGIN:VCARD\r\nVERSION:4.0\r\nN:Silva\\, Jr.;João;;;\r\nFN:João Silva\\, Jr.\r\nORG;CHARSET=UTF-8:ACME\\; Ltda\r\nEND:VCARD';
  const parsedVc = parseScannedPayloadToFields(vcardRaw);
  assert.equal(parsedVc.fields.vc_firstName, 'João');
  assert.equal(parsedVc.fields.vc_lastName, 'Silva, Jr.');
  assert.equal(parsedVc.fields.vc_org, 'ACME; Ltda');

  // PIX case-insensitive
  assert.equal(detectPayloadType('00020226360014BR.GOV.BCB.PIX0114+5511999998888'), 'pix');
});

test('Regression: buildICalendar includes UID/DTSTAMP and exclusive allDay DTEND; buildVCard emits CRLF and FN fallback', () => {
  const ical = buildICalendar({
    title: 'Lançamento QR PRO',
    start: '2026-11-21T22:00',
    allDay: true,
    location: 'Recife, PE',
  });
  assert.ok(ical.includes('UID:'));
  assert.ok(ical.includes('DTSTAMP:'));
  assert.ok(ical.includes('DTSTART;VALUE=DATE:20261121'));
  assert.ok(ical.includes('DTEND;VALUE=DATE:20261122'));

  const vcMinimal = buildVCard({
    firstName: '',
    lastName: '',
    email: 'contato@qrpro.studio',
  });
  assert.ok(vcMinimal.includes('\r\n'));
  assert.ok(vcMinimal.includes('FN:contato@qrpro.studio'));
  assert.ok(!vcMinimal.includes('tel:+'));

  assert.equal(buildMailto('a@b.com', 'Oi'), 'mailto:a@b.com?subject=Oi');
  assert.equal(buildSms('11999998888', 'Oi'), 'sms:+11999998888?body=Oi');
});

test('Regression: isSafeUrlScheme allowlist and sanitizeSvg / Engine hardening', () => {
  assert.equal(isSafeUrlScheme('https://qrpro.studio'), true);
  assert.equal(isSafeUrlScheme('qrpro.studio/app'), true);
  assert.equal(isSafeUrlScheme('mailto:a@b.com'), true);
  assert.equal(isSafeUrlScheme('java\tscript:alert(1)'), false);
  assert.equal(isSafeUrlScheme('vbscript:msgbox(1)'), false);
  assert.equal(isSafeUrlScheme('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isSafeUrlScheme('intent://scan/#Intent;end'), false);

  const vectorSvg =
    '<svg><animate attributeName="href" to="javascript:alert(1)"/><style>body{display:none}</style><a href="https://evil.tld"><use href="https://evil.tld/x.svg#id"/><rect width="10" height="10"/></a></svg>';
  const cleaned = sanitizeSvg(vectorSvg);
  assert.ok(!cleaned.includes('<animate'));
  assert.ok(!cleaned.includes('<style'));
  assert.ok(!cleaned.includes('<a'));
  assert.ok(!cleaned.includes('evil.tld'));

  // utf8Encode surrogate desemparelhado -> U+FFFD (0xEF, 0xBF, 0xBD) seguido de 'A' (0x41)
  const brokenSurrogate = '\uD800A';
  assert.deepEqual(utf8Encode(brokenSurrogate), [0xef, 0xbf, 0xbd, 0x41]);

  // escapeXml & isValidHexColor
  assert.equal(escapeXml('<"&>'), '&lt;&quot;&amp;&gt;');
  assert.equal(isValidHexColor('#25D366'), true);
  assert.equal(isValidHexColor('red" onload="alert(1)'), false);

  // generateQrSvgString não força ECC H se logoDataUrl for inválido
  const svgInvalidLogo = generateQrSvgString('12345678901234567', {
    ecl: 'L',
    logoDataUrl: 'javascript:alert(1)',
  });
  assert.ok(!svgInvalidLogo.includes('<image'));

  // Industrial-yellow business card CTA has readable light text (#F4F4EF) on dark accent (#0C0C0C)
  const qrSvg = renderCustomSvg(makeQR('https://qrpro.studio', 'M'));
  const yellowCard = renderBusinessCardSvg(
    {
      fullName: 'Nome Extremamente Longo Para Testar Truncamento Sem Invadir QR Code',
      jobTitle: 'Arquiteto de Sistemas Distribuídos',
      company: 'QR PRO Industrial',
      phone: '11999998888',
      email: 'contato@qrpro.studio',
      website: 'https://qrpro.studio',
      cardTheme: 'industrial-yellow',
      qrTarget: 'whatsapp',
    },
    qrSvg,
    true
  );
  assert.ok(yellowCard.includes('fill="#F4F4EF"'));
  assert.ok(yellowCard.includes('clip-path="url(#card-left-clip)"'));
});
