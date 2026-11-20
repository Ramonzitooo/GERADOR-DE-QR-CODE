/**
 * AI Helper Module — QR PRO (v3.8+)
 * Powered by Google Gemini API (gemini-2.5-flash)
 * 100% Opcional, Client-Side, com Chave Segura em LocalStorage
 */

const QR_AI = (function() {
    const STORAGE_KEY = 'qrpro-gemini-key';
    const API_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

    function getApiKey() {
        return localStorage.getItem(STORAGE_KEY) || '';
    }

    function setApiKey(key) {
        if (!key) {
            localStorage.removeItem(STORAGE_KEY);
        } else {
            localStorage.setItem(STORAGE_KEY, key.trim());
        }
    }

    function hasApiKey() {
        return !!getApiKey();
    }

    /**
     * Explica o conteúdo de um QR Code lido em linguagem simples e humana.
     * @param {string} payload Conteúdo bruto lido pelo scanner
     * @returns {Promise<string>} Explicação amigável em pt-BR
     */
    async function explainPayload(payload) {
        const key = getApiKey();
        if (!key) {
            throw new Error('Chave de API do Gemini não configurada.');
        }

        const prompt = `Você é o assistente inteligente do aplicativo QR PRO. Analise o seguinte conteúdo decodificado de um QR Code e explique para o usuário comum o que ele faz, sua finalidade prática e se aparenta ser seguro. Seja conciso (máximo 3 frases) e responda em português do Brasil:\n\nCONTEÚDO:\n"""${payload}"""`;

        const response = await fetch(`${API_ENDPOINT}?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key
            },
            body: JSON.stringify({
                contents: [{
                    parts: [{ text: prompt }]
                }],
                generationConfig: {
                    temperature: 0.2,
                    maxOutputTokens: 250
                }
            })
        });

        if (!response.ok) {
            const errData = await response.json().catch(() => ({}));
            throw new Error(errData.error?.message || `Erro na API Gemini (${response.status})`);
        }

        const data = await response.json();
        return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || 'Não foi possível analisar o conteúdo.';
    }

    /**
     * Gera sugestões contextuais para mensagens do WhatsApp ou campanhas.
     * @param {string} contexto Ex.: "Cobrança amigável", "Cardápio de restaurante", "Agendamento"
     * @returns {Promise<string[]>} Lista de sugestões de mensagens
     */
    async function suggestWhatsappMessages(contexto) {
        const key = getApiKey();
        if (!key) throw new Error('Chave de API do Gemini não configurada.');

        const prompt = `Gere exatamente 4 mensagens curtas, profissionais e naturais em português do Brasil para WhatsApp com o objetivo: "${contexto}".
Retorne APENAS um array JSON de strings, sem blocos de código markdown ou texto extra. Exemplo: ["mensagem 1", "mensagem 2"]`;

        const response = await fetch(`${API_ENDPOINT}?key=${encodeURIComponent(key)}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-goog-api-key': key
            },
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    temperature: 0.7,
                    responseMimeType: 'application/json'
                }
            })
        });

        if (!response.ok) throw new Error('Falha ao obter sugestões de IA.');
        const data = await response.json();
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '[]';
        return JSON.parse(rawText);
    }

    return {
        getApiKey,
        setApiKey,
        hasApiKey,
        explainPayload,
        suggestWhatsappMessages
    };
})();

if (typeof window !== 'undefined') {
    window.QR_AI = QR_AI;
}
