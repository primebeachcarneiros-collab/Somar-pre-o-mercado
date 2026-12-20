// Pequeno cliente do Upstash Redis (REST). Variáveis criadas pela Vercel ao ligar o Upstash.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
async function cmd(args) {
  if (!URL_ || !TOKEN) throw new Error('armazenamento_nao_ligado');
  const r = await fetch(URL_, { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: JSON.stringify(args) });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}
module.exports = {
  set: (k, v, ex) => cmd(['SET', k, JSON.stringify(v), 'EX', String(ex || 86400)]),
  get: async (k) => { const v = await cmd(['GET', k]); return v ? JSON.parse(v) : null; },
  incr: async (k, ex) => { const n = await cmd(['INCR', k]); if (n === 1) await cmd(['EXPIRE', k, String(ex)]); return n; },
};
