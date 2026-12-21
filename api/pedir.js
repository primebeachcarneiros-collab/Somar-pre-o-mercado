// O app chama aqui; esta função repassa o pedido ao Zapier (o endereço do Zapier fica escondido no servidor).
const kv = require('./_kv');
const crypto = require('crypto');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' });
  try {
    const hook = process.env.ZAPIER_HOOK_URL, segredo = process.env.SEGREDO;
    if (!hook || !segredo) return res.status(500).json({ erro: 'servidor_sem_configuracao' });
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
    const lista = b && Array.isArray(b.produtos) ? b.produtos : null;
    if (!lista || !lista.length) return res.status(400).json({ erro: 'sem_produtos' });
    const produtos = lista.slice(0, 12).map(p => ({ produto: String((p && p.produto) || '').trim().slice(0, 120), paguei: Math.round(Number(p && p.paguei) * 100) / 100 || 0 })).filter(p => p.produto);
    if (!produtos.length) return res.status(400).json({ erro: 'sem_produtos' });
    const ip = String(req.headers['x-forwarded-for'] || 'x').split(',')[0].trim();
    const hora = await kv.incr('lim:ip:' + ip, 3600), dia = await kv.incr('lim:dia:' + new Date().toISOString().slice(0, 10), 86400);
    if (hora > 20 || dia > 100) return res.status(429).json({ erro: 'limite_de_pesquisas' });
    const cep = String((b && b.cep) || '').replace(/[^0-9-]/g, '').slice(0, 9), regiao = String((b && b.regiao) || '').slice(0, 80);
    const cidade = String((b && b.cidade) || '').slice(0, 80);
    const id = crypto.randomUUID();
    await kv.set('pq:' + id, { status: 'pendente', produtos, criado: Date.now() }, 86400);
    const retorno = 'https://' + req.headers.host + '/api/resultado';
    const z = await fetch(hook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, produtos, cidade, cep, regiao, retorno, segredo }) });
    if (!z.ok) return res.status(502).json({ erro: 'zapier_recusou', codigo: z.status });
    return res.status(200).json({ id });
  } catch (e) { return res.status(500).json({ erro: String(e && e.message || e) }); }
};
