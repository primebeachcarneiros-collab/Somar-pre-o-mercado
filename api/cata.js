// Lista semanal de promoções (Cata Promoção). O Zap semanal envia (POST); o app lê (GET).
const kv = require('./_kv');
const CHAVE = 'cata:atual';
const s = (v, n) => String(v == null ? '' : v).slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    if (req.method === 'GET') {
      const x = await kv.get(CHAVE);
      if (!x) return res.status(404).json({ erro: 'sem_lista' });
      return res.status(200).json(x);
    }
    if (req.method !== 'POST') return res.status(405).json({ erro: 'use GET ou POST' });
    const segredo = process.env.SEGREDO;
    if (!segredo) return res.status(500).json({ erro: 'servidor_sem_configuracao' });
    let b = req.body; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
    if (!b || b.segredo !== segredo) return res.status(401).json({ erro: 'segredo_invalido' });
    let lista = b.itens;
    if (typeof lista === 'string') { const m = /\[[\s\S]*\]/.exec(lista); try { lista = m ? JSON.parse(m[0]) : null; } catch (e) { lista = null; } }
    if (!Array.isArray(lista) || !lista.length) return res.status(400).json({ erro: 'lista_ilegivel' });
    const itens = lista.slice(0, 400).map(x => ({
      produto: s(x && x.produto, 120), loja: s(x && x.loja, 60),
      preco: Number(x && x.preco) || 0, preco_antigo: Number(x && x.preco_antigo) || 0,
      validade_ate: s(x && x.validade_ate, 10), url: /^https?:\/\//i.test(String(x && x.url || '')) ? s(x.url, 300) : ''
    })).filter(x => x.produto && x.loja && x.preco > 0 && x.preco < 10000);
    if (!itens.length) return res.status(400).json({ erro: 'nenhum_item_valido' });
    await kv.set(CHAVE, { itens, atualizadoEm: new Date().toISOString() }, 30 * 86400);
    return res.status(200).json({ ok: true, itens: itens.length });
  } catch (e) { return res.status(500).json({ erro: String((e && e.message) || e) }); }
};
