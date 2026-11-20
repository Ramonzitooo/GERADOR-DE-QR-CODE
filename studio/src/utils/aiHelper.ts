/**
 * AI Helper Module — QR PRO Studio (TypeScript)
 * Powered by Google Gemini API (gemini-2.5-flash)
 * 100% Opcional, Client-Side, com Chave Segura em LocalStorage
 */

const STORAGE_KEY = 'qrpro-gemini-key';
const API_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

export function getGeminiApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setGeminiApiKey(key: string): void {
  try {
    const trimmed = (key || '').trim();
    if (!trimmed) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, trimmed);
    }
  } catch {
    // ignore storage errors
  }
}

export function hasGeminiApiKey(): boolean {
  return Boolean(getGeminiApiKey());
}

/**
 * Explica o conteúdo de um QR Code lido em linguagem simples e humana (máximo 3 frases).
 */
export async function explainPayloadWithAi(payload: string): Promise<string> {
  const key = getGeminiApiKey();
  if (!key) {
    throw new Error('Chave de API do Gemini não configurada.');
  }

  const prompt = `Você é o assistente inteligente do aplicativo QR PRO. Analise o seguinte conteúdo decodificado de um QR Code e explique para o usuário comum o que ele faz, sua finalidade prática e se aparenta ser seguro. Seja conciso (máximo 3 frases) e responda em português do Brasil:\n\nCONTEÚDO:\n"""${payload}"""`;

  const response = await fetch(`${API_ENDPOINT}?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify({
      contents: [
        {
          parts: [{ text: prompt }],
        },
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 250,
      },
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Erro na API Gemini (${response.status})`);
  }

  const data = await response.json();
  return (
    data?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() ||
    'Não foi possível analisar o conteúdo.'
  );
}

/**
 * Gera exatamente 4 sugestões curtas de mensagens para WhatsApp com base em um contexto.
 */
export async function suggestWhatsappMessagesWithAi(contexto: string): Promise<string[]> {
  const key = getGeminiApiKey();
  if (!key) {
    throw new Error('Chave de API do Gemini não configurada.');
  }

  const prompt = `Gere exatamente 4 mensagens curtas, profissionais e naturais em português do Brasil para WhatsApp com o objetivo: "${contexto}".
Retorne APENAS um array JSON de strings, sem blocos de código markdown ou texto extra. Exemplo: ["mensagem 1", "mensagem 2"]`;

  const response = await fetch(`${API_ENDPOINT}?key=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.7,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error('Falha ao obter sugestões de IA.');
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
  const parsed = JSON.parse(rawText);
  return Array.isArray(parsed) ? parsed.map((item) => String(item)) : [];
}
