// O app pergunta aqui se o resultado já chegou.
const kv = require('./_kv');
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const id = String((req.query && req.query.id) || '');
    if (!/^[0-9a-f-]{36}$/.test(id)) return res.status(400).json({ erro: 'id_invalido' });
    const x = await kv.get('pq:' + id);
    if (!x) return res.status(404).json({ erro: 'nao_achei' });
    return res.status(200).json({ status: x.status, produtos: x.produtos, resultado: x.resultado || null });
  } catch (e) { return res.status(500).json({ erro: String(e && e.message || e) }); }
};
