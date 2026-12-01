import test from 'node:test';
import assert from 'node:assert/strict';
import jsQR from 'jsqr';
import {
  makeQR,
  renderCustomSvg,
  calculateContrastRatio,
  generateQrSvgString,
  validateQrMatrixIntegrity,
  getRecommendedPrintSizeCm,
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
  buildSocialUrl,
  buildGoogleReviewUrl,
  buildUtmUrl,
  buildMailto,
  buildSms,
  isSafeUrlScheme,
  detectPayloadType,
  parseScannedPayloadToFields,
  parseBatchItemsFromText,
  renderBusinessCardSvg,
  renderBusinessCardBackSvg,
  validateHistoryImportJson,
  sanitizeCsvCell,
  formatHistoryCsv,
  analyzePayloadSecurity,
} from './qrProtocols.ts';
import {
  getGeminiApiKey,
  setGeminiApiKey,
  clearGeminiApiKey,
  getGeminiKeyStorageMode,
  hasGeminiApiKey,
  redactSensitivePayload,
  QR_AI,
} from './aiHelper.ts';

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
      text: 'qrpro-v20-stress:' + 'a1b2c3d4e5f6g7h8i9j0'.repeat(17) + ':end',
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
  assert.equal(makeQR('qrpro-v20-stress:' + 'a1b2c3d4e5f6g7h8i9j0'.repeat(17) + ':end', 'H').version, 20);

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

test('Anti-Phishing Shield (analyzePayloadSecurity): URLs, Punycode xn--, @ spoofing, HTTP+IP, shorteners, and .apk', () => {
  // 1. Safe HTTPS URL
  const safeRes = analyzePayloadSecurity('https://qrpro.studio/catalogo');
  assert.equal(safeRes.riskLevel, 'safe');
  assert.equal(safeRes.hostname, 'qrpro.studio');
  assert.ok(safeRes.signals.every((s) => s.level === 'info'));

  // 2. Dangerous URI schemes
  for (const unsafeUri of [
    'javascript:alert(document.cookie)',
    'data:text/html,<script>evil()</script>',
    'vbscript:msgbox(1)',
    'file:///etc/passwd',
    'intent://scan/#Intent;scheme=zxing;end',
  ]) {
    const schemeRes = analyzePayloadSecurity(unsafeUri);
    assert.equal(schemeRes.riskLevel, 'danger', `Expected danger for ${unsafeUri}`);
    assert.ok(schemeRes.signals.some((s) => s.code === 'DANGEROUS_SCHEME'));
  }

  // 3. IDN Homograph / Punycode (xn--) and Cyrillic lookalike domain
  const punyRes = analyzePayloadSecurity('https://xn--bnco-ooa.com.br/acesso');
  assert.equal(punyRes.riskLevel, 'danger');
  assert.equal(punyRes.hostname, 'xn--bnco-ooa.com.br');
  assert.ok(punyRes.signals.some((s) => s.code === 'IDN_PUNYCODE_HOMOGRAPH'));

  const cyrillicRes = analyzePayloadSecurity('https://аpple.com/login'); // 'а' cirílico U+0430
  assert.equal(cyrillicRes.riskLevel, 'danger');
  assert.ok(cyrillicRes.hostname?.startsWith('xn--'));
  assert.ok(cyrillicRes.signals.some((s) => s.code === 'IDN_PUNYCODE_HOMOGRAPH'));

  // 4. Disguised credential authority with '@'
  const spoofAtRes = analyzePayloadSecurity('https://banco.com.br@evil-phish.org/seguranca');
  assert.equal(spoofAtRes.riskLevel, 'danger');
  assert.equal(spoofAtRes.hostname, 'evil-phish.org');
  assert.ok(spoofAtRes.signals.some((s) => s.code === 'URL_CREDENTIAL_SPOOFING'));

  // 5. Insecure HTTP + Literal IPv4
  const httpIpRes = analyzePayloadSecurity('http://192.168.15.20/router');
  assert.equal(httpIpRes.riskLevel, 'caution');
  assert.equal(httpIpRes.hostname, '192.168.15.20');
  assert.ok(httpIpRes.signals.some((s) => s.code === 'INSECURE_HTTP'));
  assert.ok(httpIpRes.signals.some((s) => s.code === 'URL_IP_LITERAL'));

  // 6. Known URL shorteners
  const shortRes = analyzePayloadSecurity('https://bit.ly/oferta-relampago');
  assert.equal(shortRes.riskLevel, 'caution');
  assert.equal(shortRes.hostname, 'bit.ly');
  assert.ok(shortRes.signals.some((s) => s.code === 'URL_SHORTENER'));

  const brShortRes = analyzePayloadSecurity('https://www.encurtador.com.br/abc123');
  assert.equal(brShortRes.riskLevel, 'caution');
  assert.ok(brShortRes.signals.some((s) => s.code === 'URL_SHORTENER'));

  // 7. Excessive subdomains (>= 5 levels)
  const deepSubRes = analyzePayloadSecurity('https://login.seguro.app.cliente.evil.com/auth');
  assert.equal(deepSubRes.riskLevel, 'caution');
  assert.ok(deepSubRes.signals.some((s) => s.code === 'EXCESSIVE_SUBDOMAINS'));

  // 8. Direct executable download (.apk / .exe / .ps1)
  const apkRes = analyzePayloadSecurity('https://cdn.atualizacao-segura.net/modulos/seguranca.apk');
  assert.equal(apkRes.riskLevel, 'danger');
  assert.ok(apkRes.signals.some((s) => s.code === 'EXECUTABLE_DOWNLOAD'));
});

test('Anti-Phishing Shield (analyzePayloadSecurity): PIX CRC16 Inspector (valid, dynamic, tampered) and Wi-Fi security', () => {
  // 1. Valid static PIX
  const validPix = buildPix({
    key: 'financeiro@qrpro.studio',
    name: 'Ramon Cavalcanti',
    city: 'Recife',
    amount: '249,90',
    txid: 'PEDIDO2026',
  });
  const pixSafeReport = analyzePayloadSecurity(validPix);
  assert.equal(pixSafeReport.riskLevel, 'safe');
  if (!pixSafeReport.pixInspection) throw new Error('Expected pixInspection on valid PIX');
  assert.equal(pixSafeReport.pixInspection.gui, 'BR.GOV.BCB.PIX');
  assert.equal(pixSafeReport.pixInspection.key, 'financeiro@qrpro.studio');
  assert.equal(pixSafeReport.pixInspection.merchantName, 'RAMON CAVALCANTI');
  assert.equal(pixSafeReport.pixInspection.merchantCity, 'RECIFE');
  assert.equal(pixSafeReport.pixInspection.amount, '249.90');
  assert.equal(pixSafeReport.pixInspection.txid, 'PEDIDO2026');
  assert.equal(pixSafeReport.pixInspection.crcValid, true);
  assert.equal(pixSafeReport.pixInspection.crcProvided, pixSafeReport.pixInspection.crcExpected);
  assert.equal(pixSafeReport.pixInspection.isDynamic, false);
  assert.ok(pixSafeReport.signals.some((s) => s.code === 'PIX_CRC_VALID' && s.level === 'info'));

  // 2. Valid dynamic PIX (subtag 25 URL inside Tag 26)
  const dynMai = '0014br.gov.bcb.pix2534pix.exemplo.com.br/qr/v2/987654321';
  const dynBody =
    `00020101021226${String(dynMai.length).padStart(2, '0')}${dynMai}` +
    '5204000053039865802BR5912LOJA OFICIAL6006RECIFE62070503***6304';
  const dynPix = dynBody + crc16(dynBody);
  const dynReport = analyzePayloadSecurity(dynPix);
  assert.equal(dynReport.riskLevel, 'safe');
  if (!dynReport.pixInspection) throw new Error('Expected pixInspection on dynamic PIX');
  assert.equal(dynReport.pixInspection.isDynamic, true);
  assert.equal(dynReport.pixInspection.crcValid, true);
  assert.equal(dynReport.pixInspection.key, 'pix.exemplo.com.br/qr/v2/987654321');

  // 3. Tampered PIX (amount modified without updating CRC16)
  const tamperedPix = validPix.replace('5406249.90', '5406999.90');
  const tamperedReport = analyzePayloadSecurity(tamperedPix);
  assert.equal(tamperedReport.riskLevel, 'danger');
  if (!tamperedReport.pixInspection) throw new Error('Expected pixInspection on tampered PIX');
  assert.equal(tamperedReport.pixInspection.crcValid, false);
  assert.notEqual(
    tamperedReport.pixInspection.crcProvided,
    tamperedReport.pixInspection.crcExpected
  );
  assert.ok(
    tamperedReport.signals.some(
      (s) =>
        s.level === 'danger' &&
        s.title.includes('Código PIX adulterado ou corrompido — checksum CRC16 inválido')
    )
  );

  // 4. Forged PIX GUI even with recalculated CRC16
  const forgedBody =
    '00020126400014FAKE.GOLPE.PIX0118golpe@malicioso.br5204000053039865802BR5905TESTE6006BRASIL62070503***6304';
  const forgedPix = forgedBody + crc16(forgedBody);
  const forgedReport = analyzePayloadSecurity(forgedPix);
  assert.equal(forgedReport.riskLevel, 'danger');
  assert.ok(forgedReport.signals.some((s) => s.code === 'PIX_GUI_INVALID' && s.level === 'danger'));

  // 5. Wi-Fi open (nopass), WEP, and WPA
  const wifiOpen = analyzePayloadSecurity(
    buildWifi({ ssid: 'Aeroporto_Free', encryption: 'nopass' })
  );
  assert.equal(wifiOpen.riskLevel, 'caution');
  assert.ok(wifiOpen.signals.some((s) => s.code === 'WIFI_OPEN_NETWORK'));

  const wifiWep = analyzePayloadSecurity(
    buildWifi({ ssid: 'Router_Antigo', password: '12345', encryption: 'WEP' })
  );
  assert.equal(wifiWep.riskLevel, 'caution');
  assert.ok(wifiWep.signals.some((s) => s.code === 'WIFI_WEAK_WEP'));

  const wifiWpa = analyzePayloadSecurity(
    buildWifi({ ssid: 'Studio_5G', password: 'Strong#Pass2026', encryption: 'WPA' })
  );
  assert.equal(wifiWpa.riskLevel, 'safe');
});

test('AI Helper privacy: redactSensitivePayload masks Wi-Fi passwords and URL tokens; storage defaults to session', () => {
  // 1. Wi-Fi password masking (including escaped semicolons)
  const wifiSecret = 'WIFI:T:WPA;S:Studio_Pro;P:Minha\\;SenhaSuperSecreta99;H:false;;';
  const redWifi = redactSensitivePayload(wifiSecret);
  assert.equal(redWifi.hadSecrets, true);
  assert.equal(redWifi.redacted, 'WIFI:T:WPA;S:Studio_Pro;P:[SENHA OCULTADA];H:false;;');
  assert.ok(!redWifi.redacted.includes('SenhaSuperSecreta99'));

  // 2. URL query/fragment secrets & Basic Auth masking
  const secretUrl =
    'https://admin: RootPass!@painel.empresa.com/callback?user=ramon&token=eyJhbGciOiJIUzI1NiJ9&api_key=sk_live_987654&password=abc123#secret=whsec_555'.replace(
      'admin: ',
      'admin:'
    );
  const redUrl = redactSensitivePayload(secretUrl);
  assert.equal(redUrl.hadSecrets, true);
  assert.ok(redUrl.redacted.includes('admin:[SENHA OCULTADA]@painel.empresa.com'));
  assert.ok(redUrl.redacted.includes('user=ramon'));
  assert.ok(redUrl.redacted.includes('token=[OCULTADO]'));
  assert.ok(redUrl.redacted.includes('api_key=[OCULTADO]'));
  assert.ok(redUrl.redacted.includes('password=[OCULTADO]'));
  assert.ok(redUrl.redacted.includes('#secret=[OCULTADO]'));
  assert.ok(!redUrl.redacted.includes('eyJhbGciOiJIUzI1NiJ9'));
  assert.ok(!redUrl.redacted.includes('sk_live_987654'));

  // 3. Safe public URL without secrets remains untouched
  const publicUrl = 'https://qrpro.studio/cardapio?mesa=08&idioma=pt-BR';
  const redPublic = redactSensitivePayload(publicUrl);
  assert.equal(redPublic.hadSecrets, false);
  assert.equal(redPublic.redacted, publicUrl);

  // 4. Session vs Local storage isolation
  const makeMemoryStorage = (): Storage => {
    const map = new Map<string, string>();
    return {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
      key: (idx: number) => Array.from(map.keys())[idx] ?? null,
      removeItem: (k: string) => {
        map.delete(k);
      },
      setItem: (k: string, v: string) => {
        map.set(k, String(v));
      },
    };
  };

  const origSession = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  const origLocal = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const mockSession = makeMemoryStorage();
  const mockLocal = makeMemoryStorage();

  Object.defineProperty(globalThis, 'sessionStorage', {
    value: mockSession,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'localStorage', {
    value: mockLocal,
    configurable: true,
    writable: true,
  });

  try {
    clearGeminiApiKey();
    assert.equal(hasGeminiApiKey(), false);
    assert.equal(getGeminiKeyStorageMode(), 'session');

    // Default save (no mode argument) -> goes to sessionStorage only
    setGeminiApiKey('  AIzaSySessionDefaultKey  ');
    assert.equal(getGeminiApiKey(), 'AIzaSySessionDefaultKey');
    assert.equal(getGeminiKeyStorageMode(), 'session');
    assert.equal(mockSession.getItem('qrpro-gemini-key-session'), 'AIzaSySessionDefaultKey');
    assert.equal(mockLocal.getItem('qrpro-gemini-key'), null);

    // Explicit 'local' mode -> moves to localStorage and clears sessionStorage
    setGeminiApiKey('AIzaSyPersistentLocalKey', 'local');
    assert.equal(getGeminiApiKey(), 'AIzaSyPersistentLocalKey');
    assert.equal(getGeminiKeyStorageMode(), 'local');
    assert.equal(mockLocal.getItem('qrpro-gemini-key'), 'AIzaSyPersistentLocalKey');
    assert.equal(mockSession.getItem('qrpro-gemini-key-session'), null);

    // Priority: sessionStorage wins over localStorage if both exist
    mockSession.setItem('qrpro-gemini-key-session', 'AIzaSyPrioritySession');
    assert.equal(getGeminiApiKey(), 'AIzaSyPrioritySession');
    assert.equal(QR_AI.getStorageMode(), 'session');

    // clearGeminiApiKey wipes both storages
    clearGeminiApiKey();
    assert.equal(hasGeminiApiKey(), false);
    assert.equal(getGeminiApiKey(), '');
    assert.equal(mockSession.getItem('qrpro-gemini-key-session'), null);
    assert.equal(mockLocal.getItem('qrpro-gemini-key'), null);
  } finally {
    if (origSession) Object.defineProperty(globalThis, 'sessionStorage', origSession);
    else delete (globalThis as Record<string, unknown>).sessionStorage;
    if (origLocal) Object.defineProperty(globalThis, 'localStorage', origLocal);
    else delete (globalThis as Record<string, unknown>).localStorage;
  }
});

test('SVG Sanitizer Hardening: blocks inline style url()/@import/expression(), formaction, foreignObject, and external hrefs', () => {
  const maliciousSvg = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
    '<rect width="50" height="50" style="fill:#0C0C0C;opacity:0.95"/>',
    '<rect width="10" height="10" style="background: url(https://evil.tld/leak)"/>',
    '<rect width="10" height="10" style="width: expression(alert(1))"/>',
    '<rect width="10" height="10" style="@import \'https://evil.tld/pwn.css\'"/>',
    '<button formaction="https://evil.tld/steal">Click</button>',
    '<g formaction="https://evil.tld/steal" onclick="evil()">',
    '<foreignObject width="100" height="100"><iframe src="https://evil.tld"></iframe></foreignObject>',
    '<embed src="https://evil.tld/flash.swf"/>',
    '<object data="https://evil.tld/obj"></object>',
    '<image href="https://evil.tld/remote.png" xlink:href="https://evil.tld/remote2.png" x="0" y="0" width="20" height="20"/>',
    '<image href="data:image/png;base64,iVBORw0KGgo=" x="10" y="10" width="20" height="20"/>',
    '<use href="#safe-local-id"/>',
    '<use href="data:image/png;base64,iVBORw0KGgo="/>',
    '</g></svg>',
  ].join('');

  const sanitized = sanitizeSvg(maliciousSvg);
  assert.ok(sanitized.includes('style="fill:#0C0C0C;opacity:0.95"'));
  assert.ok(!sanitized.includes('url('));
  assert.ok(!sanitized.includes('expression('));
  assert.ok(!sanitized.includes('@import'));
  assert.ok(!sanitized.includes('formaction'));
  assert.ok(!sanitized.includes('onclick'));
  assert.ok(!sanitized.includes('<foreignObject'));
  assert.ok(!sanitized.includes('<iframe'));
  assert.ok(!sanitized.includes('<embed'));
  assert.ok(!sanitized.includes('<object'));
  assert.ok(!sanitized.includes('<button'));
  assert.ok(!sanitized.includes('evil.tld'));
  assert.ok(sanitized.includes('href="data:image/png;base64,iVBORw0KGgo="'));
  assert.ok(sanitized.includes('href="#safe-local-id"'));
  assert.ok(!sanitized.includes('<use href="data:'));
});

test('ISO 18004 automatic encoding modes (numeric, alphanumeric, byte) with jsQR optical round-trip & version compression', () => {
  const levels: ErrorCorrectionLevel[] = ['L', 'M', 'Q', 'H'];

  // 1. Numeric mode (remainders 1, 2, 0 and long V10+ numeric string)
  const numericSamples = [
    '5511999998888', // 13 digits (rem 1)
    '55119999988880', // 14 digits (rem 2)
    '551199999888800', // 15 digits (rem 0)
    '0123456789'.repeat(30), // 300 digits -> exercises V10+ (12-bit count indicator)
  ];
  for (const numText of numericSamples) {
    for (const ecl of levels) {
      const qr = makeQR(numText, ecl);
      assert.equal(qr.encodingMode, 'numeric');
      assert.equal(validateQrMatrixIntegrity(qr).valid, true);
      const { data, width, height } = rasterizeQrMatrixToRgba(qr, 3, 4);
      const decoded = jsQR(data, width, height);
      assert.ok(decoded, `jsQR failed numeric (${numText.length} digits, ${ecl})`);
      assert.equal(decoded.data, numText);
    }
  }
  // 34 digits fits in V1-M in numeric mode (114 data + 14 header = 128 bits = 16 bytes),
  // whereas byte mode would require V3-M!
  const compactNum = makeQR('1234567890123456789012345678901234', 'M');
  assert.equal(compactNum.encodingMode, 'numeric');
  assert.equal(compactNum.version, 1);

  // 2. Alphanumeric mode (even, odd, all special chars, and real PIX EMVCo payload)
  const pixPayload = buildPix({
    key: '(11) 98765-4321',
    name: 'Ramon Cavalcanti',
    city: 'São Paulo',
    amount: '150,50',
    txid: 'PEDIDO2026',
  });
  const alnumSamples = [
    'HTTPS://QRPRO.APP/PIX-2026', // even length
    'QRPRO*2026$%+-./: 9', // odd length + all special alphanumeric symbols
    pixPayload, // real PIX EMVCo (100% uppercase/digits/allowed symbols -> alphanumeric!)
    'QRPRO-ALNUM-V10:' + 'A1B2C3D4E5F6G7H8I9J0'.repeat(17) + ':END', // V10+ (11-bit count)
  ];
  for (const alnumText of alnumSamples) {
    for (const ecl of levels) {
      const qr = makeQR(alnumText, ecl);
      assert.equal(qr.encodingMode, 'alphanumeric', `Expected alphanumeric for ${alnumText.slice(0, 30)}`);
      assert.equal(validateQrMatrixIntegrity(qr).valid, true);
      const { data, width, height } = rasterizeQrMatrixToRgba(qr, 3, 4);
      const decoded = jsQR(data, width, height);
      assert.ok(decoded, `jsQR failed alphanumeric (${alnumText.slice(0, 24)}, ${ecl})`);
      assert.equal(decoded.data, alnumText);
    }
  }
  // Prove PIX EMVCo compresses to a smaller version in alphanumeric vs byte mode
  const pixQrH = makeQR(pixPayload, 'H');
  assert.equal(pixQrH.encodingMode, 'alphanumeric');
  // At ECC H, pixPayload (~140 chars) in byte mode needs V11 (151B), while alphanumeric fits in V8/V9!
  assert.ok(pixQrH.version <= 9, `Expected PIX ECC H version <= 9 via alphanumeric, got V${pixQrH.version}`);

  // 3. Byte mode (UTF-8 accents + emojis)
  const byteText = 'Olá Recife! Café ☕ & QR PRO 🚀';
  const qrByte = makeQR(byteText, 'M');
  assert.equal(qrByte.encodingMode, 'byte');
  const rgbaByte = rasterizeQrMatrixToRgba(qrByte, 4, 4);
  const decodedByte = jsQR(rgbaByte.data, rgbaByte.width, rgbaByte.height);
  assert.ok(decodedByte);
  assert.equal(decodedByte.data, byteText);
});

test('Advanced SVG rendering: gradients, custom eyeColor, diamond & classy modules + sanitizeSvg compatibility', () => {
  const qr = makeQR('HTTPS://QRPRO.APP/STUDIO', 'M');

  const angles = [0, 45, 90, 135];
  for (const angle of angles) {
    const svgGrad = renderCustomSvg(qr, {
      color: '#0C0C0C',
      background: '#FFFFFF',
      gradientEnabled: true,
      gradientColor2: '#25D366',
      gradientAngle: angle,
      eyeColor: '#FF0066',
      moduleStyle: 'diamond',
      eyeStyle: 'rounded',
    });
    assert.ok(svgGrad.includes('<defs><linearGradient id="qr-grad-'));
    assert.ok(svgGrad.includes('stop-color="#25D366"'));
    assert.ok(svgGrad.includes('fill="url(#qr-grad-'));
    assert.ok(svgGrad.includes('fill="#FF0066"'));

    // sanitizeSvg must preserve linearGradient & url(#...) fill
    const cleanGrad = sanitizeSvg(svgGrad);
    assert.ok(cleanGrad.includes('<defs>'));
    assert.ok(cleanGrad.includes('<linearGradient'));
    assert.ok(cleanGrad.includes('fill="url(#qr-grad-'));
    assert.ok(cleanGrad.includes('fill="#FF0066"'));
  }

  // Classy module style + rounded style with gradient
  const svgClassy = renderCustomSvg(qr, {
    color: '#111111',
    moduleStyle: 'classy',
    eyeStyle: 'circle',
    gradientEnabled: true,
    gradientColor2: '#32BCAD',
    gradientAngle: 45,
  });
  assert.ok(svgClassy.includes('A 4.5 4.5 0 0 1'));
  assert.ok(svgClassy.includes('fill="url(#qr-grad-'));

  // Unsafe color injection attempts must be ignored cleanly
  const svgInject = renderCustomSvg(qr, {
    color: '#000000',
    eyeColor: '#000" onload="alert(1)',
    gradientEnabled: true,
    gradientColor2: 'url(https://evil.tld)',
  });
  assert.ok(!svgInject.includes('onload'));
  assert.ok(!svgInject.includes('evil.tld'));
  assert.ok(!svgInject.includes('<linearGradient'));
});

test('Optical print size calculator (getRecommendedPrintSizeCm) scales with version and distance', () => {
  const nearV1 = getRecommendedPrintSizeCm(1, 0.2);
  const farV1 = getRecommendedPrintSizeCm(1, 2.0);
  const nearV15 = getRecommendedPrintSizeCm(15, 0.2);

  assert.ok(nearV1.minCm >= 2.0);
  assert.ok(nearV1.idealCm > nearV1.minCm);
  assert.ok(nearV1.moduleMm > 0);
  assert.ok(nearV1.densityLabel.includes('Baixa'));

  assert.ok(farV1.minCm >= 20.0);
  assert.ok(farV1.idealCm > nearV1.idealCm);

  assert.ok(nearV15.minCm > nearV1.minCm);
  assert.ok(nearV15.densityLabel.includes('Muito Alta'));
});

test('New protocols (social, review, utm): builders, security guards, detection priority, and reverse parsing', () => {
  // Social URLs
  assert.equal(buildSocialUrl('instagram', '@qrpro.studio'), 'https://instagram.com/qrpro.studio');
  assert.equal(buildSocialUrl('linkedin', 'ramon-cavalcanti'), 'https://linkedin.com/in/ramon-cavalcanti');
  assert.equal(buildSocialUrl('linkedin', 'company/qrpro'), 'https://linkedin.com/company/qrpro');
  assert.equal(buildSocialUrl('tiktok', '@qrpro'), 'https://tiktok.com/@qrpro');
  assert.equal(buildSocialUrl('youtube', 'qrpro'), 'https://youtube.com/@qrpro');
  assert.equal(buildSocialUrl('x', '@qrpro_app'), 'https://x.com/qrpro_app');
  assert.equal(buildSocialUrl('custom', 'meusite.com.br/bio'), 'https://meusite.com.br/bio');
  assert.equal(buildSocialUrl('custom', 'javascript:alert(1)'), '');
  assert.equal(buildSocialUrl('instagram', 'javascript:alert(1)'), '');

  // Google Review URLs
  const revFromId = buildGoogleReviewUrl('ChIJN1t_tDeuEmsRUsoyG83frY4');
  assert.equal(revFromId, 'https://search.google.com/local/writereview?placeid=ChIJN1t_tDeuEmsRUsoyG83frY4');
  assert.equal(buildGoogleReviewUrl('https://g.page/r/CaBcDeFgHiJk/review'), 'https://g.page/r/CaBcDeFgHiJk/review');
  assert.equal(buildGoogleReviewUrl('javascript:alert(1)'), '');

  // UTM Builder
  const utmUrl = buildUtmUrl({
    url: 'qrpro.studio/promo?ref=card',
    source: 'cartao_visita',
    medium: 'print',
    campaign: 'lancamento_2026',
    content: 'verso',
    term: 'qr',
  });
  assert.ok(utmUrl.startsWith('https://qrpro.studio/promo?'));
  assert.ok(utmUrl.includes('ref=card'));
  assert.ok(utmUrl.includes('utm_source=cartao_visita'));
  assert.ok(utmUrl.includes('utm_medium=print'));
  assert.ok(utmUrl.includes('utm_campaign=lancamento_2026'));
  assert.equal(buildUtmUrl({ url: 'javascript:alert(1)', source: 'x' }), '');

  // Detection priority & reverse parsing
  assert.equal(detectPayloadType(revFromId), 'review');
  const parsedRev = parseScannedPayloadToFields(revFromId);
  assert.equal(parsedRev.type, 'review');
  assert.equal(parsedRev.fields.review_input, 'ChIJN1t_tDeuEmsRUsoyG83frY4');

  assert.equal(detectPayloadType(utmUrl), 'utm');
  const parsedUtm = parseScannedPayloadToFields(utmUrl);
  assert.equal(parsedUtm.type, 'utm');
  assert.equal(parsedUtm.fields.utm_source, 'cartao_visita');
  assert.equal(parsedUtm.fields.utm_medium, 'print');
  assert.equal(parsedUtm.fields.utm_campaign, 'lancamento_2026');
  assert.ok(!parsedUtm.fields.utm_url.includes('utm_source'));

  const igUrl = 'https://instagram.com/qrpro.studio';
  assert.equal(detectPayloadType(igUrl), 'social');
  const parsedSocial = parseScannedPayloadToFields(igUrl);
  assert.equal(parsedSocial.type, 'social');
  assert.equal(parsedSocial.fields.social_platform, 'instagram');
  assert.equal(parsedSocial.fields.social_handle, 'qrpro.studio');
});

test('Business Card Back SVG (90x50mm @ 300 DPI) & History JSON backup validator', () => {
  const qrSvg = renderCustomSvg(makeQR('HTTPS://QRPRO.STUDIO', 'M'));
  const backSvg = renderBusinessCardBackSvg(
    {
      fullName: 'Ramon Cavalcanti',
      jobTitle: 'Founder',
      company: 'QR PRO Studio',
      phone: '5511999998888',
      email: 'ramon@qrpro.studio',
      website: 'https://qrpro.studio',
      cardTheme: 'executive-dark',
      qrTarget: 'pix',
      tagline: 'Design Industrial & QR Codes de Alta Precisão',
      pixKey: 'ramon@qrpro.studio',
    },
    qrSvg,
    true
  );
  assert.ok(backSvg.startsWith('<svg'));
  assert.ok(backSvg.includes('QR PRO STUDIO'));
  assert.ok(backSvg.includes('Design Industrial &amp; QR Codes de Alta Precisão'));
  assert.ok(backSvg.includes('PAGAR COM PIX'));
  assert.ok(backSvg.includes('VERSO · FORMATO FINAL: 90x50mm'));
  assert.ok(backSvg.endsWith('</svg>'));

  // History JSON backup validation
  const validBackup = JSON.stringify({
    items: [
      {
        id: 'h_1',
        type: 'social',
        source: 'gen',
        label: 'Instagram\u0000Oficial',
        payload: 'https://instagram.com/qrpro',
        timestamp: 1730980000000,
        pinned: true,
      },
      {
        id: 'h_1', // duplicate id should be deduplicated
        type: 'invalid_type',
        source: 'scan',
        label: '',
        payload: 'https://search.google.com/local/writereview?placeid=ChIJ123',
        timestamp: -5,
      },
      { id: 'bad_no_payload' },
    ],
  });
  const res = validateHistoryImportJson(validBackup);
  assert.equal(res.valid, true);
  assert.equal(res.items.length, 2);
  assert.equal(res.items[0].pinned, true);
  assert.ok(!res.items[0].label.includes('\u0000'));
  assert.notEqual(res.items[1].id, res.items[0].id);
  assert.equal(res.items[1].type, 'review'); // inferred automatically
  assert.equal(res.items[1].source, 'scan');
  assert.ok(res.items[1].timestamp > 0);

  // Limit to 200 items
  const hugeList = Array.from({ length: 250 }, (_, i) => ({
    id: `item_${i}`,
    type: 'text',
    source: 'gen',
    label: `Item ${i}`,
    payload: `QRPRO-${i}`,
    timestamp: 1730980000000 + i,
  }));
  const capped = validateHistoryImportJson(JSON.stringify(hugeList));
  assert.equal(capped.valid, true);
  assert.equal(capped.items.length, 200);

  // Invalid inputs
  assert.equal(validateHistoryImportJson('{broken json').valid, false);
  assert.equal(validateHistoryImportJson('{"foo":"bar"}').valid, false);
  assert.equal(validateHistoryImportJson('[{"noPayload":true}]').valid, false);
});

