'use strict';
const SUPABASE_URL = 'https://mgeyluuonvshdjkgxvaw.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1nZXlsdXVvbnZzaGRqa2d4dmF3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU0MTE2MDYsImV4cCI6MjExMDk4NzYwNn0.80bNMlrF08e9N4s4Tti_-urU-hxc2vYnJo68vfSC-mY';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const S = { user: null, me: null, obras: [], obra: null, perfil: null, ref: {}, charts: [], rota: 'painel', nav: 0 };

/* ---------- utilitários ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => (v === null || v === undefined || v === '' || isNaN(Number(v))) ? null : Number(v);
const nf = (v, d = 2) => num(v) === null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const brl = v => num(v) === null ? '' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pct = (v, d = 1) => num(v) === null ? '–' : nf(v, d) + '%';
const dt = v => v ? String(v).slice(0, 10).split('-').reverse().join('/') : '';
const hoje = () => new Date(Date.now() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const addDias = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
const agora = () => new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
const soma = (a, f) => a.reduce((s, x) => s + (Number(f(x)) || 0), 0);
const arq = (doc, ext) => `${S.obra.codigo}_${doc}_${hoje()}.${ext}`;
async function fnAdmin(body) {
  const { data, error } = await sb.functions.invoke('admin-usuarios', { body });
  if (error) { let m = error.message; try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (e) { } throw new Error(m); }
  if (data && data.error) throw new Error(data.error);
  return data;
}
function senhaProvisoria() { const a = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; const r = new Uint32Array(10); crypto.getRandomValues(r); return 'Nm' + [...r].map(x => a[x % a.length]).join('').slice(0, 8) + '!'; }
/* q(): executa a consulta. Leitura (GET) iniciada antes de uma troca de tela/obra/aba é descartada,
   para que um resultado atrasado não seja desenhado na tela nova. */
const CANCELADO = Object.assign(new Error('Carregamento anterior descartado'), { cancelado: true });
/* consulta: cancela ao trocar de tela e pagina além do limite de 1.000 linhas do banco (sem isso os totais ficariam truncados sem aviso) */
const LOTE = 1000;
async function q(p) {
  const tok = S.nav, get = p && p.method === 'GET';
  const pag = get && p.url && typeof p.range === 'function' && !p.url.searchParams.has('limit') && !/pgrst\.object/.test(String((p.headers && (p.headers.Accept || p.headers.accept)) || ''));
  /* a consulta nunca é alterada antes da 1ª página (nem toda tabela/view tem coluna id); só pagina se vier cheia */
  let { data, error } = await p;
  if (get && tok !== S.nav) throw CANCELADO;
  if (error) throw error;
  if (pag && Array.isArray(data) && data.length === LOTE) {
    for (let ini = LOTE; ; ini += LOTE) {
      const r = await p.range(ini, ini + LOTE - 1);
      if (tok !== S.nav) throw CANCELADO;
      if (r.error) throw r.error;
      data = data.concat(r.data || []);
      if (!r.data || r.data.length < LOTE) break;
    }
  }
  return data;
}
/* bibliotecas pesadas (Excel, PDF, ZIP) fora da abertura: pré-carga em segundo plano após o login; cada uso garante a carga */
const LIBS = { xlsx: ['https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'], zip: ['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'],
  pdf: ['https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'] };
const LIB_OK = { xlsx: () => window.XLSX, zip: () => window.JSZip, pdf: () => window.jspdf && window.jspdf.jsPDF && (!window.jspdf.jsPDF.API || window.jspdf.jsPDF.API.autoTable) };
const _libP = {};
const _script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.async = false; s.onload = ok; s.onerror = () => no(new Error('Não foi possível carregar ' + src.split('/').pop() + '. Verifique a conexão.')); document.head.appendChild(s); });
function libs(...nomes) {
  return Promise.all(nomes.map(n => LIB_OK[n]() ? null : (_libP[n] = _libP[n] || LIBS[n].reduce((pr, src) => pr.then(() => _script(src)), Promise.resolve()).catch(e => { delete _libP[n]; throw e; }))));
}
function preCarregarLibs() { const ir = () => libs('pdf', 'xlsx', 'zip').catch(() => { }); (window.requestIdleCallback || (f => setTimeout(f, 1500)))(ir, { timeout: 4000 }); }

const L = {
  status_obra: { planejamento: 'Planejamento', mobilizacao: 'Mobilização', em_andamento: 'Em andamento', paralisada: 'Paralisada', concluida: 'Concluída' },
  tipo_area: { paralelepipedo: 'Sobre paralelepípedo', leito_natural: 'Leito natural', reacapeamento: 'Reacapeamento', requalificacao: 'Requalificação' },
  perfil: { admin: 'Administrador', gestor: 'Engenheiro gestor', auxiliar: 'Auxiliar de engenharia', apontador: 'Apontador / Encarregado', almoxarife: 'Almoxarife', fiscal: 'Fiscal / Cliente' },
  clima: { bom: 'Bom', nublado: 'Nublado', chuva_fraca: 'Chuva fraca', chuva_forte: 'Chuva forte' },
  condicao: { praticavel: 'Praticável', parcial: 'Parcialmente praticável', impraticavel: 'Impraticável' },
  status_rdo: { rascunho: 'Rascunho', enviado: 'Aguardando aprovação', aprovado: 'Aprovado', devolvido: 'Devolvido' },
  status_med: { rascunho: 'Rascunho', em_analise: 'Em análise (fiscalização)', aprovada: 'Aprovada', glosada_parcial: 'Glosada parcialmente' },
  status_eap: { nao_iniciada: 'Não iniciada', em_andamento: 'Em andamento', concluida: 'Concluída', paralisada: 'Paralisada', marco: 'Marco' },
  lado: { LE: 'LE', LD: 'LD', EIXO: 'Eixo', AMBOS: 'Ambos' },
  vinculo: { proprio: 'Próprio', terceiro: 'Terceiro' },
  propriedade: { proprio: 'Próprio', locado: 'Locado', terceiro_producao: 'Terceiro (produção)' },
  status_eq: { operando: 'Operando', parado: 'Parado', manutencao: 'Em manutenção', mobilizacao: 'Mobilização', desmobilizado: 'Desmobilizado' },
  manut: { preventiva: 'Preventiva', corretiva: 'Corretiva' },
  categoria: { mao_de_obra: 'Mão de obra', equipamento: 'Equipamento', material: 'Material', terceiros: 'Terceiros', administracao: 'Administração local', alimentacao: 'Alimentação', alojamento: 'Alojamento', transporte: 'Transporte', combustivel: 'Combustível (abastecimentos)', outros: 'Outros' },
  apoio: { alimentacao: 'Alimentação', alojamento: 'Alojamento', transporte: 'Transporte' },
  pagamento: { pix: 'PIX', dinheiro: 'Dinheiro', cartao_empresa: 'Cartão da empresa', boleto: 'Boleto', faturado: 'Faturado (a prazo)', transferencia: 'Transferência', reembolso: 'Reembolso a colaborador' },
  mov: { pedido: 'Pedido', entrada: 'Entrada', saida: 'Saída' },
  status_mov: { aberto: 'Aberto', concluido: 'Concluído', cancelado: 'Cancelado' },
  aditivo: { prazo: 'Prazo', valor: 'Valor', quantidade: 'Quantidade', prazo_valor: 'Prazo e valor' },
  status_adit: { em_elaboracao: 'Em elaboração', protocolado: 'Protocolado', aprovado: 'Aprovado', negado: 'Negado' },
  status_doc: { pendente: 'Pendente', em_andamento: 'Em andamento', entregue: 'Entregue', nao_se_aplica: 'Não se aplica' },
  ligante: { imprimacao: 'Imprimação', pintura_rr1c: 'Pintura RR-1C' },
  tipo_pend: { pendencia: 'Pendência', divergencia: 'Divergência', suposicao: 'Suposição', informado: 'Informado' },
  status_pend: { aberta: 'Aberta', em_andamento: 'Em andamento', a_confirmar: 'A confirmar', resolvida: 'Resolvida' }
};
const COR = {
  aprovado: 'b-ok', aprovada: 'b-ok', concluida: 'b-ok', entregue: 'b-ok', operando: 'b-ok', em_andamento: 'b-az', enviado: 'b-av', em_analise: 'b-av',
  rascunho: '', devolvido: 'b-er', aberta: 'b-er', a_confirmar: 'b-av', resolvida: 'b-ok', glosada_parcial: 'b-er', paralisada: 'b-er', parado: 'b-er', manutencao: 'b-av', pendente: 'b-av', mobilizacao: 'b-la', marco: 'b-la'
};
const badge = (v, mapa) => `<span class="badge ${COR[v] || ''}">${h((mapa && mapa[v]) || v || '')}</span>`;

const PODE = {
  campo: ['admin', 'gestor', 'auxiliar', 'apontador'],
  aprovar: ['admin', 'gestor'],
  orcamento: ['admin', 'gestor'],
  planejar: ['admin', 'gestor', 'auxiliar'],
  medir: ['admin', 'gestor', 'auxiliar'],
  custos: ['admin', 'gestor', 'auxiliar'],
  equip: ['admin', 'gestor', 'auxiliar'],
  supr: ['admin', 'gestor', 'auxiliar', 'almoxarife'],
  admin: ['admin']
};
const pode = k => PODE[k].includes(S.perfil);

function toast(t, tipo = '') {
  const d = document.createElement('div'); d.className = tipo; d.textContent = t; d.setAttribute('role', tipo === 'erro' ? 'alert' : 'status');
  const sair = () => { if (d.classList.contains('sai')) return; d.classList.add('sai'); setTimeout(() => d.remove(), 200); };
  d.onclick = sair; $('#toast').appendChild(d); setTimeout(sair, tipo === 'erro' ? 9000 : 4000);
}
function erro(e) {
  if (e && e.cancelado) return;
  console.error(e);
  let m = (e && e.message) || String(e);
  if (e && e.code === '23505') m = m.includes('rdo_obra_id_data') ? 'Já existe RDO desta obra nesta data.' : m.includes('medicoes_obra_id_numero') ? 'Já existe medição com este número.' : 'Registro duplicado.';
  else if (m.includes('row-level security') || (e && e.code === '42501')) m = 'Seu perfil não tem permissão para esta ação.';
  else if (m.includes('Failed to fetch') || m.includes('NetworkError')) m = 'Sem conexão com o servidor.';
  else if (e && e.code === '23503') m = 'Registro em uso por outros lançamentos; não pode ser excluído.';
  toast(m, 'erro');
}
function modal(titulo, corpo, botoes = []) {
  const o = document.createElement('div'); o.className = 'ovl';
  o.innerHTML = `<div class="mdl" role="dialog" aria-label="${h(titulo)}"><h2 style="margin-top:0">${h(titulo)}</h2><div class="mb"></div><div class="acts"></div></div>`;
  const mb = $('.mb', o); if (typeof corpo === 'string') mb.innerHTML = corpo; else mb.appendChild(corpo);
  const acts = $('.acts', o);
  const fechar = () => { if (o.classList.contains('saindo')) return; o.classList.add('saindo'); document.removeEventListener('keydown', esc); setTimeout(() => o.remove(), 160); };
  const esc = ev => { if (ev.key === 'Escape' && o === $$('.ovl').pop()) fechar(); };
  document.addEventListener('keydown', esc);
  botoes.forEach(b => {
    if (b === '|') { const s = document.createElement('span'); s.className = 'sp'; acts.appendChild(s); return; }
    const x = document.createElement('button'); x.textContent = b.t; if (b.c) x.className = b.c;
    x.onclick = async () => { x.disabled = true; try { const r = await b.f(o); if (r !== false) fechar(); } catch (e) { erro(e); } finally { x.disabled = false; } };
    acts.appendChild(x);
  });
  const c = document.createElement('button'); c.textContent = 'Fechar'; c.onclick = fechar; acts.appendChild(c);
  o.addEventListener('mousedown', ev => { if (ev.target === o) fechar(); });
  document.body.appendChild(o);
  const f1 = $('input:not([type=hidden]):not([readonly]),select,textarea', $('.mb', o)); if (f1 && !matchMedia('(pointer: coarse)').matches) setTimeout(() => f1.focus({ preventScroll: true }), 60);
  const f = $('input,select,textarea', mb); if (f) f.focus();
  return o;
}
function confirma(texto, f) { modal('Confirmar', `<p>${h(texto)}</p>`, [{ t: 'Confirmar', c: 'pri', f }]); }

/* ---------- referências da obra ---------- */
/* cache de listas por obra: a chave inclui a obra, então trocar de obra no meio de um carregamento não mistura dados */
async function refCache(nome, force, consulta) {
  const ob = S.obra.id, k = nome + '|' + ob;
  if (!S.ref[k] || force) { const r = await consulta(ob); S.ref[k] = r; }
  return S.ref[k];
}
const refItens = force => refCache('itens', force, ob => q(sb.from('orcamento_itens').select('id,ordem,item,codigo,descricao,unidade,quantidade,preco_unitario,tipo_area').eq('obra_id', ob).eq('ativo', true).order('ordem')));
const refEquip = force => refCache('equip', force, ob => q(sb.from('equipamentos').select('id,prefixo,descricao,tipo,status,horimetro_atual').eq('obra_id', ob).order('prefixo')));
const refAgora = nome => S.ref[nome + '|' + S.obra.id];
const refLimpar = nome => { delete S.ref[nome + '|' + S.obra.id]; };
const refMat = force => refCache('mat', force, ob => q(sb.from('materiais').select('id,nome,unidade').eq('obra_id', ob).order('nome')));
const ehCbuq = i => String(i.unidade).toLowerCase() === 't' && /CBUQ|BETUMINOSO USINADO/i.test(i.descricao || '');
const imprimaTipo = t => t === 'leito_natural' || t === 'requalificacao';
const itemLbl = i => i ? `${i.item || i.ordem || ''} – ${i.descricao} (${i.unidade})` : '';
async function opcoesRef(tipo) {
  if (tipo === 'item') return (await refItens()).map(i => [i.id, itemLbl(i)]);
  if (tipo === 'equip') return (await refEquip()).map(e => [e.id, `${e.prefixo} – ${e.descricao}`]);
  if (tipo === 'mat') return (await refMat()).map(m => [m.id, `${m.nome} (${m.unidade})`]);
  return [];
}

/* ---------- exportação padronizada ---------- */
function xlsxExport(doc, titulo, head, body, opt = {}) {
  if (!LIB_OK.xlsx()) { toast('Preparando o Excel…'); return libs('xlsx').then(() => xlsxExport(doc, titulo, head, body, opt)).catch(erro); }
  const topo = [['NIEMAIA SERVIÇOS E EQUIPAMENTOS'], [`Obra: ${S.obra.codigo} – ${S.obra.nome}`], [titulo], [`Emitido em ${agora()} por ${S.me.nome || S.me.email}`], []];
  if (opt.sub) opt.sub.forEach(l => topo.splice(4, 0, [l]));
  const r0 = topo.length;
  const aoa = [...topo, head, ...body];
  if (opt.total) aoa.push(opt.total);
  if (opt.extra) aoa.push([], ...opt.extra);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = head.map((c, i) => ({ wch: Math.min(60, Math.max(9, ...[c, ...body.map(r => r[i])].map(v => typeof v === 'number' ? 14 : String(v ?? '').length + 2))) }));
  ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: r0, c: 0 }, e: { r: r0 + body.length, c: head.length - 1 } }) };
  for (let r = r0 + 1; r < aoa.length; r++) for (let c = 0; c < head.length; c++) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    if (cell && cell.t === 'n') cell.z = (opt.fmt && opt.fmt[c]) || '#,##0.00';
  }
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, titulo.replace(/[\\/?*[\]:]/g, '').slice(0, 31));
  XLSX.writeFile(wb, arq(doc, 'xlsx'));
}
function pdfNovo(titulo, paisagem) {
  if (!LIB_OK.pdf()) { libs('pdf').catch(() => { }); throw new Error('O gerador de PDF ainda está carregando. Clique de novo em alguns segundos.'); }
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: paisagem ? 'l' : 'p', unit: 'mm', format: 'a4' });
  const P = { doc, titulo, W: doc.internal.pageSize.getWidth(), H: doc.internal.pageSize.getHeight(), y: 32, M: 12 };
  P.quebra = (alt) => { if (P.y + alt > P.H - 16) { doc.addPage(); P.y = 32; } };
  P.texto = (t, o = {}) => {
    doc.setFont('helvetica', o.b ? 'bold' : 'normal'); doc.setFontSize(o.s || 10);
    const linhas = doc.splitTextToSize(String(t ?? ''), P.W - 2 * P.M);
    linhas.forEach(l => { P.quebra(5); doc.text(l, P.M, P.y); P.y += (o.s || 10) * 0.45; });
    P.y += o.dep ?? 1.5;
  };
  P.tabela = (head, body, o = {}) => {
    doc.autoTable({
      head: [head], body, startY: P.y, margin: { top: 32, bottom: 16, left: P.M, right: P.M }, theme: 'grid',
      styles: { fontSize: o.fs || 8.5, cellPadding: 1.6, lineColor: [210, 210, 205], lineWidth: 0.15, overflow: 'linebreak' },
      headStyles: { fillColor: [38, 39, 43], textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 249, 251] },
      footStyles: { fillColor: [240, 240, 236], textColor: 20, fontStyle: 'bold' },
      columnStyles: o.cols || {}, foot: o.foot ? [o.foot] : undefined, showFoot: 'lastPage'
    });
    P.y = doc.lastAutoTable.finalY + 6;
  };
  P.assinaturas = (nomes) => {
    P.quebra(30); P.y += 14; const w = (P.W - 2 * P.M) / nomes.length;
    nomes.forEach((n, i) => { const x = P.M + i * w + 8; doc.setLineWidth(0.2); doc.setDrawColor(60); doc.line(x, P.y, x + w - 16, P.y); doc.setFontSize(9); doc.setFont('helvetica', 'normal'); doc.text(n, x + (w - 16) / 2, P.y + 4.5, { align: 'center' }); });
    P.y += 12;
  };
  P.salvar = (nome) => {
    const n = doc.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      doc.setPage(i);
      doc.addImage(LOGO, 'PNG', P.M, 6.5, 17, 17);
      doc.setTextColor(30); doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.text('NIEMAIA SERVIÇOS E EQUIPAMENTOS', P.M + 19, 11.5);
      doc.setFontSize(10.5); doc.text(titulo, P.M + 19, 17.5);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.text(`Obra: ${S.obra.codigo} – ${S.obra.nome}`, P.M + 19, 22.5);
      if (S.obra.contratante) doc.text(`Contratante: ${S.obra.contratante}`.slice(0, 95), P.W - P.M, 11.5, { align: 'right' });
      doc.setDrawColor(249, 84, 20); doc.setLineWidth(0.6); doc.line(P.M, 26.5, P.W - P.M, 26.5);
      doc.setDrawColor(200); doc.setLineWidth(0.2); doc.line(P.M, P.H - 11, P.W - P.M, P.H - 11);
      doc.setFontSize(8); doc.setTextColor(90);
      doc.text(`Emitido em ${agora()} por ${S.me.nome || S.me.email}`, P.M, P.H - 7);
      doc.text(`Página ${i} de ${n}`, P.W - P.M, P.H - 7, { align: 'right' });
      doc.setTextColor(0);
    }
    doc.save(arq(nome, 'pdf'));
  };
  return P;
}
function tabelaPdf(doc, titulo, head, body, opt = {}) {
  if (!LIB_OK.pdf()) { toast('Preparando o PDF…'); return libs('pdf').then(() => tabelaPdf(doc, titulo, head, body, opt)).catch(erro); }
  const P = pdfNovo(titulo, opt.paisagem ?? head.length > 6);
  if (opt.sub) opt.sub.forEach(s => P.texto(s, { s: 9.5, dep: 0.5 }));
  if (opt.sub) P.y += 2;
  P.tabela(head, body.map(r => r.map(c => typeof c === 'number' ? nf(c, 2) : (c ?? ''))), { foot: opt.total && opt.total.map(c => typeof c === 'number' ? nf(c, 2) : (c ?? '')), cols: opt.cols });
  if (opt.assin) P.assinaturas(opt.assin);
  P.salvar(doc);
}
async function imgDataUrl(url) {
  const b = await (await fetch(url)).blob();
  return new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(b); });
}
async function reduzImg(dataUrl, max = 1400) {
  return new Promise(ok => { const im = new Image(); im.onload = () => { const k = Math.min(1, max / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok({ url: c.toDataURL('image/jpeg', 0.8), w: c.width, h: c.height }); }; im.onerror = () => ok(null); im.src = dataUrl; });
}
async function fotosPdf(P, fotos) {
  const doc = P.doc; const area = (P.H - 32 - 18) / 2; let i = 0;
  for (const f of fotos) {
    if (i % 2 === 0) { doc.addPage(); P.y = 32; }
    try {
      const u = await q(sb.storage.from('fotos').createSignedUrl(f.caminho, 600));
      const im = await reduzImg(await imgDataUrl(u.signedUrl));
      if (im) {
        const hMax = area - 14, wMax = P.W - 2 * P.M; let w = wMax, hh = w * im.h / im.w; if (hh > hMax) { hh = hMax; w = hh * im.w / im.h; }
        doc.addImage(im.url, 'JPEG', (P.W - w) / 2, P.y, w, hh);
        doc.setFontSize(9.5); doc.setFont('helvetica', 'bold');
        doc.text(doc.splitTextToSize(`Foto ${i + 1}: ${f.legenda || ''}`, P.W - 2 * P.M), P.M, P.y + hh + 5);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8.5);
        const meta = [f.data_hora ? 'Data/hora: ' + new Date(f.data_hora).toLocaleString('pt-BR') : '', f.latitude ? `Coord.: ${f.latitude}, ${f.longitude}` : ''].filter(Boolean).join('   ');
        if (meta) doc.text(meta, P.M, P.y + hh + 10);
      }
    } catch (e) { doc.text(`Foto ${i + 1}: não carregada (${f.legenda || f.caminho})`, P.M, P.y + 5); }
    P.y += area; i++;
  }
}
const legendaPadrao = (servico, local, lado) => [S.obra.codigo, servico || '[serviço]', local || '[rua/est.]', lado === 'LE' ? 'LE' : lado === 'LD' ? 'LD' : (lado || '')].filter(Boolean).join(' – ');

/* ---------- CRUD genérico ---------- */
function valCel(c, r, bruto) {
  let v = c.v ? c.v(r) : r[c.k];
  if (bruto) {
    if (['num', 'money'].includes(c.t)) return num(v);
    if (c.t === 'sel') return (c.o && c.o[v]) || v || '';
    if (c.t === 'date') return dt(v);
    if (c.t === 'bool') return v ? 'Sim' : 'Não';
    if (c.t === 'ref') return (c._map && c._map[v]) || '';
    return v ?? '';
  }
  if (c.t === 'num') return nf(v, c.d ?? 2);
  if (c.t === 'money') return brl(v);
  if (c.t === 'date') return dt(v);
  if (c.t === 'sel') return c.badge ? badge(v, c.o) : h((c.o && c.o[v]) || v || '');
  if (c.t === 'bool') return v ? 'Sim' : 'Não';
  if (c.t === 'ref') return h((c._map && c._map[v]) || '');
  if (c.html) return v ?? '';
  return h(v ?? '');
}
async function crud(el, cfg) {
  const canW = cfg.write ? pode(cfg.write) : false;
  for (const c of cfg.cols) if (c.t === 'ref') { c._op = await opcoesRef(c.ref); c._map = Object.fromEntries(c._op); }
  const carregar = async () => {
    if (cfg.load) return cfg.load();
    let p = sb.from(cfg.view || cfg.table).select(cfg.select || '*');
    if (!cfg.semObra) p = p.eq('obra_id', S.obra.id);
    return q(p.order(cfg.order || 'id', { ascending: cfg.asc !== false }).limit(cfg.limit || 5000));
  };
  let rows = await carregar(); let busca = '', sk = null, sd = 1;
  const cols = cfg.cols.filter(c => !c.formOnly);
  el.innerHTML = `${cfg.intro ? `<p class="muted">${cfg.intro}</p>` : ''}<div class="bar"><input class="busca" placeholder="Buscar" aria-label="Buscar">${canW && !cfg.noNew ? `<button class="pri novo">${h(cfg.novo || 'Novo')}</button>` : ''}${cfg.botoes || ''}<span class="sp"></span><button class="xl">Excel</button><button class="pdf">PDF</button></div><div class="topx"></div><div class="tw"><table class="grid lst"><thead></thead><tbody></tbody><tfoot></tfoot></table></div>`;
  const filtrados = () => {
    let r = rows;
    if (busca) { const b = busca.toLowerCase(); r = r.filter(x => cols.some(c => String(valCel(c, x, true)).toLowerCase().includes(b))); }
    if (sk) { const c = cols.find(c => c.k === sk); r = [...r].sort((a, b) => { const va = valCel(c, a, true), vb = valCel(c, b, true); return (va > vb ? 1 : va < vb ? -1 : 0) * sd; }); }
    return r;
  };
  const isN = c => ['num', 'money'].includes(c.t);
  const desenhar = () => {
    const r = filtrados();
    $('thead', el).innerHTML = '<tr>' + cols.map(c => `<th class="${isN(c) ? 'n' : ''}" data-k="${c.k}">${h(c.l)}${sk === c.k ? (sd > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('') + '</tr>';
    $('tbody', el).innerHTML = r.length ? r.map((x, i) => `<tr class="clk" data-i="${rows.indexOf(x)}">` + cols.map(c => `<td class="${isN(c) ? 'n' : ''}" data-l="${h(c.l)}">${valCel(c, x)}</td>`).join('') + '</tr>').join('') : `<tr><td colspan="${cols.length}" class="vazio">${h(cfg.vazio || 'Nenhum registro.')}</td></tr>`;
    $('tfoot', el).innerHTML = cols.some(c => c.sum) && r.length ? '<tr>' + cols.map((c, i) => `<td class="${isN(c) ? 'n' : ''}" data-l="${c.sum ? h(c.l) : ''}">${c.sum ? (c.t === 'money' ? brl(soma(r, x => valCel(c, x, true))) : nf(soma(r, x => valCel(c, x, true)), c.d ?? 2)) : (i === 0 ? 'Total' : '')}</td>`).join('') + '</tr>' : '';
    if (cfg.resumo) cfg.resumo($('.topx', el), r);
  };
  desenhar();
  $('.busca', el).oninput = e => { busca = e.target.value; desenhar(); };
  $('thead', el).onclick = e => { const k = e.target.closest('th')?.dataset.k; if (!k) return; sd = sk === k ? -sd : 1; sk = k; desenhar(); };
  const recarregar = async () => { rows = await carregar(); desenhar(); if (cfg.apos) cfg.apos(); };
  $('tbody', el).onclick = e => { const tr = e.target.closest('tr[data-i]'); if (!tr) return; const r = rows[tr.dataset.i]; if (cfg.abrir) return cfg.abrir(r, recarregar); formCrud(cfg, r, recarregar, canW); };
  if ($('.novo', el)) $('.novo', el).onclick = () => cfg.abrir ? cfg.abrir(null, recarregar) : formCrud(cfg, null, recarregar, true);
  const exp = (tipo) => {
    const r = filtrados(); const ec = cols.filter(c => !c.noExp);
    const head = ec.map(c => c.l), body = r.map(x => ec.map(c => valCel(c, x, true)));
    const total = ec.some(c => c.sum) ? ec.map((c, i) => c.sum ? soma(r, x => valCel(c, x, true)) : (i === 0 ? 'Total' : '')) : null;
    if (tipo === 'x') xlsxExport(cfg.doc, cfg.title, head, body, { total, fmt: ec.map(c => c.t === 'num' ? (c.d === 0 ? '#,##0' : c.d === 3 ? '#,##0.000' : '#,##0.00') : c.t === 'money' ? '"R$" #,##0.00' : null) });
    else tabelaPdf(cfg.doc, cfg.title, head, body, { total, paisagem: cfg.paisagem });
  };
  $('.xl', el).onclick = () => exp('x'); $('.pdf', el).onclick = () => exp('p');
  if (cfg.pronto) cfg.pronto(el, recarregar, () => rows);
  return { recarregar, rows: () => rows };
}
function campoHtml(c, v) {
  const id = 'f_' + c.k; const ro = c.ro ? 'disabled' : '';
  let inp;
  if (c.t === 'sel') inp = `<select id="${id}" ${ro}>${c.req ? '' : '<option value=""></option>'}${Object.entries(c.o).map(([k, l]) => `<option value="${h(k)}" ${String(v ?? c.def ?? '') === k ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>`;
  else if (c.t === 'ref') inp = `<select id="${id}" ${ro}><option value=""></option>${(c._op || []).map(([k, l]) => `<option value="${k}" ${v === k ? 'selected' : ''}>${h(l)}</option>`).join('')}</select>`;
  else if (c.t === 'bool') inp = `<div class="chk"><input type="checkbox" id="${id}" ${v ? 'checked' : ''} ${ro}><span>${h(c.l)}</span></div>`;
  else if (c.t === 'area') inp = `<textarea id="${id}" ${ro}>${h(v ?? '')}</textarea>`;
  else if (['num', 'money'].includes(c.t)) inp = `<input type="number" step="any" id="${id}" value="${v ?? c.def ?? ''}" ${ro} inputmode="decimal">`;
  else inp = `<input type="${c.t === 'date' ? 'date' : c.t === 'time' ? 'time' : c.t === 'email' ? 'email' : 'text'}" id="${id}" value="${h(v ?? c.def ?? '')}" ${ro} ${c.list ? `list="dl_${c.k}"` : ''}>${c.list ? `<datalist id="dl_${c.k}">${c.list.map(x => `<option value="${h(x)}">`).join('')}</datalist>` : ''}`;
  return `<div class="${c.w || ''}">${c.t === 'bool' ? '' : `<label for="${id}">${h(c.l)}${c.req ? ' *' : ''}</label>`}${inp}${c.dica ? `<div class="muted">${h(c.dica)}</div>` : ''}</div>`;
}
function lerCampos(box, campos) {
  const o = {};
  for (const c of campos) {
    if (c.ro) continue;
    const e = $('#f_' + c.k, box); if (!e) continue;
    let v = c.t === 'bool' ? e.checked : e.value;
    if (['num', 'money'].includes(c.t)) v = v === '' ? null : Number(v);
    else if (c.t !== 'bool' && v === '') v = null;
    if (c.req && (v === null || v === '')) throw new Error(`Preencha o campo "${c.l}".`);
    if (['num', 'money'].includes(c.t) && v !== null && (isNaN(v) || (!c.neg && v < 0))) { e.focus(); throw new Error(`"${c.l}" precisa ser um número${c.neg ? '' : ' maior ou igual a zero'}.`); }
    if (c.t === 'email' && v && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) { e.focus(); throw new Error(`E-mail inválido em "${c.l}".`); }
    o[c.k] = v;
  }
  /* datas em par: fim não pode ser antes do início */
  for (const [a, b] of [['inicio_previsto', 'fim_previsto'], ['inicio_real', 'fim_real'], ['periodo_inicio', 'periodo_fim'], ['data', 'periodo_fim']])
    if (o[a] && o[b] && o[b] < o[a]) throw new Error('A data final não pode ser anterior à inicial.');
  return o;
}
async function formCrud(cfg, row, depois, canW) {
  const pk = cfg.pk || 'id';
  if (row && cfg.view) row = await q(sb.from(cfg.table).select('*').eq(pk, row[pk]).single());
  for (const c of cfg.cols) if (c.t === 'ref' && !c._op) { c._op = await opcoesRef(c.ref); c._map = Object.fromEntries(c._op); }
  const campos = cfg.cols.filter(c => !c.listOnly);
  const box = document.createElement('div'); box.className = 'form';
  box.innerHTML = campos.map(c => campoHtml(c, row ? row[c.k] : undefined)).join('');
  if (!canW) $$('input,select,textarea', box).forEach(e => e.disabled = true);
  if (cfg.calc) { const f = () => cfg.calc(box); box.addEventListener('input', f); f(); }
  if (cfg.anexo) {
    box.insertAdjacentHTML('beforeend', `<div class="wf anexo"><label>${h(cfg.anexo.rotulo || 'Comprovante (foto, PDF ou nota)')}</label><div class="axl">${row && row.anexo_caminho ? `<button type="button" class="axver"><i class="ti ti-paperclip"></i>${h(row.anexo_nome || 'Ver comprovante')}</button>` : '<span class="muted">Sem comprovante anexado.</span>'}</div>${canW ? '<input type="file" class="axf" accept="image/*,application/pdf,.pdf,.xml">' : ''}</div>`);
    if ($('.axver', box)) $('.axver', box).onclick = () => abrirAnexo(cfg.anexo.bucket, row.anexo_caminho, row.anexo_nome).catch(erro);
  }
  const bt = [];
  if (canW && row && cfg.del !== false) bt.push({ t: 'Excluir', c: 'er', f: async () => { await q(sb.from(cfg.table).delete().eq(pk, row[pk])); toast('Excluído'); await depois(); } }, '|');
  if (canW) bt.push({ t: 'Salvar', c: 'pri', f: async () => {
    const v = lerCampos(box, campos);
    if (cfg.antesSalvar) cfg.antesSalvar(v, row);
    let id = row ? row[pk] : null;
    if (row) await q(sb.from(cfg.table).update(v).eq(pk, row[pk]));
    else id = (await q(sb.from(cfg.table).insert(cfg.semObra ? v : { ...v, obra_id: S.obra.id }).select(pk).single()))[pk];
    const fa = cfg.anexo && $('.axf', box) && $('.axf', box).files[0];
    if (fa) await subirAnexo(cfg.anexo.bucket, cfg.table, id, fa, v.obra_id || S.obra.id);
    toast('Salvo', 'ok'); S.ref = {}; await depois();
  } });
  modal((row ? (canW ? 'Editar' : 'Ver') : 'Novo') + ' – ' + cfg.title, box, bt);
  if (row && typeof rastro === 'function') rastro(box, cfg.table, row[pk]);   /* quem lançou/alterou, discreto (admin/gestor) */
}
/* dias (seg–sáb, até ontem) sem RDO nos últimos DIAS_RDO dias, a partir do início da obra ou do 1º RDO; regra única do painel e das pendências */
/* tema claro/escuro: escolha salva no aparelho; sem escolha, segue o sistema */
function temaAtual() { try { return localStorage.getItem('niemaia_tema'); } catch (e) { return null; } }
const logoTema = () => document.documentElement.dataset.tema === 'escuro' ? LOGO_ESC : LOGO;
function aplicarTema(t) {
  const escuro = t ? t === 'escuro' : true;   /* padrão: tema escuro (asfalto), igual ao app da usina */
  document.documentElement.dataset.tema = escuro ? 'escuro' : 'claro';
  const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = escuro ? '#121417' : '#FFFFFF';
  document.querySelectorAll('img.logo').forEach(i => { i.src = logoTema(); });
  const b = document.getElementById('btTema'); if (b) { b.innerHTML = `<i class="ti ti-${escuro ? 'sun' : 'moon'}" aria-hidden="true"></i>`; b.setAttribute('aria-label', escuro ? 'Usar tema claro' : 'Usar tema escuro'); b.title = b.getAttribute('aria-label'); }
}
aplicarTema(temaAtual());
const DIAS_RDO = 15;
/* ilustração da frente de pavimentação (desenho próprio, proporções reais: rolo tandem, vibroacabadora de esteiras, caçamba 6x4) */
const SVG_FRENTE = `<svg class="scene" viewBox="0 0 1000 310" role="group" aria-label="Frente de pavimentação: caçamba basculando CBUQ na vibroacabadora, seguida pelo rolo tandem">
<defs>
 <linearGradient id="fCorpo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4048"/><stop offset="1" stop-color="#262a30"/></linearGradient>
 <linearGradient id="fAco" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9edf1"/><stop offset=".45" stop-color="#9aa3ad"/><stop offset="1" stop-color="#5b636c"/></linearGradient>
 <linearGradient id="fLar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a3d"/><stop offset="1" stop-color="#d64610"/></linearGradient>
 <linearGradient id="fCbuq" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b2b2b"/><stop offset="1" stop-color="#0d0d0d"/></linearGradient>
 <linearGradient id="fVidro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fd3ff" stop-opacity=".75"/><stop offset="1" stop-color="#3b5a73" stop-opacity=".7"/></linearGradient>
 <g id="fRoda"><circle r="21" fill="#111"/><circle r="11" fill="#5b636c"/><circle r="4" fill="#222"/><path d="M0-11V11M-11 0H11" stroke="#31363c" stroke-width="2"/></g>
</defs>
<!-- pista: base imprimada à direita, CBUQ novo à esquerda -->
<rect x="0" y="290" width="1000" height="20" fill="#16181b"/>
<rect x="340" y="284" width="660" height="6" fill="#3a3530"/>
<rect x="0" y="282" width="345" height="8" fill="url(#fCbuq)"/>
<rect class="heat" x="210" y="276" width="135" height="6" fill="#f95414" opacity=".3"/>
<line x1="0" y1="290" x2="1000" y2="290" stroke="#31363c" stroke-width="2"/>

<!-- ROLO TANDEM (~4,6 m × 3,0 m; tambores Ø 1,2 m) -->
<g class="peca" data-mod="equipamentos" tabindex="0" role="button" aria-label="Rolo tandem – Equipamentos">
 <path d="M60 262 V232 H196 V262" fill="none" stroke="#31363c" stroke-width="10"/>
 <rect x="44" y="214" width="76" height="34" rx="5" fill="url(#fCorpo)" stroke="#454b53"/>
 <path d="M48 222h64M48 230h64M48 238h64" stroke="#454b53" stroke-width="2"/>
 <rect x="150" y="218" width="64" height="30" rx="5" fill="url(#fCorpo)" stroke="#454b53"/>
 <rect x="118" y="206" width="36" height="10" rx="2" fill="#31363c"/>
 <rect x="44" y="244" width="170" height="7" fill="#f95414"/>
 <path d="M126 206v-14h16l4 14" fill="#25292e" stroke="#454b53"/><rect x="124" y="186" width="20" height="6" rx="2" fill="#1c1f23"/>
 <path d="M150 204l6-14" stroke="#8a929c" stroke-width="2"/><ellipse cx="157" cy="189" rx="6" ry="2" fill="#8a929c"/>
 <path d="M112 208V152M164 208V152" stroke="#454b53" stroke-width="5"/>
 <rect x="104" y="146" width="68" height="7" rx="2" fill="#f95414"/>
 <circle cx="164" cy="142" r="4" fill="#ffc629" class="giro"/>
 <g class="roda"><circle cx="60" cy="266" r="24" fill="url(#fAco)" stroke="#31363c"/><path d="M60 245v42M39 266h42M45 251l30 30M75 251l-30 30" stroke="#5b636c" stroke-width="2"/><circle cx="60" cy="266" r="6" fill="#31363c"/></g>
 <g class="roda"><circle cx="196" cy="266" r="24" fill="url(#fAco)" stroke="#31363c"/><path d="M196 245v42M175 266h42M181 251l30 30M211 251l-30 30" stroke="#5b636c" stroke-width="2"/><circle cx="196" cy="266" r="6" fill="#31363c"/></g>
</g>

<!-- VIBROACABADORA de esteiras (~6,2 m com mesa; 3,8 m com capota) -->
<g class="peca" data-mod="producao" tabindex="0" role="button" aria-label="Vibroacabadora – Produção">
 <rect x="330" y="266" width="72" height="18" rx="2" fill="url(#fCorpo)" stroke="#454b53"/>
 <rect x="330" y="262" width="72" height="5" fill="#f95414"/>
 <path d="M402 272 L440 258" stroke="#454b53" stroke-width="6"/>
 <rect x="418" y="214" width="150" height="46" rx="6" fill="url(#fCorpo)" stroke="#454b53"/>
 <rect x="418" y="230" width="150" height="12" fill="#f95414"/>
 <text x="493" y="240" text-anchor="middle" font-size="9.5" font-weight="800" fill="#fff" letter-spacing="2" font-family="Manrope,sans-serif">NIEMAIA</text>
 <rect x="440" y="200" width="90" height="16" rx="4" fill="#31363c" stroke="#454b53"/>
 <path d="M520 200V176" stroke="#454b53" stroke-width="7"/>
 <circle class="fm" cx="520" cy="172" r="7" fill="#c9ced4" opacity=".4"/><circle class="fm" cx="522" cy="172" r="6" fill="#c9ced4" opacity=".4" style="animation-delay:1.5s"/>
 <rect x="392" y="208" width="40" height="8" rx="2" fill="#31363c"/>
 <path d="M404 208v-14h16l4 14" fill="#25292e" stroke="#454b53"/>
 <rect x="424" y="194" width="14" height="14" rx="2" fill="#454b53"/>
 <path d="M396 208V140M462 214V140" stroke="#454b53" stroke-width="5"/>
 <rect x="388" y="134" width="82" height="7" rx="2" fill="#f95414"/>
 <circle cx="462" cy="130" r="4" fill="#ffc629" class="giro"/>
 <path d="M568 222 L612 222 L622 244 L568 254 Z" fill="#31363c" stroke="#454b53"/>
 <path d="M574 226 L610 226 L616 242 L574 250 Z" fill="url(#fCbuq)"/>
 <circle cx="620" cy="268" r="7" fill="#454b53"/>
 <rect x="432" y="260" width="132" height="28" rx="14" fill="#1c1f23" stroke="#454b53" stroke-width="3"/>
 <rect class="esteira" x="436" y="263" width="124" height="22" rx="11" fill="none" stroke="#5b636c" stroke-width="3" stroke-dasharray="6 6"/>
 <g class="roda"><circle cx="448" cy="274" r="9" fill="#31363c"/><path d="M448 266v16M440 274h16" stroke="#1c1f23" stroke-width="2"/></g>
 <g class="roda"><circle cx="548" cy="274" r="9" fill="#31363c"/><path d="M548 266v16M540 274h16" stroke="#1c1f23" stroke-width="2"/></g>
</g>

<!-- CAÇAMBA BASCULANTE 6x4 (~8,5 m; cabine 3,2 m; rodas Ø 1,05 m) -->
<g class="peca" data-mod="medicao" tabindex="0" role="button" aria-label="Caçamba basculante – Medição por viagem">
 <rect x="652" y="244" width="338" height="9" rx="2" fill="#1f2328" stroke="#454b53"/>
 <g transform="rotate(-24 660 242)">
  <path d="M660 242 L660 186 L880 186 L880 242 Z" fill="url(#fLar)" stroke="#a8380c"/>
  <path d="M672 194h196M672 214h196M672 234h196" stroke="#a8380c" stroke-width="2" opacity=".6"/>
  <path d="M664 188 Q770 168 876 188 Z" fill="url(#fCbuq)"/>
  <rect x="876" y="178" width="12" height="64" fill="#d64610"/>
 </g>
 <path d="M842 246 L812 176" stroke="#9aa3ad" stroke-width="7"/><path d="M842 246 L826 208" stroke="#454b53" stroke-width="9"/>
 <g class="queda"><circle cx="640" cy="236" r="4" fill="#1a1a1a"/><circle cx="634" cy="226" r="3.5" fill="#1a1a1a"/><circle cx="646" cy="246" r="3" fill="#1a1a1a"/><circle cx="630" cy="242" r="3" fill="#1a1a1a"/></g>
 <circle class="fm" cx="634" cy="214" r="9" fill="#e9edf1" opacity=".3"/><circle class="fm" cx="650" cy="210" r="7" fill="#e9edf1" opacity=".3" style="animation-delay:1.2s"/>
 <path d="M902 248 V176 Q902 164 914 164 H964 Q976 164 980 176 L990 214 V248 Z" fill="url(#fLar)" stroke="#a8380c"/>
 <path d="M944 172 H962 Q970 172 973 180 L980 210 H944 Z" fill="url(#fVidro)"/>
 <rect x="912" y="174" width="24" height="30" rx="3" fill="url(#fVidro)"/>
 <rect x="984" y="226" width="8" height="18" rx="2" fill="#31363c"/>
 <rect x="896" y="168" width="5" height="40" fill="#454b53"/>
 <g transform="translate(694 269)"><g class="roda"><use href="#fRoda"/></g></g>
 <g transform="translate(748 269)"><g class="roda"><use href="#fRoda"/></g></g>
 <g transform="translate(934 269)"><g class="roda"><use href="#fRoda"/></g></g>
</g>
</svg>`;
/* categorias que podem ser lançadas à mão (combustível vem só dos abastecimentos) */
const CAT_LANC = Object.fromEntries(Object.entries(L.categoria).filter(([k]) => k !== 'combustivel'));
function diasSemRdo(datas, inicioObra) {
  const tem = new Set(datas); const ini = [inicioObra, [...tem].sort()[0]].filter(Boolean).sort()[0]; if (!ini) return [];
  const out = []; for (let d = addDias(hoje(), -DIAS_RDO); d < hoje(); d = addDias(d, 1)) if (d >= ini && new Date(d + 'T12:00:00').getDay() !== 0 && !tem.has(d)) out.push(d);
  return out;
}
/* barra de progresso dos KPIs (valor e, opcional, marcador do previsto) */
function barra(v, prev) {
  if (v === null || v === undefined || isNaN(v)) return '';
  const w = Math.max(0, Math.min(100, Number(v))), p = prev === null || prev === undefined ? null : Math.max(0, Math.min(100, Number(prev)));
  return `<div class="kbar" role="presentation"><i style="width:${w}%"></i>${p !== null ? `<em style="left:${p}%" title="previsto"></em>` : ''}</div>`;
}
/* gráficos: se a biblioteca não carregar (sem sinal), mostra aviso e o resto da tela segue funcionando */
const cor = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
function grafico(canvas, cfg) {
  if (!canvas) return null;
  if (window.echarts) { try { return graficoE(canvas, cfg); } catch (e) { console.error('ECharts', e); } }
  if (window.Chart) { Chart.defaults.color = cor('--sec'); Chart.defaults.borderColor = cor('--lin2'); Chart.defaults.font.family = 'Inter, system-ui, sans-serif'; Chart.defaults.locale = 'pt-BR'; }
  if (!window.Chart) { const p = canvas.parentNode; if (p) p.style.height = 'auto'; if (p) p.innerHTML = '<p class="muted">Gráfico indisponível: a biblioteca de gráficos não carregou (verifique a conexão e recarregue).</p>'; return null; }
  const ch = new Chart(canvas, cfg); S.charts.push(ch); return ch;
}
/* ECharts: mesmo formato de configuração do Chart.js (datasets/options), convertido aqui.
   Assim as telas não mudam; só o desenho (animação, tooltip e visual do app da usina). */
function graficoE(canvas, cfg) {
  const box = document.createElement('div'); box.className = 'ech'; box.style.cssText = 'width:100%;height:100%';
  const op = cfg.options || {}, pl = op.plugins || {}, sc = op.scales || {}, tipoG = cfg.type, horiz = op.indexAxis === 'y';
  const labels = (cfg.data && cfg.data.labels) || [], dss = (cfg.data && cfg.data.datasets) || [];
  const txt = cor('--sec'), lin = cor('--lin2'), escuro = document.documentElement.dataset.tema === 'escuro';
  const red = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mapCor = c => { if (typeof c !== 'string') return c; const t = c.trim().toLowerCase(); if (escuro && (t === cor('--txt').toLowerCase())) return '#8a929c'; return c; };
  const fmtEixo = ax => ax && ax.ticks && ax.ticks.callback ? (v => ax.ticks.callback(v)) : (v => typeof v === 'number' ? nf(v, Math.abs(v) < 10 && v % 1 ? 1 : 0) : v);
  const tt = pl.tooltip || {}, cb = tt.callbacks || {};
  const ctx = (ds, i, v) => ({ dataset: ds, dataIndex: i, label: labels[i], raw: v, parsed: tipoG === 'doughnut' ? v : (horiz ? { x: v, y: i } : { x: i, y: v }), chart: null });
  const base = { animationDuration: red ? 0 : 900, animationEasing: 'cubicOut', textStyle: { fontFamily: 'Manrope, system-ui, sans-serif', color: txt },
    backgroundColor: 'transparent', grid: { left: 8, right: 16, top: pl.title && pl.title.display ? 34 : 14, bottom: pl.legend && pl.legend.display === false ? 6 : 40, containLabel: true } };
  if (pl.title && pl.title.display) base.title = { text: pl.title.text, left: 0, top: 0, textStyle: { color: txt, fontSize: 12.5, fontWeight: 500 } };
  const leg = pl.legend && pl.legend.display === false ? null : { type: 'scroll', bottom: 0, icon: 'roundRect', itemWidth: 10, itemHeight: 10, textStyle: { color: txt, fontSize: 12 } };
  const tipBox = { backgroundColor: escuro ? '#0e1013' : '#fff', borderColor: escuro ? 'rgba(249,84,20,.45)' : cor('--lin'), textStyle: { color: escuro ? '#fff' : cor('--txt'), fontSize: 12 }, extraCssText: 'border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,.35)' };
  let O;
  if (tipoG === 'doughnut') {
    const ds = dss[0] || { data: [] };
    O = Object.assign(base, { legend: leg, tooltip: Object.assign({ trigger: 'item', formatter: p => cb.label ? h(cb.label(ctx(ds, p.dataIndex, p.value))) : `${h(p.name)}: ${nf(p.value)}` }, tipBox),
      series: [{ type: 'pie', radius: [op.cutout || '60%', '82%'], center: ['50%', '45%'], itemStyle: { borderColor: cor('--sup'), borderWidth: 2, borderRadius: 4 }, label: { show: false },
        data: labels.map((l, i) => ({ name: l, value: ds.data[i], itemStyle: { color: Array.isArray(ds.backgroundColor) ? ds.backgroundColor[i] : ds.backgroundColor } })) }] });
  } else {
    const cat = { type: 'category', data: labels, axisTick: { show: false }, axisLine: { lineStyle: { color: lin } }, axisLabel: { color: txt, fontSize: 11, hideOverlap: true }, splitLine: { show: false } };
    const vAx = horiz ? sc.x : sc.y, cAx = horiz ? sc.y : sc.x;
    const val = { type: 'value', min: vAx && vAx.min, max: vAx && vAx.max, axisLabel: { color: txt, fontSize: 11, formatter: fmtEixo(vAx), hideOverlap: true }, splitNumber: horiz ? 3 : 5, splitLine: { lineStyle: { color: lin } },
      name: vAx && vAx.title && vAx.title.display ? vAx.title.text : '', nameTextStyle: { color: txt, fontSize: 11 } };
    if (vAx && vAx.display === false) Object.assign(val, { show: false }); if (cAx && cAx.display === false) Object.assign(cat, { show: false });
    const empilha = (sc.x && sc.x.stacked) || (sc.y && sc.y.stacked);
    const unicaBarra = dss.length === 1 && (dss[0].type || tipoG) === 'bar' && !horiz && typeof dss[0].backgroundColor === 'string' && dss[0].backgroundColor.trim().toLowerCase() === cor('--lar').toLowerCase();
    const series = dss.map(ds => {
      const t = ds.type || tipoG, bg = ds.backgroundColor, bc = mapCor(ds.borderColor || bg);
      const s = { name: ds.label || '', data: ds.data.map(v => v === undefined ? null : v), emphasis: { focus: 'series' } };
      if (t === 'bar') {
        Object.assign(s, { type: 'bar', barMaxWidth: ds.maxBarThickness || 28, stack: empilha ? (ds.stack || 's') : undefined, itemStyle: { borderRadius: horiz ? [0, 4, 4, 0] : (empilha ? 2 : [4, 4, 0, 0]), color: Array.isArray(bg) ? undefined : mapCor(bg) } });
        if (Array.isArray(bg)) s.data = ds.data.map((v, i) => ({ value: v, itemStyle: { color: mapCor(bg[i]) } }));
        else if (unicaBarra) s.data = ds.data.map((v, i) => ({ value: v, itemStyle: { color: i === ds.data.length - 1 ? '#f95414' : (escuro ? '#6b4a3d' : '#f6a77f') } }));
        s.animationDelay = i => red ? 0 : i * 25;
      } else {
        const pts = ds.showLine === false;
        Object.assign(s, { type: pts ? 'scatter' : 'line', smooth: ds.tension ? .3 : false, step: ds.stepped ? 'end' : false, connectNulls: !!ds.spanGaps, showSymbol: pts || (ds.pointRadius ?? 3) > 0,
          symbolSize: pts ? (ds.pointRadius || 6) * 2 : (ds.pointRadius || 3) * 2, lineStyle: { color: bc, width: ds.borderWidth || 2, type: ds.borderDash ? 'dashed' : 'solid' }, itemStyle: { color: bc } });
        if (!ds.borderDash && !pts && dss.length <= 2 && tipoG === 'line') s.areaStyle = { color: { type: 'linear', x: 0, y: 0, x2: 0, y2: 1, colorStops: [{ offset: 0, color: /^#[0-9a-f]{6}$/i.test(bc) ? bc + '55' : 'rgba(249,84,20,.3)' }, { offset: 1, color: 'rgba(0,0,0,0)' }] } };
      }
      return s;
    });
    const fmtTip = ps => { if (!Array.isArray(ps)) ps = [ps]; const i = ps[0].dataIndex; let out = `<b>${h(labels[i] ?? '')}</b>`;
      ps.forEach(p => { const ds = dss[p.seriesIndex], v = Array.isArray(p.value) ? p.value[1] : p.value; const c = ctx(ds, i, v);
        if (tt.filter && !tt.filter(c)) return; if (v === null || v === undefined) return;
        out += `<br>${p.marker}${h(cb.label ? cb.label(c) : (ds.label ? ds.label + ': ' : '') + nf(v))}`; });
      if (cb.footer) out += `<br><b>${h(cb.footer(ps.map(p => ({ dataIndex: p.dataIndex }))))}</b>`; return out; };
    O = Object.assign(base, { legend: leg && dss.length > 1 ? leg : null, tooltip: Object.assign({ trigger: 'axis', axisPointer: { type: 'shadow', shadowStyle: { color: 'rgba(249,84,20,.08)' } }, formatter: fmtTip, confine: true }, tipBox),
      xAxis: horiz ? val : cat, yAxis: horiz ? Object.assign(cat, { inverse: true }) : val, series });
    if (!O.legend) O.grid.bottom = 6;
  }
  canvas.replaceWith(box); const ins = echarts.init(box, null, { renderer: 'canvas' }); ins.setOption(O);
  if (op.onClick) { ins.on('click', () => op.onClick()); ins.getZr().setCursorStyle && (box.style.cursor = 'pointer'); }
  const ro = new ResizeObserver(() => ins.resize()); ro.observe(box);
  const ch = { destroy() { ro.disconnect(); ins.dispose(); }, ins }; S.charts.push(ch); return ch;
}
/* comprovantes / anexos de registros */
async function subirAnexo(bucket, tabela, id, file, obraId) {
  let blob = file, ext = (file.name.split('.').pop() || 'bin').toLowerCase(), tipo = file.type || undefined;
  if (/^image\//.test(file.type) && !/gif|svg/.test(file.type)) {
    const u = await new Promise(ok => { const rd = new FileReader(); rd.onload = () => ok(rd.result); rd.readAsDataURL(file); });
    const im = await reduzImg(u, 1800); if (im) { blob = await (await fetch(im.url)).blob(); ext = 'jpg'; tipo = 'image/jpeg'; }
  }
  const cam = `${obraId || S.obra.id}/${tabela}/${id}_${Date.now()}.${ext}`;
  await q(sb.storage.from(bucket).upload(cam, blob, { upsert: true, contentType: tipo }));
  await q(sb.from(tabela).update({ anexo_caminho: cam, anexo_nome: file.name }).eq('id', id));
  return cam;
}
async function abrirAnexo(bucket, caminho, nome) {
  const u = await q(sb.storage.from(bucket).createSignedUrl(caminho, 600));
  const a = document.createElement('a'); a.href = u.signedUrl; a.target = '_blank'; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
}
/* traz a aba para a vista rolando só a faixa de abas (scrollIntoView rolava a página inteira até as abas ao abrir a tela) */
function abaVisivel(b, suave) {
  const tb = b.parentNode, l = b.offsetLeft, r = l + b.offsetWidth;
  const alvo = l < tb.scrollLeft ? l - 8 : r > tb.scrollLeft + tb.clientWidth ? r - tb.clientWidth + 8 : null;
  if (alvo !== null) tb.scrollTo({ left: Math.max(0, alvo), behavior: suave && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto' });
}
function abas(el, lista, ini) {
  el.innerHTML = `<div class="tabs" role="tablist">${lista.map((a, i) => `<button data-i="${i}" role="tab">${h(a.t)}</button>`).join('')}<i class="tabs-ind" aria-hidden="true"></i></div><div class="tabc"></div>`;
  const ind = $('.tabs-ind', el); let primeira = true;
  const marcar = b => { if (!b) return; if (primeira) { ind.style.transition = 'none'; } ind.style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth})`; if (primeira) { void ind.offsetWidth; ind.style.transition = ''; primeira = false; } abaVisivel(b); };
  const ir = async i => { S.nav++; $$('.tabs button', el).forEach(b => { b.classList.toggle('at', b.dataset.i == i); b.setAttribute('aria-selected', b.dataset.i == i); }); requestAnimationFrame(() => marcar($(`.tabs button[data-i="${i}"]`, el))); const c = $('.tabc', el); c.innerHTML = '<div class="vazio">Carregando…</div>'; try { await lista[i].f(c); } catch (e) { if (e && e.cancelado) return; erro(e); c.innerHTML = '<div class="vazio">Não foi possível carregar. <button class="lk" onclick="rotear()">Tentar de novo</button></div>'; } };
  const tb = $('.tabs', el);
  /* abas que não cabem: sombra na borda indica que há mais para rolar; a aba escolhida vem para a vista */
  const bordas = () => { tb.classList.toggle('mais-d', tb.scrollLeft + tb.clientWidth < tb.scrollWidth - 2); tb.classList.toggle('mais-e', tb.scrollLeft > 2); };
  tb.addEventListener('scroll', bordas, { passive: true }); requestAnimationFrame(bordas);
  tb.onclick = e => { const b = e.target.closest('button'); if (b) { ir(+b.dataset.i); abaVisivel(b, true); } };
  ir(ini || 0);
}
/* tabelas com rolagem horizontal alcançáveis pelo teclado (WCAG 2.1.1) */
new MutationObserver(() => $$('.tw:not([tabindex])').forEach(t => { if (t.scrollWidth > t.clientWidth + 1) { t.tabIndex = 0; t.setAttribute('role', 'region'); t.setAttribute('aria-label', 'Tabela (role para os lados)'); } })).observe(document.documentElement, { childList: true, subtree: true });
/* descrição da tela no celular: 2 linhas, toque para ver tudo */
document.addEventListener('click', e => { const p = e.target.closest('#pg > p.muted:first-child'); if (p) p.classList.toggle('aberta'); });

/* ---------- autenticação e estrutura ---------- */
/* ================= PÁGINA DE ENTRADA =================
   Prancha de projeto viário: eixo traçado com bordos e estacas, faixas diagonais da marca e carimbo.
   Movimento único por visita (coreografia em CSS); troca de modo só no formulário. */
const LOGIN_TXT = {
  entrar: { h: 'Entrar', p: 'Use o e-mail e a senha cadastrados pelo administrador.', bt: 'Entrar', ld: 'Entrando…' },
  senha: { h: 'Recuperar senha', p: 'Enviaremos um link para cadastrar uma nova senha.', bt: 'Enviar link', ld: 'Enviando…' },
  criar: { h: 'Criar conta', p: 'Depois de criar, o administrador libera as obras.', bt: 'Criar conta', ld: 'Criando…' }
};
function loginCampos(modo) {
  const t = LOGIN_TXT[modo];
  return `<h1>${t.h}</h1><p class="muted lsub">${t.p}</p>
  ${modo === 'criar' ? '<div><label for="ln">Nome completo</label><input id="ln" required autocomplete="name"></div>' : ''}
  <div><label for="le">E-mail</label><input id="le" type="email" required autocomplete="email" inputmode="email" spellcheck="false"></div>
  ${modo !== 'senha' ? `<div><label for="ls">Senha</label><input id="ls" type="password" required minlength="${modo === 'criar' ? 10 : 6}" autocomplete="${modo === 'criar' ? 'new-password' : 'current-password'}"${modo === 'criar' ? ' aria-describedby="lsd"' : ''}>${modo === 'criar' ? `<small id="lsd" class="muted">${SENHA_DICA}</small>` : ''}</div>` : ''}
  <button class="pri lbt"><span class="lbt-c">${t.bt}</span></button>
  <div class="lrod">${modo !== 'entrar' ? '<button type="button" class="lk" data-m="entrar">Voltar para entrar</button>' : '<span class="muted">Acesso cadastrado pelo administrador.</span><button type="button" class="lk" data-m="senha">Esqueci a senha</button>'}</div>
  <p class="lmsg" role="status" aria-live="polite"></p>`;
}
/* desenho do eixo: amostra a curva, gera bordos (normais) e marcações de estaca */
function plantaSvg() {
  const W = 1000, H = 720, NS = 'http://www.w3.org/2000/svg';
  const eixo = 'M -60 330 C 150 330 260 225 450 205 S 760 150 860 85 S 990 -5 1100 -25';
  const tmp = document.createElementNS(NS, 'svg'); tmp.setAttribute('width', 0); tmp.setAttribute('height', 0); tmp.style.position = 'absolute';
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', eixo); tmp.appendChild(p); document.body.appendChild(tmp);
  const L = p.getTotalLength(), pt = s => p.getPointAtLength(Math.max(0, Math.min(L, s)));
  const nrm = s => { const a = pt(s - 1), b = pt(s + 1), dx = b.x - a.x, dy = b.y - a.y, m = Math.hypot(dx, dy) || 1; return [-dy / m, dx / m]; };
  const pts = off => { const r = []; for (let s = 0; s <= L; s += 8) { const q = pt(s), [nx, ny] = nrm(s); r.push([(q.x + nx * off).toFixed(1), (q.y + ny * off).toFixed(1)]); } return r; };
  const linha = a => a.map((q, i) => `${i ? 'L' : 'M'}${q[0]} ${q[1]}`).join('');
  const bordo = off => linha(pts(off));
  let ticks = '', rotulos = ''; const passo = 46, ini = 110;
  for (let s = ini, k = 0; s < L - 40; s += passo, k++) {
    const q = pt(s), [nx, ny] = nrm(s), g = k % 5 === 0 ? 30 : 18;
    ticks += `M${(q.x - nx * g).toFixed(1)} ${(q.y - ny * g).toFixed(1)}L${(q.x + nx * g).toFixed(1)} ${(q.y + ny * g).toFixed(1)}`;
    if (k % 5 === 0 && q.x > 60 && q.x < W - 60 && q.y > 50) rotulos += `<text x="${(q.x + nx * 44).toFixed(0)}" y="${(q.y + ny * 44 + 4).toFixed(0)}">${k}+00</text>`;
  }
  tmp.remove();
  return `<svg class="pl-svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <path class="pl-faixa" d="${linha([...pts(-34), ...pts(34).reverse()])}Z"/>
    <path class="pl-bordo" d="${bordo(-34)}"/><path class="pl-bordo" d="${bordo(34)}"/>
    <path class="pl-off" d="${bordo(-58)}"/><path class="pl-off" d="${bordo(58)}"/>
    <path class="pl-eixo" d="${eixo}"/><path class="pl-tick" d="${ticks}"/><g class="pl-rot">${rotulos}</g></svg>`;
}
function telaLogin(modo = 'entrar') {
  document.body.className = '';
  const ja = $('.login.entrada');
  if (ja) return loginTrocar(modo);
  const hj = new Date().toLocaleDateString('pt-BR');
  $('#app').innerHTML = `<div class="login entrada">
  <section class="prancha" aria-label="NIEMAIA – Gestão de Obras">
    <div class="pl-grade" aria-hidden="true"></div>
    <div class="pl-desenho">${plantaSvg()}</div>
    <div class="pl-canto pl-c1" aria-hidden="true"><i></i><b></b></div><div class="pl-canto pl-c2" aria-hidden="true"><i></i><b></b></div>
    <div class="pl-topo"><span>NIEMAIA</span><span>Gestão de obras</span></div>
    <div class="pl-txt"><h2>Do canteiro<br>à medição.</h2><p>Diário de obra, produção, equipamentos, custos e medição das obras da NIEMAIA em Sousa/PB, no mesmo padrão no escritório e no celular.</p></div>
    <dl class="pl-carimbo"><div><dt>Empresa</dt><dd>NIEMAIA Construções</dd></div><div><dt>Local</dt><dd>Sousa · PB</dd></div><div class="w"><dt>Obras</dt><dd>RUAS · ALÇA · POLO</dd></div><div><dt>Data</dt><dd>${hj}</dd></div><div><dt>Folha</dt><dd>01/01</dd></div></dl>
  </section>
  <div class="frm"><form class="box" novalidate><img class="logo" src="${logoTema()}" alt="NIEMAIA Serviços e Equipamentos"><div class="lcorpo">${loginCampos(modo)}</div></form>
  <p class="lcopy">NIEMAIA Construções Ltda · Sousa/PB</p></div></div>`;
  loginLigar(modo); loginParalaxe();
}
/* troca Entrar ↔ Recuperar senha só no formulário: crossfade curto com blur para disfarçar a troca */
async function loginTrocar(modo) {
  const c = $('.login .lcorpo'); if (!c) return;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reduz && c.animate) await c.animate([{ opacity: 1, filter: 'blur(0)' }, { opacity: 0, filter: 'blur(2px)' }], { duration: 120, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }).finished.catch(() => {});
  c.innerHTML = loginCampos(modo); loginLigar(modo);
  if (c.animate) c.animate(reduz ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, filter: 'blur(2px)', transform: 'translateY(4px)' }, { opacity: 1, filter: 'blur(0)', transform: 'none' }], { duration: 180, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' });
  const f = $('#le'); if (f) f.focus({ preventScroll: true });
}
function loginLigar(modo) {
  $$('.login [data-m]').forEach(b => b.onclick = () => telaLogin(b.dataset.m));
  const form = $('.login form'), bt = $('.login .lbt'), m = $('.login .lmsg'), t = LOGIN_TXT[modo];
  const aviso = (txt, tipo) => { m.textContent = txt; m.className = 'lmsg ' + (tipo || ''); m.classList.remove('vis'); void m.offsetWidth; m.classList.add('vis');
    if (tipo === 'erro' && !matchMedia('(prefers-reduced-motion: reduce)').matches && form.animate) form.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-6px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' }); };
  form.onsubmit = async ev => {
    ev.preventDefault(); if (bt.disabled) return;
    const e = $('#le').value.trim(), s = $('#ls') && $('#ls').value;
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) { $('#le').focus(); return aviso('Informe um e-mail válido.', 'erro'); }
    if (modo !== 'senha' && (!s || s.length < 6)) { $('#ls').focus(); return aviso('A senha tem pelo menos 6 caracteres.', 'erro'); }
    if (modo === 'criar') { const er = await validarSenha(s); if (er) { $('#ls').focus(); return aviso(er, 'erro'); } }
    bt.disabled = true; bt.classList.add('carregando'); bt.setAttribute('aria-busy', 'true'); $('.lbt-c', bt).textContent = t.ld; m.textContent = '';
    try {
      if (modo === 'entrar') { await q(sb.auth.signInWithPassword({ email: e, password: s })); await iniciar(); return; }
      if (modo === 'criar') { const r = await q(sb.auth.signUp({ email: e, password: s, options: { data: { nome: $('#ln').value.trim() }, emailRedirectTo: location.href.split('#')[0] } })); if (r.session) { await iniciar(); return; } aviso('Conta criada. Confirme pelo link enviado ao seu e-mail e depois entre.', 'ok'); }
      else { await q(sb.auth.resetPasswordForEmail(e, { redirectTo: location.href.split('#')[0] })); aviso('Link enviado. Abra o e-mail para cadastrar a nova senha.', 'ok'); }
    } catch (x) {
      const msg = String(x && x.message || x);
      aviso(msg === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : msg === 'Email not confirmed' ? 'Confirme o e-mail pelo link recebido antes de entrar.' : /fetch|network|Failed/i.test(msg) ? 'Sem conexão com o servidor. Verifique a internet e tente de novo.' : /rate|too many/i.test(msg) ? 'Muitas tentativas. Aguarde um minuto e tente de novo.' : msg, 'erro');
    }
    if (bt.isConnected) { bt.disabled = false; bt.classList.remove('carregando'); bt.removeAttribute('aria-busy'); $('.lbt-c', bt).textContent = t.bt; }
  };
}
/* paralaxe decorativa da prancha: segue o mouse com amortecimento (só mouse e sem "reduzir movimento") */
function loginParalaxe() {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const pr = $('.login .prancha'), d = $('.login .pl-desenho'), g = $('.login .pl-grade'); if (!pr || !d) return;
  let alvo = [0, 0], atual = [0, 0], raf = 0;
  const passo = () => {
    atual = atual.map((v, i) => v + (alvo[i] - v) * 0.08);
    d.style.transform = `translate3d(${atual[0] * 14}px, ${atual[1] * 10}px, 0)`; g.style.transform = `translate3d(${atual[0] * 5}px, ${atual[1] * 4}px, 0)`;
    raf = Math.abs(alvo[0] - atual[0]) + Math.abs(alvo[1] - atual[1]) > 0.002 ? requestAnimationFrame(passo) : 0;
  };
  const mover = e => { if (!pr.isConnected) return window.removeEventListener('pointermove', mover); const r = pr.getBoundingClientRect(); alvo = [Math.max(-1, Math.min(1, (e.clientX - r.left) / r.width * 2 - 1)), Math.max(-1, Math.min(1, (e.clientY - r.top) / r.height * 2 - 1))]; if (!raf) raf = requestAnimationFrame(passo); };
  window.addEventListener('pointermove', mover, { passive: true });
}
/* política de senha (plano gratuito do Supabase não checa senha vazada): mínimo 10 caracteres com letras e números
   e consulta à base pública Have I Been Pwned por k-anonimato — só os 5 primeiros caracteres do SHA-1 saem do aparelho */
const SENHA_DICA = 'Mínimo de 10 caracteres, com letras e números. Senhas que já vazaram na internet são recusadas.';
async function senhaVazada(s) {
  try {
    const hx = [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch('https://api.pwnedpasswords.com/range/' + hx.slice(0, 5), { headers: { 'Add-Padding': 'true' }, signal: ctl.signal }); clearTimeout(t);
    if (!r.ok) return 0;
    const linha = (await r.text()).split('\n').find(l => l.slice(0, 35) === hx.slice(5));
    return linha ? parseInt(linha.split(':')[1], 10) || 0 : 0;
  } catch (e) { return 0; }   /* sem conexão com a base: não bloqueia; as regras de tamanho continuam valendo */
}
async function validarSenha(s) {
  if (!s || s.length < 10) return 'A senha precisa ter pelo menos 10 caracteres.';
  if (!/[A-Za-zÀ-ÿ]/.test(s) || !/\d/.test(s)) return 'Use letras e números na senha.';
  const n = await senhaVazada(s);
  if (n > 0) return `Esta senha já apareceu em ${n.toLocaleString('pt-BR')} vazamentos na internet. Escolha outra.`;
  return null;
}
function trocarSenha() {
  modal('Cadastrar nova senha', `<div><label for="ns">Nova senha</label><input id="ns" type="password" minlength="10" autocomplete="new-password" aria-describedby="nsd"><small id="nsd" class="muted">${SENHA_DICA}</small></div>`, [{ t: 'Salvar', c: 'pri', f: async o => { const v = $('#ns', o).value, er = await validarSenha(v); if (er) { toast(er, 'erro'); $('#ns', o).focus(); return false; } await q(sb.auth.updateUser({ password: v })); toast('Senha alterada', 'ok'); } }]);
}
const MODS = [
  { id: 'painel', t: 'Painel', g: 'Visão geral', i: 'layout-dashboard', p: null, f: () => pgPainel },
  { id: 'obras', t: 'Obras e documentos', g: 'Visão geral', i: 'building', p: null, f: () => pgObras },
  { id: 'rdo', t: 'Diário de Obra (RDO)', g: 'Campo', i: 'notebook', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'fiscal'], f: () => pgRdo },
  { id: 'producaomes', t: 'Produção mensal', g: 'Campo', i: 'chart-bar', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'fiscal'], f: () => pgProdMes },
  { id: 'producao', t: 'Produção CBUQ', g: 'Campo', i: 'road', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'fiscal'], f: () => pgProducao },
  { id: 'equipamentos', t: 'Equipamentos', g: 'Campo', i: 'bulldozer', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'almoxarife'], f: () => pgEquip },
  { id: 'apoio', t: 'Alimentação e alojamento', g: 'Campo', i: 'tools-kitchen-2', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'almoxarife'], f: () => pgApoio },
  { id: 'maodeobra', t: 'Mão de obra', g: 'Campo', i: 'users-group', p: ['admin', 'gestor', 'auxiliar', 'apontador'], f: () => pgMaoObra },
  { id: 'orcamento', t: 'Orçamento', g: 'Contrato', i: 'file-dollar', p: null, f: () => pgOrcamento },
  { id: 'planejamento', t: 'Planejamento', g: 'Contrato', i: 'calendar-stats', p: null, f: () => pgPlanejamento },
  { id: 'medicao', t: 'Medição', g: 'Contrato', i: 'ruler-measure', p: ['admin', 'gestor', 'auxiliar', 'fiscal'], f: () => pgMedicao },
  { id: 'custos', t: 'Custos', g: 'Gestão', i: 'coin', p: PODE.custos, f: () => pgCustos },
  { id: 'suprimentos', t: 'Suprimentos', g: 'Gestão', i: 'package', p: ['admin', 'gestor', 'auxiliar', 'apontador', 'almoxarife'], f: () => pgSupr },
  { id: 'relatorios', t: 'Relatórios', g: 'Gestão', i: 'file-export', p: null, f: () => pgRelatorios },
  { id: 'pendinfo', t: 'Informações pendentes', g: 'Gestão', i: 'list-check', p: ['admin', 'gestor', 'auxiliar'], f: () => pgInfoPend },
  { id: 'usuarios', t: 'Usuários e acesso', g: 'Gestão', i: 'shield-lock', p: ['admin'], f: () => pgUsuarios }
];
/* modo GERAL (todas as obras): escolhido no seletor de obras, rota #geral; não aparece entre os módulos da obra */
const MOD_GERAL = { id: 'geral', t: 'Visão geral das obras', g: 'Todas as obras', i: 'building-community', p: null, f: () => pgGeral };
/* centro de custo (ex.: USINA): fica fora da visão GERAL e do resultado das obras */
const ehCC = o => !!o && (o.codigo === 'USINA' || /^CC[-_ ]/i.test(o.codigo || ''));
const obrasReais = () => S.obras.filter(o => !ehCC(o));
const temGeral = () => obrasReais().length > 1;
const SUBT = { apoio: 'Refeições do dia por colaborador, fechamento do mês, contratos de alimentação e alojamentos', geral: 'Resultados, planejamento e valores de todas as obras lado a lado', painel: 'Avanço, contrato, produção e alertas da obra',obras: 'Ficha, pendências, documentos SEPLAN, aditivos e certidões', rdo: 'Registro diário: clima, efetivo, equipamentos, serviços, ocorrências e fotos', producaomes: 'Memória de cálculo diária e quadro de produção do mês por item', producao: 'Massa aplicada × tickets da usina e taxa de ligante', equipamentos: 'Frota, abastecimento, manutenções e horas', maodeobra: 'Efetivo, ASO, EPI e histograma', orcamento: 'Itens contratados, executado, medido e saldo', planejamento: 'EAP, cronograma e histograma previsto', medicao: 'Boletim, memória de cálculo e checklist da fiscalização', custos: 'Custo real, alimentação, alojamento e transporte, com comprovantes', pendinfo: 'O que falta no sistema e a quem pedir', suprimentos: 'Estoque, pedidos e entradas no canteiro', relatorios: 'Documentos no padrão NIEMAIA para a fiscalização e a diretoria', usuarios: 'Perfis, acesso por obra e registro de alterações' };

async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return telaLogin();
  S.user = session.user;
  S.me = await q(sb.from('perfis').select('*').eq('id', S.user.id).single());
  if (!S.me.ativo) { $('#app').innerHTML = `<div class="login"><div class="simples" style="grid-column:1/-1"><div class="card" style="max-width:420px"><img class="logo" src="${logoTema()}" alt="" style="width:120px"><h2>Acesso bloqueado</h2><p>Fale com o administrador do sistema.</p><button class="sair">Sair</button></div></div></div>`; $('.sair').onclick = () => sb.auth.signOut(); return; }
  S.obras = await q(sb.from('obras').select('*').order('codigo'));
  if (!S.obras.length) { $('#app').innerHTML = `<div class="login"><div class="simples" style="grid-column:1/-1"><div class="card" style="max-width:440px"><img class="logo" src="${logoTema()}" alt="" style="width:120px"><h2>Nenhuma obra liberada</h2><p><b>${h(S.me.nome)}</b>, sua conta está ativa. Peça ao administrador para liberar seu acesso em "Usuários e acesso".</p><button class="sair">Sair</button></div></div></div>`; $('.sair').onclick = () => sb.auth.signOut(); return; }
  let ult = null; try { ult = localStorage.getItem('niemaia_obra'); } catch (e) { }
  await trocarObra((S.obras.find(o => o.id === ult) || S.obras[0]).id, true);
  /* ao entrar sem endereço de tela: abre direto na visão geral (gráficos das obras) */
  if (temGeral() && !location.hash.slice(1)) history.replaceState(null, '', '#geral');
  S.geral = temGeral() && location.hash === '#geral';
  estrutura();
  window.addEventListener('hashchange', rotear);
  rotear();
  sincronizarPendentes();
  preCarregarLibs();
}
async function trocarObra(id, sem) {
  if (id === 'geral') { if (location.hash === '#geral') rotear(); else location.hash = '#geral'; return; }
  S.obra = S.obras.find(o => o.id === id); S.ref = {};
  try { localStorage.setItem('niemaia_obra', id); } catch (e) { }
  S.perfil = await q(sb.rpc('perfil_obra', { p_obra: id }));
  if (!sem) { if (S.geral) { location.hash = '#painel'; return; } estrutura(); rotear(); }
}
function estrutura() {
  const mods = S.geral ? [MOD_GERAL] : MODS.filter(m => !m.p || m.p.includes(S.perfil));
  const grupos = [...new Set(mods.map(m => m.g))];
  const ini = (S.me.nome || S.me.email || '?').split(' ').filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase();
  $('#app').innerHTML = `<div class="app"><aside class="side"><div class="side-canto" aria-hidden="true"><b></b></div><div class="marca"><img src="${LOGO_ESC}" alt="NIEMAIA Serviços e Equipamentos"><small>Gestão de obras</small></div>
  <nav aria-label="Módulos">${grupos.map(g => `<div class="grp">${h(g)}</div>` + mods.filter(m => m.g === g).map(m => `<a href="#${m.id}" data-id="${m.id}" title="${h(m.t)}"><i class="ti ti-${m.i}" aria-hidden="true"></i><span>${h(m.t)}</span></a>`).join('')).join('')}${S.geral ? (() => { const lk = (o, i) => `<a href="#painel" data-obra="${o.id}" title="${h(o.codigo)} – ${h(o.nome)}"><i class="ti ti-${i}" aria-hidden="true"></i><span>${h(o.codigo)} – ${h(o.nome)}</span></a>`, cc = S.obras.filter(ehCC);
    return `<div class="grp">Abrir obra</div>${obrasReais().map(o => lk(o, 'building')).join('')}${cc.length ? `<div class="grp">Centros de custo</div>${cc.map(o => lk(o, 'building-factory-2')).join('')}` : ''}`; })() : ''}</nav>
  <div class="rod"><div class="rod-acoes"><button class="rTema"><i class="ti ti-contrast-2" aria-hidden="true"></i>Tema claro/escuro</button><button class="rSenha"><i class="ti ti-key" aria-hidden="true"></i>Alterar senha</button></div>NIEMAIA Construções · Sousa/PB</div></aside>
  <div class="main"><header class="top"><button class="menu-btn ic" aria-label="Recolher ou abrir o menu" title="Menu"><i class="ti ti-layout-sidebar" aria-hidden="true"></i></button>
  <div class="obra"><span class="cod">${h(S.geral ? 'GERAL' : S.obra.codigo)}</span><select id="selObra" aria-label="Obra">${temGeral() ? `<option value="geral" ${S.geral ? 'selected' : ''}>GERAL – Todas as obras</option>` : ''}${(() => { const op = o => `<option value="${o.id}" ${!S.geral && o.id === S.obra.id ? 'selected' : ''}>${h(o.codigo)} – ${h(o.nome)}</option>`, cc = S.obras.filter(ehCC);
    return cc.length ? `<optgroup label="Obras">${obrasReais().map(op).join('')}</optgroup><optgroup label="Centros de custo">${cc.map(op).join('')}</optgroup>` : S.obras.map(op).join(''); })()}</select>${S.geral ? '' : ehCC(S.obra) ? `<span class="st"><span class="badge b-az">Centro de custo</span></span>` : `<span class="st">${badge(S.obra.status, L.status_obra)}</span>`}</div>
  <span class="sp"></span><div class="user"><div class="av">${h(ini)}</div><div class="nm">${h(S.me.nome || S.me.email)}<small>${h(L.perfil[S.perfil] || '')}</small></div></div>
  <button id="btTema" class="ic"></button><button id="btSenha" class="ic" title="Alterar senha" aria-label="Alterar senha"><i class="ti ti-key" aria-hidden="true"></i></button><button id="btSair" title="Sair"><i class="ti ti-logout"></i>Sair</button></header>
  <div id="pend"></div><main class="cont" id="cont"></main></div><div class="scrim"></div>
  <nav class="bnav" aria-label="Atalhos">${['painel', 'rdo', 'producaomes', 'equipamentos', 'custos', 'pendinfo', 'orcamento', 'medicao'].map(id => mods.find(m => m.id === id)).filter(Boolean).slice(0, 4).map(m => `<a href="#${m.id}" data-id="${m.id}"><i class="ti ti-${m.i}"></i>${h({ painel: 'Painel', rdo: 'RDO', producaomes: 'Produção', equipamentos: 'Equipam.', custos: 'Custos', pendinfo: 'Pendências', orcamento: 'Orçamento', medicao: 'Medição' }[m.id])}</a>`).join('')}<button class="bmenu" aria-label="Todos os módulos"><i class="ti ti-menu-2"></i>Menu</button></nav></div>`;
  $('#selObra').onchange = e => trocarObra(e.target.value).catch(erro);
  $('#btSair').onclick = () => sb.auth.signOut();
  $('#btSenha').onclick = trocarSenha;
  const celular = () => matchMedia('(max-width:900px)').matches;
  try { if (localStorage.getItem('niemaia_menu') === 'mini') $('.app').classList.add('mini'); } catch (e) { }
  $('.menu-btn').onclick = () => { if (celular()) return $('.side').classList.toggle('on'); const mini = $('.app').classList.toggle('mini'); try { localStorage.setItem('niemaia_menu', mini ? 'mini' : ''); } catch (e) { } };
  aplicarTema(temaAtual());
  $('.rSenha').onclick = trocarSenha; $('.rTema').onclick = () => $('#btTema').click();
  $('#btTema').onclick = () => { const novo = document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro'; try { localStorage.setItem('niemaia_tema', novo); } catch (e) { } aplicarTema(novo); if (S.charts.length) rotear(); };
  $('.side').onclick = e => { const a = e.target.closest('a'); if (!a) return; $('.side').classList.remove('on'); if (a.dataset.obra) { e.preventDefault(); trocarObra(a.dataset.obra).catch(erro); } };
  $('.scrim').onclick = () => $('.side').classList.remove('on');
  $('.bmenu').onclick = () => $('.side').classList.add('on');
  mostrarPendentes();
}
async function rotear() {
  const id = (location.hash || '#painel').slice(1).split('-')[0];
  const geral = id === 'geral' && temGeral();   /* o modo (GERAL ou obra) segue a rota: links e voltar do navegador funcionam */
  if (geral !== !!S.geral) { S.geral = geral; estrutura(); }
  let m = geral ? MOD_GERAL : MODS.find(x => x.id === id && (!x.p || x.p.includes(S.perfil)));
  if (!m) m = MODS[0];
  S.rota = m.id;
  $$('.side a, .bnav a').forEach(a => a.classList.toggle('at', a.dataset.id === m.id)); window.scrollTo(0, 0);
  S.charts.forEach(c => c.destroy()); S.charts = [];
  const cont = $('#cont'); cont.innerHTML = `<div class="pghead"><div class="t"><span class="eyebrow">${h(geral ? 'GERAL' : S.obra.codigo)} <i></i> ${h(m.g || '')}</span><h1>${h(m.t)}</h1><p>${h(SUBT[m.id] || '')}</p></div></div><div id="pg"><div class="vazio">Carregando…</div></div>`;
  const el = $('#pg');
  S.nav++;
  try { await m.f()(el); } catch (e) { if (e && e.cancelado) return; erro(e); el.innerHTML = '<div class="vazio">Não foi possível carregar este módulo. <button class="lk" onclick="rotear()">Tentar de novo</button></div>'; }
}

/* ---------- RDO offline ---------- */
function pendentes() { try { return JSON.parse(localStorage.getItem('niemaia_rdo_pend') || '[]'); } catch (e) { return []; } }
function setPendentes(a) { try { localStorage.setItem('niemaia_rdo_pend', JSON.stringify(a)); } catch (e) { } mostrarPendentes(); }
function mostrarPendentes() {
  const p = pendentes(), el = $('#pend'); if (!el) return;
  el.innerHTML = p.length ? `<div class="pend" style="margin:14px 28px 0">${p.length} RDO(s) salvos sem conexão neste aparelho (${p.map(x => x.obra_codigo + ' ' + dt(x.rdo.data)).join(', ')}).<button class="pri" id="btSync">Sincronizar agora</button></div>` : '';
  if (p.length) $('#btSync').onclick = sincronizarPendentes;
}
async function sincronizarPendentes() {
  const p = pendentes(); if (!p.length || !navigator.onLine) return;
  const resto = [];
  for (const x of p) { try { await salvarRdoPayload(x); toast(`RDO ${x.obra_codigo} ${dt(x.rdo.data)} sincronizado`, 'ok'); } catch (e) { if (String(e.message).includes('fetch')) resto.push(x); else { erro(e); resto.push(x); } } }
  setPendentes(resto);
}
window.addEventListener('online', sincronizarPendentes);
async function salvarRdoPayload(p) {
  let id = p.rdo.id; const dados = { ...p.rdo }; delete dados.id;
  if (id) await q(sb.from('rdo').update(dados).eq('id', id));
  else { const r = await q(sb.from('rdo').insert(dados).select('id').single()); id = r.id; }
  for (const [t, arr] of [['rdo_servicos', p.servicos], ['rdo_efetivo', p.efetivo], ['rdo_equipamentos', p.equips]]) {
    await q(sb.from(t).delete().eq('rdo_id', id));
    if (arr.length) await q(sb.from(t).insert(arr.map(x => ({ ...x, rdo_id: id, obra_id: dados.obra_id }))));
  }
  return id;
}

sb.auth.onAuthStateChange((ev) => { if (ev === 'SIGNED_OUT') { S.user = null; telaLogin(); } if (ev === 'PASSWORD_RECOVERY') setTimeout(trocarSenha, 300); });
document.addEventListener('DOMContentLoaded', () => { if (!$('#toast')) document.body.insertAdjacentHTML('beforeend', '<div id="toast"></div>'); iniciar().catch(e => { erro(e); telaLogin(); }); });
