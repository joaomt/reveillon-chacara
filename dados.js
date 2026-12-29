// Acesso ao banco do grupo (Supabase). Cada documento é uma linha (col, id, dados) da tabela "lista".
// A chave abaixo é pública por natureza: quem protege os dados é a senha do grupo + RLS.
window.abreBanco = function () {
  const COLS = ['marcados', 'removidos', 'extras', 'qtd', 'leva', 'grupos'];
  const EMAIL = 'grupo@chacara.example';
  const sb = supabase.createClient('https://aoshxfruvxcwxohdyldw.supabase.co', 'sb_publishable_qO2c5_dWxA98NDsczcB3sQ_wAXq5Xzy', {
    auth: { storageKey: 'chacara-sessao', detectSessionInUrl: false },
  });
  const cache = Object.fromEntries(COLS.map(c => [c, new Map()]));
  const ouvintes = Object.fromEntries(COLS.map(c => [c, []]));
  let canal = null, carregado = false, versao = 0, buscando = null, aoEstado = () => {};

  const emite = col => { if (carregado) for (const f of ouvintes[col]) f(cache[col]); };
  const poe = (col, id, dados) => {
    versao++;
    if (dados) cache[col].set(id, dados); else cache[col].delete(id);
  };

  async function buscaTudo() {
    for (let tentativa = 0; ; tentativa++) {
      const v = versao;
      const { data, error } = await sb.from('lista').select('col,id,dados');
      if (error) throw error;
      // Algo mudou durante a busca: o resultado pode estar velho, busca de novo.
      if (v !== versao && tentativa < 5) continue;
      for (const c of COLS) cache[c] = new Map();
      for (const r of data) cache[r.col]?.set(r.id, r.dados);
      carregado = true;
      COLS.forEach(emite);
      return;
    }
  }
  const sincroniza = () => buscando ||= buscaTudo()
    .then(() => aoEstado(true), () => aoEstado(false))
    .finally(() => { buscando = null; });

  function conecta() {
    if (canal) return;
    canal = sb.channel('lista')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'lista' }, p => {
        const r = p.eventType === 'DELETE' ? p.old : p.new;
        if (!cache[r.col]) return;
        poe(r.col, r.id, p.eventType === 'DELETE' ? null : r.dados);
        emite(r.col);
      })
      .subscribe(s => {
        if (s === 'SUBSCRIBED') sincroniza();
        else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT') { sincroniza(); }
      });
    // Celular que volta do bolso pode ter perdido eventos.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) sincroniza(); });
    addEventListener('online', sincroniza);
    addEventListener('offline', () => aoEstado(false));
  }

  async function grava(col, id, dados) {
    const antes = cache[col].get(id);
    poe(col, id, dados);
    const { error } = dados
      ? await sb.from('lista').upsert({ col, id, dados })
      : await sb.from('lista').delete().eq('col', col).eq('id', id);
    versao++;
    if (error) { poe(col, id, antes); throw error; }
  }

  return {
    async temSessao() { return !!(await sb.auth.getSession()).data.session; },
    async entra(senha) {
      // Teclado de celular costuma pôr maiúscula e espaço sozinho.
      const { error } = await sb.auth.signInWithPassword({ email: EMAIL, password: senha.trim().toLowerCase() });
      if (error) throw error;
    },
    conecta,
    aoEstado(f) { aoEstado = f; },
    aoSair(f) { sb.auth.onAuthStateChange(e => { if (e === 'SIGNED_OUT') f(); }); },
    ouve(col, f) { ouvintes[col].push(f); },
    set: (col, id, dados) => grava(col, id, dados),
    del: (col, id) => grava(col, id, null),
  };
};
