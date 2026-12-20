// O Zapier chama aqui para entregar o resultado da pesquisa.
const kv = require('./_kv');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ erro: 'use POST' });
  try {
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
    if (!b || !process.env.SEGREDO || b.segredo !== process.env.SEGREDO) return res.status(401).json({ erro: 'segredo_invalido' });
    const atual = b.id ? await kv.get('pq:' + b.id) : null;
    if (!atual) return res.status(404).json({ erro: 'pedido_desconhecido' });
    let r = b.resultado;
    if (typeof r === 'string') { const i = r.indexOf('['), j = r.lastIndexOf(']'); try { r = JSON.parse(i >= 0 ? r.slice(i, j + 1) : r); } catch (e) { r = null; } }
    if (!Array.isArray(r)) return res.status(400).json({ erro: 'resultado_ilegivel' });
    const limpo = r.slice(0, 12).map(x => ({
      produto: String((x && x.produto) || '').slice(0, 120),
      lojas: (Array.isArray(x && x.lojas) ? x.lojas : []).slice(0, 6).map(l => ({
        loja: String((l && l.loja) || '').slice(0, 60), preco: Math.round(Number(l && l.preco) * 100) / 100,
        data: String((l && l.data) || '').slice(0, 10), url: /^https?:\/\//i.test(String(l && l.url)) ? String(l.url).slice(0, 400) : ''
      })).filter(l => l.loja && l.preco > 0 && l.preco < 10000)
    }));
    await kv.set('pq:' + b.id, { status: 'pronto', produtos: atual.produtos, resultado: limpo, pronto: Date.now() }, 86400);
    return res.status(200).json({ ok: true });
  } catch (e) { return res.status(500).json({ erro: String(e && e.message || e) }); }
};
