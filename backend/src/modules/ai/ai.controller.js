const https = require('https');
const prisma = require('../../config/database');

const chat = async (req, res, next) => {
  try {
    const { message, context } = req.body;

    if (!message) return res.status(400).json({ error: 'Mensagem obrigatória.' });

    // Buscar configs do banco
    const configs = await prisma.systemConfig.findMany({
      where: { key: { in: ['ai.apiKey', 'ai.model'] } }
    });
    const cfgMap = {};
    configs.forEach(c => cfgMap[c.key] = c.value);

    const key = process.env.ANTHROPIC_API_KEY || cfgMap['ai.apiKey'];
    const model = cfgMap['ai.model'] || 'claude-3-haiku-20240307';

    if (!key) return res.status(400).json({ error: 'Chave API Anthropic não configurada. Vá às Configurações do Administrador.' });

    const systemPrompt = `És o assistente de análise de combustível da frota Fuel Analytics PRO em Angola.
Tens acesso aos dados reais da frota para o período actual.
Responde SEMPRE em Português de Angola, de forma profissional, executiva e directa.

DADOS DA FROTA (JSON):
${context ? JSON.stringify(context, null, 2) : 'Sem dados disponíveis no momento.'}

REGRAS DE RESPOSTA:
1. Usa AOA (Kwanza) como moeda.
2. L/100km é a única métrica de consumo.
3. Se houver desvios críticos ou roubos, sê firme na recomendação de auditoria.
4. Identifica motoristas pelo nome e viaturas pela matrícula.
5. Se não tiveres dados suficientes para uma resposta precisa, admite-o.
6. Estrutura a resposta com parágrafos curtos ou listas.
7. Nunca menciones que és uma IA, age como um Consultor de Gestão de Frota.`;

    const body = JSON.stringify({
      model: model,
      max_tokens: 1500,
      system: systemPrompt,
      messages: [{ role: 'user', content: message }],
    });

    const options = {
      hostname: 'api.anthropic.com',
      path: '/v1/messages',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
        'Content-Length': Buffer.byteLength(body),
      },
    };

    const apiReq = https.request(options, apiRes => {
      let data = '';
      apiRes.on('data', chunk => { data += chunk; });
      apiRes.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          if (parsed.error) {
            console.error('Anthropic API Error:', parsed.error);
            return res.status(400).json({ error: parsed.error.message || 'Erro na API Anthropic' });
          }
          const text = parsed.content?.[0]?.text || 'O assistente não conseguiu gerar uma resposta.';
          res.json({ success: true, data: { text } });
        } catch (err) {
          res.status(500).json({ error: 'Erro ao processar resposta do motor de IA.' });
        }
      });
    });

    apiReq.on('error', err => {
      console.error('Request Error:', err);
      res.status(500).json({ error: 'Erro de ligação ao serviço de IA.' });
    });
    
    apiReq.write(body);
    apiReq.end();
  } catch (err) { next(err); }
};

module.exports = { chat };
