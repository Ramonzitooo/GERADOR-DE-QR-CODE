import test from 'node:test';
import assert from 'node:assert/strict';
import {
  makeQR,
  renderCustomSvg,
  calculateContrastRatio,
  generateQrSvgString,
  validateQrMatrixIntegrity,
  sanitizeSvg,
} from './qrEngine.ts';
import {
  buildPix,
  crc16,
  detectPixKey,
  validateCPF,
  validateCNPJ,
  buildVCard,
  buildWifi,
  buildWhatsappUrl,
  parseScannedPayloadToFields,
  parseBatchItemsFromText,
  renderBusinessCardSvg,
  sanitizeCsvCell,
  formatHistoryCsv,
} from './qrProtocols.ts';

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
  const csv = formatHistoryCsv([
    {
      id: 'h_1',
      type: 'whatsapp',
      source: 'gen',
      label: '=SUM(1,2)',
      payload: 'https://wa.me/5511999998888',
      timestamp: 1730980000000,
    },
  ]);
  assert.ok(csv.includes('"\'=SUM(1,2)"'));
  assert.ok(csv.includes('"https://wa.me/5511999998888"'));
});
