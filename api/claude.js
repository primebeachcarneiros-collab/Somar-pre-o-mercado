// Ponte entre o app (versão da internet) e a API do Claude. A chave fica só no servidor (ANTHROPIC_API_KEY).
// Limites para ninguém gastar o seu crédito: mesma origem, por IP/hora, total/dia, tamanho e tempo.
const kv = require('./_kv');

const MODELO_BUSCA = 'claude-sonnet-5-6'; // busca na internet e leitura de fotos
const MODELO_TEXTO = 'claude-haiku-5-5';  // só texto
const LIM_IP_HORA = 40, LIM_DIA = 300;

function extrairJSON(t) {
  t = String(t || '').replace(/```json|```/gi, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (c !== '{' && c !== '[') continue;
    const fim = c === '{' ? '}' : ']';
    let prof = 0, str = false, esc = false;
    for (let j = i; j < t.length; j++) {
      const d = t[j];
      if (str) { if (esc) esc = false; else if (d === '\\') esc = true; else if (d === '"') str = false; continue; }
      if (d === '"') str = true;
      else if (d === c) prof++;
      else if (d === fim) { prof--; if (prof === 0) { try { return { ok: true, v: JSON.parse(t.slice(i, j + 1)) }; } catch (e) { break; } } }
    }
  }
  return { ok: false };
}

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' });
  try {
    const chave = process.env.ANTHROPIC_API_KEY;
    if (!chave) return res.status(500).json({ erro: 'sem_chave' });

    // só aceita pedidos vindos do próprio site
    const origem = String(req.headers.origin || req.headers.referer || '');
    let host = ''; try { host = new URL(origem).host; } catch (e) {}
    if (!host || host !== String(req.headers.host || '')) return res.status(403).json({ erro: 'origem_invalida' });

    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
    const prompt = b && typeof b.prompt === 'string' ? b.prompt : '';
    if (!prompt || prompt.length > 14000) return res.status(400).json({ erro: 'pedido_invalido' });
    const imgs = Array.isArray(b.images) ? b.images.slice(0, 6) : [];
    const blocos = [];
    let total = 0;
    for (const u of imgs) {
      const m = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+\/=]+)$/.exec(String(u || ''));
      if (!m) return res.status(400).json({ erro: 'imagem_invalida' });
      total += m[2].length;
      if (total > 4000000) return res.status(413).json({ erro: 'imagens_grandes_demais' });
      blocos.push({ type: 'image', source: { type: 'base64', media_type: m[1], data: m[2] } });
    }
    const busca = !!b.webSearch;

    const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
    const hora = await kv.incr('ia:ip:' + ip, 3600), dia = await kv.incr('ia:dia:' + new Date().toISOString().slice(0, 10), 86400);
    if (hora > LIM_IP_HORA || dia > LIM_DIA) return res.status(429).json({ erro: 'limite_de_pesquisas' });

    const corpo = {
      model: (busca || blocos.length) ? MODELO_BUSCA : MODELO_TEXTO,
      max_tokens: 3000,
      system: 'Responda SOMENTE com JSON válido, sem texto antes nem depois e sem cercas de código. Nunca invente dados: se não souber, use o valor vazio ou null que o pedido indicar.',
      messages: [{ role: 'user', content: blocos.concat([{ type: 'text', text: prompt }]) }]
    };
    if (busca) corpo.tools = [{ type: 'web_search_20250305', name: 'web_search', max_uses: 5 }];

    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 55000);
    let texto = '';
    try {
      for (let volta = 0; volta < 3; volta++) {
        const r = await fetch('https://api.anthropic.com/v1/messages', {
          method: 'POST', signal: ctl.signal,
          headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
          body: JSON.stringify(corpo)
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) return res.status(502).json({ erro: 'api_recusou', codigo: r.status, tipo: j && j.error && j.error.type });
        const partes = Array.isArray(j.content) ? j.content : [];
        if (j.stop_reason === 'pause_turn') { corpo.messages = corpo.messages.concat([{ role: 'assistant', content: partes }]); continue; }
        texto = partes.filter(p => p.type === 'text').map(p => p.text).join('\n');
        break;
      }
    } finally { clearTimeout(to); }

    const x = extrairJSON(texto);
    if (!x.ok) return res.status(502).json({ erro: 'resposta_ilegivel' });
    return res.status(200).json({ json: x.v });
  } catch (e) {
    return res.status(500).json({ erro: String(e && e.name === 'AbortError' ? 'demorou_demais' : (e && e.message) || e) });
  }
};
module.exports._extrairJSON = extrairJSON;
