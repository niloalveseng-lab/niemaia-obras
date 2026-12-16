/* ================= CONTRATOS, MEDIÇÃO DE EQUIPAMENTOS, DIESEL, ALIMENTAÇÃO E ALOJAMENTO =================
   Fonte única: contratos (equipamento, alimentação, alojamento, serviço), equip_medicoes, diesel_entradas,
   refeicoes e refeicoes_extras. Tudo auditado no banco (quem lançou), visível de forma discreta a admin/gestor. */
const EMPRESA = { razao: 'NIEMAIA CONSTRUÇÕES LTDA', cnpj: '[a preencher]', endereco: '[a preencher]', cidade: 'Sousa/PB', representante: '[a preencher]' };
Object.assign(L, {
  tipo_contrato: { equipamento: 'Locação de equipamento', alimentacao: 'Fornecimento de alimentação', alojamento: 'Locação de imóvel (alojamento)', servico: 'Prestação de serviço' },
  status_contrato: { rascunho: 'Rascunho', vigente: 'Vigente', suspenso: 'Suspenso', encerrado: 'Encerrado' },
  modalidade: { hora: 'Por hora', dia: 'Por dia', mes: 'Mensal', producao: 'Por produção (viagem/m³)', refeicao: 'Por refeição', diaria: 'Por diária', global: 'Preço global' },
  resp: { contratante: 'NIEMAIA (contratante)', contratado: 'Contratado' },
  status_medeq: { rascunho: 'Rascunho', conferida: 'Conferida', aprovada: 'Aprovada', paga: 'Paga' }
});
Object.assign(COR, { vigente: 'b-ok', encerrado: '', suspenso: 'b-av', conferida: 'b-az', paga: 'b-ok' });

/* ---------- rastreio discreto: quem lançou / alterou (auditoria só é legível por admin e gestor) ---------- */
let _nomes = null;
async function nomesPerfis() { if (!_nomes) _nomes = Object.fromEntries((await q(sb.from('perfis').select('id,nome')).catch(() => [])).map(p => [p.id, p.nome])); return _nomes; }
async function rastro(box, tabela, id) {
  if (!box || !id || !['admin', 'gestor'].includes(S.perfil)) return;
  try {
    const a = await q(sb.from('auditoria').select('acao,usuario,em').eq('tabela', tabela).eq('registro_id', String(id)).order('em').limit(200));
    if (!a.length) return;
    const nm = await nomesPerfis(), f = x => `${h(nm[x.usuario] || 'sistema')} em ${new Date(x.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}`;
    const ins = a.find(x => x.acao === 'INSERT'), ult = a.filter(x => x.acao === 'UPDATE').pop();
    box.insertAdjacentHTML('beforeend', `<p class="rastro wf">${ins ? 'Lançado por ' + f(ins) : ''}${ult ? `${ins ? ' · ' : ''}alterado por ${f(ult)}${a.filter(x => x.acao === 'UPDATE').length > 1 ? ` (${a.filter(x => x.acao === 'UPDATE').length} alterações)` : ''}` : ''}</p>`);
  } catch (e) { /* sem permissão: não mostra nada */ }
}

/* ---------- contratos ---------- */
function camposContrato(tipo) {
  const eq = tipo === 'equipamento', al = tipo === 'alimentacao', aj = tipo === 'alojamento';
  return [
    { k: 'numero', l: 'Nº do contrato' }, { k: 'status', l: 'Situação', t: 'sel', o: L.status_contrato, req: true, def: 'vigente', badge: true },
    ...(eq ? [{ k: 'equipamento_id', l: 'Equipamento', t: 'ref', ref: 'equip', w: 'w2' }] : []),
    { k: 'contratado', l: aj ? 'Locador (proprietário)' : 'Contratado (razão social / nome)', req: true, w: 'w2' },
    { k: 'documento', l: 'CNPJ / CPF', formOnly: true }, { k: 'representante', l: 'Representante legal', formOnly: true },
    { k: 'endereco', l: 'Endereço do contratado', formOnly: true, w: 'w2' }, { k: 'telefone', l: 'Telefone', formOnly: true }, { k: 'email', l: 'E-mail', t: 'email', formOnly: true },
    { k: 'objeto', l: 'Objeto', t: 'area', w: 'wf', formOnly: true, dica: eq ? 'Ex.: locação de caminhão-pipa 10.000 l com motorista, para a obra.' : al ? 'Ex.: fornecimento de café da manhã, almoço e jantar às equipes da obra.' : aj ? 'Ex.: locação de casa para alojamento de até 10 colaboradores.' : '' },
    ...(aj ? [{ k: 'endereco_imovel', l: 'Endereço do imóvel', w: 'w2' }, { k: 'vagas', l: 'Vagas', t: 'num', d: 0 }] : []),
    ...(al ? [{ k: 'valor_cafe', l: 'Café (R$)', t: 'money' }, { k: 'valor_almoco', l: 'Almoço (R$)', t: 'money' }, { k: 'valor_jantar', l: 'Jantar (R$)', t: 'money' }] : []),
    ...(!al ? [{ k: 'modalidade', l: 'Modalidade de preço', t: 'sel', o: L.modalidade, def: eq ? 'hora' : aj ? 'mes' : 'global' },
      { k: 'valor_unitario', l: 'Valor unitário (R$)', t: 'money', dica: 'Por hora, dia, viagem ou diária, conforme a modalidade' }, { k: 'unidade', l: 'Unidade', list: ['h', 'dia', 'mês', 'viagem', 'm³', 'diária'] },
      { k: 'valor_mensal', l: 'Valor mensal (R$)', t: 'money' }] : []),
    ...(eq ? [{ k: 'franquia', l: 'Franquia mínima (h/mês)', t: 'num', d: 1, formOnly: true }, { k: 'combustivel_por', l: 'Combustível por conta de', t: 'sel', o: L.resp, formOnly: true },
      { k: 'operador_por', l: 'Operador/motorista por conta de', t: 'sel', o: L.resp, formOnly: true }, { k: 'manutencao_por', l: 'Manutenção por conta de', t: 'sel', o: L.resp, formOnly: true }] : []),
    { k: 'valor_global', l: 'Valor global estimado (R$)', t: 'money', formOnly: !(['servico'].includes(tipo)) },
    { k: 'inicio', l: 'Início', t: 'date' }, { k: 'fim', l: 'Término', t: 'date' },
    { k: 'forma_pagamento', l: 'Forma de pagamento', formOnly: true, list: ['PIX', 'Transferência', 'Boleto', 'Depósito'] }, { k: 'prazo_pagamento', l: 'Prazo de pagamento', formOnly: true, list: ['Mensal, até o 10º dia útil após a medição', 'Quinzenal', 'Semanal', 'À vista'] },
    { k: 'dados_bancarios', l: 'Dados bancários / chave PIX', formOnly: true, w: 'w2' }, { k: 'foro', l: 'Foro', formOnly: true, def: 'Sousa/PB' },
    { k: 'clausulas', l: 'Condições específicas (entram no PDF)', t: 'area', w: 'wf', formOnly: true }, { k: 'observacao', l: 'Observação interna (não sai no PDF)', t: 'area', w: 'wf', formOnly: true },
    { k: 'ax', l: 'Original', listOnly: true, html: true, noExp: true, v: r => r.anexo_caminho ? '<span class="badge b-ok"><i class="ti ti-paperclip"></i>Anexado</span>' : '<span class="badge b-av">Falta</span>' }
  ];
}
function contratosTab(c, tipo, extra = {}) {
  const ehEq = tipo === 'equipamento';
  return crud(c, { table: 'contratos', title: 'Contratos – ' + L.tipo_contrato[tipo].toLowerCase(), doc: 'CONTRATOS_' + tipo.toUpperCase(), order: 'inicio', asc: false, write: 'planejar', paisagem: true,
    anexo: { bucket: 'comprovantes', rotulo: 'Contrato original assinado (PDF ou foto)' }, novo: 'Novo contrato',
    load: () => q(sb.from('contratos').select('*').eq('obra_id', S.obra.id).eq('tipo', tipo).order('inicio', { ascending: false })),
    intro: (ehEq ? 'Um contrato por equipamento locado ou de terceiro. A medição usa o preço, a franquia e quem paga o combustível. ' : '') + 'Preencha os dados do contratado para gerar o PDF padronizado e anexe o contrato original assinado. Clique na linha para abrir; o botão "PDF do contrato" fica no rodapé do formulário.',
    antesSalvar: v => { v.tipo = tipo; if (v.fim && v.inicio && v.fim < v.inicio) throw new Error('O término não pode ser antes do início.'); },
    cols: camposContrato(tipo),
    abrir: (r, rec) => abrirContrato(tipo, r, rec), ...extra });
}
async function abrirContrato(tipo, r, depois) {
  const cfg = { table: 'contratos', title: L.tipo_contrato[tipo], cols: camposContrato(tipo), anexo: { bucket: 'comprovantes', rotulo: 'Contrato original assinado (PDF ou foto)' },
    antesSalvar: v => { v.tipo = tipo; } };
  await formCrud(cfg, r, depois, pode('planejar'));
  const mdl = $$('.mdl').pop();
  if (r && mdl) {   /* botão do PDF padronizado no rodapé do formulário (usa os dados salvos) */
    const b = document.createElement('button'); b.type = 'button'; b.innerHTML = '<i class="ti ti-file-type-pdf" aria-hidden="true"></i> PDF do contrato';
    b.onclick = () => { try { contratoPdf(r); } catch (e) { erro(e); } };
    $('.acts', mdl).prepend(b);
  }
}
/* PDF padronizado do contrato: cabeçalho NIEMAIA, partes, cláusulas montadas com os campos, assinaturas */
function contratoPdf(r) {
  if (!LIB_OK.pdf()) { toast('Preparando o PDF…'); return libs('pdf').then(() => contratoPdf(r)).catch(erro); }
  const tit = `Contrato de ${L.tipo_contrato[r.tipo].toLowerCase()}${r.numero ? ' nº ' + r.numero : ''}`;
  const P = pdfNovo(tit, false), F = v => (v === null || v === undefined || v === '') ? '[a preencher]' : v;
  const val = (v, u) => v ? `${brl(v)}${u ? ' por ' + u : ''}` : '[a preencher]';
  let n = 0; const cl = (t, corpo) => { n++; P.texto(`CLÁUSULA ${n}ª – ${t}`, { b: true, s: 10, dep: 0.8 }); (Array.isArray(corpo) ? corpo : [corpo]).filter(Boolean).forEach(x => P.texto(x, { s: 9.5, dep: 1.2 })); P.y += 1.5; };
  P.texto(tit.toUpperCase(), { b: true, s: 12, dep: 3 });
  P.texto(`CONTRATANTE: ${EMPRESA.razao}, CNPJ ${EMPRESA.cnpj}, com sede em ${EMPRESA.endereco}, ${EMPRESA.cidade}, neste ato representada por ${EMPRESA.representante}.`, { s: 9.5 });
  P.texto(`CONTRATADO: ${F(r.contratado)}, CPF/CNPJ ${F(r.documento)}, com endereço em ${F(r.endereco)}${r.representante ? ', neste ato representado por ' + r.representante : ''}${r.telefone ? ', telefone ' + r.telefone : ''}${r.email ? ', e-mail ' + r.email : ''}.`, { s: 9.5, dep: 3 });
  P.texto('As partes acima celebram o presente contrato, que se regerá pelas cláusulas a seguir.', { s: 9.5, dep: 3 });
  const eq = r.equipamento_id && (refAgora('equip') || []).find(e => e.id === r.equipamento_id);
  cl('DO OBJETO', [F(r.objeto) + (eq ? ` Equipamento: ${eq.prefixo} – ${eq.descricao}.` : '') + (r.endereco_imovel ? ` Imóvel: ${r.endereco_imovel}${r.vagas ? ', com capacidade para ' + r.vagas + ' pessoas' : ''}.` : ''),
    `Local de execução: obra ${S.obra.codigo} – ${S.obra.nome}, ${S.obra.municipio || 'Sousa/PB'}.`]);
  if (r.tipo === 'alimentacao') cl('DO PREÇO', [`Valores fixos por refeição: café da manhã ${val(r.valor_cafe)}; almoço ${val(r.valor_almoco)}; jantar ${val(r.valor_jantar)}.`,
    'Serão pagas somente as refeições registradas no controle diário da obra, por colaborador e por refeição, conferido pela administração da obra. Consumos extras dependem de autorização prévia.']);
  else cl('DO PREÇO', [`Modalidade: ${L.modalidade[r.modalidade] || '[a preencher]'}. Valor unitário: ${val(r.valor_unitario, r.unidade)}.${r.valor_mensal ? ' Valor mensal: ' + brl(r.valor_mensal) + '.' : ''}${r.franquia ? ' Franquia mínima: ' + nf(r.franquia, 1) + ' h/mês.' : ''}${r.valor_global ? ' Valor global estimado: ' + brl(r.valor_global) + '.' : ''}`,
    r.tipo === 'equipamento' ? 'As quantidades serão apuradas pelos apontamentos diários do Diário de Obra (RDO) e consolidadas em medição mensal, conferida pelas partes.' : '']);
  if (r.tipo === 'equipamento') cl('DAS RESPONSABILIDADES', [`Combustível: por conta do ${r.combustivel_por === 'contratado' ? 'CONTRATADO (o diesel eventualmente fornecido pela CONTRATANTE será descontado na medição)' : r.combustivel_por === 'contratante' ? 'CONTRATANTE' : '[a preencher]'}.`,
    `Operador/motorista: por conta do ${r.operador_por === 'contratado' ? 'CONTRATADO' : r.operador_por === 'contratante' ? 'CONTRATANTE' : '[a preencher]'}. Manutenção: por conta do ${r.manutencao_por === 'contratado' ? 'CONTRATADO' : r.manutencao_por === 'contratante' ? 'CONTRATANTE' : '[a preencher]'}.`,
    'O equipamento deverá estar em boas condições de uso e segurança. Horas de equipamento parado por quebra ou falta de condições de uso não serão pagas.']);
  cl('DO PRAZO', `Vigência de ${r.inicio ? dt(r.inicio) : '[a preencher]'} a ${r.fim ? dt(r.fim) : '[a preencher]'}, podendo ser prorrogado por termo aditivo ou rescindido por qualquer das partes mediante aviso prévio de 30 (trinta) dias.`);
  cl('DO PAGAMENTO', `${F(r.prazo_pagamento)}, por ${F(r.forma_pagamento)}${r.dados_bancarios ? ', na conta/chave: ' + r.dados_bancarios : ''}, mediante documento fiscal ou recibo e conferência da CONTRATANTE.`);
  if (r.clausulas) cl('DAS CONDIÇÕES ESPECÍFICAS', r.clausulas);
  cl('DO FORO', `Fica eleito o foro da comarca de ${r.foro || 'Sousa/PB'} para dirimir quaisquer dúvidas oriundas deste contrato.`);
  P.texto(`${EMPRESA.cidade}, ${r.inicio ? new Date(r.inicio + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long', year: 'numeric' }) : '____ de ____________ de ______'}.`, { s: 9.5, dep: 2 });
  P.assinaturas([`CONTRATANTE – ${EMPRESA.razao}`, `CONTRATADO – ${r.contratado || ''}`.slice(0, 48)]);
  P.assinaturas(['Testemunha 1 – CPF', 'Testemunha 2 – CPF']);
  P.texto('Modelo padronizado NIEMAIA. Revise as cláusulas com o jurídico antes da assinatura.', { s: 7.5, dep: 0 });
  P.salvar(`CONTRATO_${(r.numero || r.contratado || '').replace(/[^\w]+/g, '_').slice(0, 30)}`);
}

/* ---------- medição de equipamentos (locados e terceiros) ---------- */
const fimMes = m => { const d = new Date(+m.slice(0, 4), +m.slice(5, 7), 0); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
async function medicaoEquip(c) {
  const m0 = hoje().slice(0, 7);
  c.innerHTML = `<p class="muted">Medição mensal por equipamento. <b>Equipamento por tempo (mês/dia):</b> conta todos os dias do período e desconta os dias parados (quebra, manutenção, sem rodar) apontados no RDO ou informados direto na coluna <b>Parados</b>. <b>Caçambas por produção:</b> pagas pelas viagens do resumo diário do transporte. O diesel vem das fichas de abastecimento.</p>
  <div class="bar"><label>De <input type="date" id="meI" value="${m0}-01"></label><label>Até <input type="date" id="meF" value="${fimMes(m0)}"></label><label class="chk"><input type="checkbox" id="meTodos"> Incluir próprios sem medição</label><button class="pri" id="meB">Calcular</button><span class="sp"></span><button id="meX">Excel</button><button id="meP">PDF resumo</button><button id="mePI" title="Um boletim por equipamento, uma página cada">PDF individual (todos)</button></div><div id="meT"><div class="vazio">Carregando…</div></div>`;
  let L2 = [], AP = [], AB = [], PER = {};
  const diasSem = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const ehParado = t => /parad|quebr|manuten|sem operador|aguardando|chuva|n[ãa]o rodou|sem rodar|oficina/i.test(t || '');
  const operou = t => /operou|trabalhou|rodou(?! n)/i.test(t || '') && !/n[ãa]o rodou/i.test(t || '');
  const nDias = (a, b) => b >= a ? Math.round((new Date(b) - new Date(a)) / 864e5) + 1 : 0;
  const porTempo = r => r.k.modalidade !== 'producao';
  const pagos = r => porTempo(r) ? Math.max(0, r.base - r.par) : r.rdo.trab;
  const qtdTempo = r => r.k.modalidade === 'mes' ? Math.round(10000 * pagos(r) / r.diasPer) / 10000 : (r.k.modalidade === 'dia' || r.k.modalidade === 'diaria') ? pagos(r) : null;
  const go = async () => {
    const ini = $('#meI').value, fim = $('#meF').value; if (!ini || !fim || fim < ini) throw new Error('Período inválido.');
    PER = { ini, fim };
    const [cts, eqs, ap, ab, salvas, dp] = await Promise.all([
      q(sb.from('contratos').select('*').eq('obra_id', S.obra.id).eq('tipo', 'equipamento').neq('status', 'rascunho')),
      q(sb.from('equipamentos').select('id,prefixo,descricao,tipo,propriedade,locador').eq('obra_id', S.obra.id)).catch(() => refEquip(true)),
      q(sb.from('rdo_equipamentos').select('equipamento_id,horas_produtivas,horas_improdutivas,horas_paradas,viagens,cap_viagem,diesel_litros,motivo_parada,rdo:rdo_id!inner(data,status)').eq('obra_id', S.obra.id).gte('rdo.data', ini).lte('rdo.data', fim)),
      q(sb.from('abastecimentos').select('equipamento_id,data,litros,preco_litro,valor').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim)),
      q(sb.from('equip_medicoes').select('*').eq('obra_id', S.obra.id).eq('periodo_ini', ini).eq('periodo_fim', fim)),
      q(sb.from('diesel_precos').select('vigencia,preco_litro').eq('obra_id', S.obra.id).order('vigencia', { ascending: false })).catch(() => [])
    ]);
    AP = ap; AB = ab;
    const preco = d => (dp.find(p => p.vigencia <= d) || {}).preco_litro || null;
    const vAb = x => Number(x.valor ?? (x.preco_litro ? x.litros * x.preco_litro : (preco(x.data) ? x.litros * preco(x.data) : 0))) || 0;
    const diasPer = nDias(ini, fim);
    const ctV = cts.filter(k => k.equipamento_id && (!k.inicio || k.inicio <= fim) && (!k.fim || k.fim >= ini));
    /* quem entra: contrato vigente, medição salva, caçamba/terceiro/locado apontado no RDO; próprios sem medição só com a opção marcada */
    const ids = new Set([...ctV.map(k => k.equipamento_id), ...salvas.map(s => s.equipamento_id)]);
    ap.forEach(x => { const e = eqs.find(y => y.id === x.equipamento_id); if (e && (e.propriedade !== 'proprio' || $('#meTodos').checked || Number(x.viagens) > 0)) ids.add(e.id); });
    L2 = [...ids].map(id => {
      const e = eqs.find(x => x.id === id) || { prefixo: '?', descricao: '' };
      const k = ctV.find(x => x.equipamento_id === id) || { modalidade: e.propriedade === 'proprio' ? 'mes' : null, contratado: e.propriedade === 'proprio' ? 'NIEMAIA (próprio)' : (e.locador || '—'), _sem: true };
      const porDia = {};
      ap.filter(x => x.equipamento_id === id).forEach(x => { const d = x.rdo.data, p = porDia[d] = porDia[d] || { h: 0, pa: 0, v: 0, cap: 0, l: 0, ob: [] };
        p.h += (Number(x.horas_produtivas) || 0) + (Number(x.horas_improdutivas) || 0); p.pa += Number(x.horas_paradas) || 0; p.v += Number(x.viagens) || 0; p.cap = Number(x.cap_viagem) || p.cap; p.l += Number(x.diesel_litros) || 0; if (x.motivo_parada) p.ob.push(x.motivo_parada); });
      /* parado só quando o RDO diz que não rodou; "parou de manhã, operou à tarde" conta como trabalhado */
      Object.values(porDia).forEach(p => { const t = p.ob.join(' · ').replace(/(hod[ôo]metro|hor[íi]metro|veloc[íi]metro)\s+(quebrad|com defeit)\w*/gi, ''); p.sit = (p.h > 0 || p.v > 0) ? 'trab' : (p.pa > 0 || ehParado(t)) ? 'par' : 'trab';
        /* parou parte do dia (manhã/tarde) ou parou e depois operou = ½ dia descontado */
        p.peso = p.sit === 'par' ? (operou(t) || /pela manh[ãa]|pela tarde|[àa] tarde|meio per[íi]odo|meio dia|meia di[áa]ria/i.test(t) ? 0.5 : 1) : 0; });
      /* janela do equipamento no período: início/fim do contrato e nunca depois de hoje */
      const dIni = [ini, k.inicio].filter(Boolean).sort().pop(), dFim = [fim, k.fim, hoje()].filter(Boolean).sort()[0];
      const base = nDias(dIni, dFim);
      const diasPar = Object.keys(porDia).filter(d => d >= dIni && d <= dFim && porDia[d].sit === 'par').sort(), nPar = soma(diasPar, d => porDia[d].peso);
      const ds = Object.values(porDia), comViagem = ds.filter(x => x.v > 0).length;
      const horas = soma(ds, x => x.h), viagens = soma(ds, x => x.v), volume = soma(ds, x => x.v * x.cap);
      const di = ab.filter(x => x.equipamento_id === id), litros = soma(di, x => x.litros), vDiesel = soma(di, vAb);
      const s = salvas.find(x => x.equipamento_id === id);
      const r = { k, e, s, porDia, horas, viagens, volume, litros, vDiesel, diasPer, dIni, dFim, base, diasPar,
        rdo: { par: nPar, trab: porTempo({ k }) ? base - nPar : comViagem },
        par: s ? Number(s.dias_parado) || 0 : nPar,
        vu: s ? Number(s.valor_unitario) : (k.modalidade === 'mes' ? Number(k.valor_mensal) || Number(k.valor_unitario) || 0 : Number(k.valor_unitario) || 0),
        un: k.modalidade === 'mes' ? 'mês' : k.unidade || ({ hora: 'h', dia: 'dia', diaria: 'dia', producao: 'viagem' }[k.modalidade] || ''),
        outros: s ? Number(s.outros_descontos) || 0 : 0, obs: s ? s.observacao || '' : '', status: s ? s.status : null };
      let qtd = 0;
      if (k.modalidade === 'hora') qtd = Math.max(horas, Number(k.franquia) || 0);
      else if (k.modalidade === 'producao') qtd = viagens;
      else qtd = qtdTempo(Object.assign({}, r, { par: nPar })) ?? 0;
      r.rdo.qtd = qtd;
      /* por tempo (mês/dia): quantidade sempre recalculada = dias pagos ÷ dias do período; demais usam o valor salvo */
      r.qtd = s && (k.modalidade !== 'mes' && k.modalidade !== 'dia' && k.modalidade !== 'diaria') ? Number(s.quantidade) : (qtdTempo(r) ?? qtd);
      r.desc = s ? Number(s.desconto_diesel) : (k.combustivel_por === 'contratado' || k.modalidade === 'producao' ? Math.round(vDiesel * 100) / 100 : 0);
      r.avisos = [];
      if (k._sem && !s) r.avisos.push(e.propriedade === 'proprio' ? 'Próprio sem medição: informe o valor de mercado − 20%' : 'Sem contrato cadastrado');
      if (k.modalidade === 'hora' && !horas) r.avisos.push('RDO sem horas: informe a quantidade');
      if (k.modalidade === 'global') r.avisos.push('Informe a quantidade');
      if (s && k.modalidade === 'producao' && Math.abs(r.qtd - viagens) > 0.01) r.avisos.push(`RDO aponta ${nf(viagens, 0)} viagens (salvo ${nf(r.qtd, 0)})`);
      if (s && porTempo(r)) { const sp = (Number(s.dias_trabalhados) || 0) + (Number(s.dias_disposicao) || 0); if (Math.abs(sp - pagos(r)) > 0.01) r.avisos.push(`Salva com ${nf(sp, 1)} dia(s); a conta hoje dá ${nf(pagos(r), 1)} (clique em Salvar para atualizar)`); }
      if (porTempo(r) && nPar > r.par) r.avisos.push(`RDO aponta ${nf(nPar, 1)} dia(s) parado(s); descontados ${nf(r.par, 1)}`);
      if (dFim < fim && dFim === hoje()) r.parcial = true;
      return r;
    }).sort((a, b) => (a.k.modalidade === 'producao') - (b.k.modalidade === 'producao') || (a.e.prefixo < b.e.prefixo ? -1 : 1));
    desenhar();
  };
  const total = r => Math.round(r.qtd * r.vu * 100) / 100, liq = r => Math.round((total(r) - r.desc - r.outros) * 100) / 100;
  const desenhar = () => {
    if (!L2.length) { $('#meT').innerHTML = '<div class="vazio">Nenhum equipamento com contrato, medição ou apontamento no período.</div>'; return; }
    const apv = pode('aprovar'), parc = L2.some(r => r.parcial);
    $('#meT').innerHTML = `<div class="kpis mini"><div class="kpi"><span>Valor bruto</span><b>${brl(soma(L2, total))}</b><small>${L2.length} equipamento(s)</small></div><div class="kpi"><span>Viagens (caçambas)</span><b>${nf(soma(L2, x => x.viagens), 0)}</b><small>${nf(soma(L2, x => x.volume), 0)} m³ transportados</small></div><div class="kpi"><span>Desconto de diesel</span><b>${brl(soma(L2, x => x.desc))}</b><small>combustível por conta do contratado</small></div><div class="kpi"><span>Valor líquido</span><b>${brl(soma(L2, liq))}</b><small>entra no custo real quando aprovada</small></div></div>
    ${parc ? `<p class="muted">Período ainda em andamento: os dias contam até hoje (${dt(hoje())}).</p>` : ''}
    <div class="tw"><table class="grid me-t"><thead><tr><th>Equipamento</th><th>Contratado</th><th class="n" title="Dias corridos do período (respeitando início/fim do contrato e até hoje)">Dias no período</th><th class="n" title="Dias parados descontados: vêm do RDO (quebra, manutenção, não rodou) e podem ser alterados aqui">Parados (desc.)</th><th class="n" title="Dias no período − parados. Caçambas: dias com viagem">Dias pagos</th><th class="n">Horas</th><th class="n">Viagens</th><th class="n">Diesel (l)</th><th class="n">Quantidade</th><th class="n">Preço (R$)</th><th class="n">Bruto (R$)</th><th class="n">Desc. diesel</th><th class="n">Outros desc.</th><th class="n">Líquido (R$)</th><th>Situação</th><th></th></tr></thead>
    <tbody>${L2.map((r, i) => `<tr data-i="${i}"><td><b>${h(r.e.prefixo)}</b> ${h(r.e.descricao)}<br><small class="muted">${h(L.modalidade[r.k.modalidade] || 'Sem contrato')}${r.avisos.length ? ' · <span class="neg">' + r.avisos.map(h).join(' · ') + '</span>' : ''}</small></td><td>${h(r.k.contratado)}</td>
      <td class="n">${porTempo(r) ? r.base : ''}</td>
      <td class="n">${porTempo(r) ? `<input class="me-p ${r.rdo.par > r.par ? 'neg' : ''}" type="number" step="0.5" min="0" value="${r.par}" style="width:4.5em" aria-label="Dias parados ${h(r.e.prefixo)}"><br><input class="me-ob" type="text" value="${h(r.obs)}" placeholder="motivo" style="width:9em" aria-label="Motivo ${h(r.e.prefixo)}">${r.diasPar.length ? `<br><small class="muted">RDO: ${r.diasPar.map(d => d.slice(8, 10) + (r.porDia[d].peso < 1 ? ' (½)' : '')).join(', ')}</small>` : ''}` : ''}</td>
      <td class="n me-dp">${nf(pagos(r), pagos(r) % 1 ? 1 : 0)}</td><td class="n">${r.horas ? nf(r.horas, 1) : ''}</td><td class="n ${r.k.modalidade === 'producao' && Math.abs(r.qtd - r.viagens) > 0.01 ? 'neg' : ''}">${r.viagens ? nf(r.viagens, 0) : ''}</td><td class="n">${nf(r.litros, 0)}</td>
      <td class="n"><input class="me-q" type="number" step="any" value="${r.qtd}" aria-label="Quantidade ${h(r.e.prefixo)}"> <small>${h(r.un)}</small></td><td class="n"><input class="me-v" type="number" step="any" value="${r.vu}" aria-label="Preço ${h(r.e.prefixo)}"></td><td class="n me-b">${nf(total(r))}</td>
      <td class="n"><input class="me-d" type="number" step="any" value="${r.desc}" aria-label="Desconto diesel ${h(r.e.prefixo)}"></td><td class="n"><input class="me-o" type="number" step="any" value="${r.outros}" aria-label="Outros descontos ${h(r.e.prefixo)}"></td><td class="n me-l"><b>${nf(liq(r))}</b></td>
      <td>${r.status ? badge(r.status, L.status_medeq) : '<span class="muted">não salva</span>'}</td><td><div class="seg me-acao"><button class="me-r" title="Aplicar dias parados, viagens e diesel apontados no RDO">RDO</button><button class="me-pdf" title="Boletim individual em PDF">PDF</button><button class="me-s" title="Salvar">Salvar</button>${apv ? `<button class="me-a" title="Aprovar">Aprovar</button>` : ''}</div></td></tr>`).join('')}</tbody>
    <tfoot><tr><td>Total</td><td></td><td></td><td class="n">${nf(soma(L2.filter(porTempo), x => x.par), 1)}</td><td class="n">${nf(soma(L2, pagos), 1)}</td><td class="n">${nf(soma(L2, x => x.horas), 1)}</td><td class="n">${nf(soma(L2, x => x.viagens), 0)}</td><td class="n">${nf(soma(L2, x => x.litros), 0)}</td><td></td><td></td><td class="n">${nf(soma(L2, total))}</td><td class="n">${nf(soma(L2, x => x.desc))}</td><td class="n">${nf(soma(L2, x => x.outros))}</td><td class="n">${nf(soma(L2, liq))}</td><td></td><td></td></tr></tfoot></table></div>`;
    $$('#meT tbody tr').forEach(tr => {
      const r = L2[tr.dataset.i];
      const upd = ev => {
        if ($('.me-p', tr)) { r.par = Math.max(0, Number($('.me-p', tr).value) || 0); r.obs = $('.me-ob', tr).value.trim(); }
        if (ev && ev.target && ev.target.classList.contains('me-p')) { const qn = qtdTempo(r); if (qn != null) { r.qtd = qn; $('.me-q', tr).value = qn; } }
        r.qtd = Number($('.me-q', tr).value) || 0; r.vu = Number($('.me-v', tr).value) || 0; r.desc = Number($('.me-d', tr).value) || 0; r.outros = Number($('.me-o', tr).value) || 0;
        $('.me-dp', tr).textContent = nf(pagos(r), pagos(r) % 1 ? 1 : 0); $('.me-b', tr).textContent = nf(total(r)); $('.me-l', tr).innerHTML = '<b>' + nf(liq(r)) + '</b>'; };
      tr.addEventListener('input', upd);
      const salvar = async st => { upd(); const t = porTempo(r);
        const v = { obra_id: S.obra.id, contrato_id: r.k.id || null, equipamento_id: r.e.id, periodo_ini: PER.ini, periodo_fim: PER.fim, dias_trabalhados: pagos(r), dias_disposicao: 0, dias_parado: t ? r.par : r.rdo.par, horas: r.horas, quantidade: r.qtd, valor_unitario: r.vu, valor_bruto: total(r), desconto_diesel: r.desc, outros_descontos: r.outros, valor_liquido: liq(r), observacao: r.obs || null, status: st || r.status || 'rascunho' };
        await q(sb.from('equip_medicoes').upsert(v, { onConflict: 'equipamento_id,periodo_ini,periodo_fim' })); toast(st === 'aprovada' ? 'Medição aprovada: entra no custo real' : 'Medição salva', 'ok'); await go(); };
      $('.me-r', tr).onclick = () => { if ($('.me-p', tr)) $('.me-p', tr).value = r.rdo.par; r.par = r.rdo.par; if (r.k.modalidade && r.k.modalidade !== 'global') { r.qtd = r.rdo.qtd = porTempo(r) && r.k.modalidade !== 'hora' ? qtdTempo(r) ?? r.rdo.qtd : r.rdo.qtd; $('.me-q', tr).value = r.qtd; } if (r.k.modalidade === 'producao' || r.k.combustivel_por === 'contratado') { r.desc = Math.round(r.vDiesel * 100) / 100; $('.me-d', tr).value = r.desc; } upd(); toast('Valores do RDO aplicados. Clique em Salvar para gravar.', 'ok'); };
      $('.me-pdf', tr).onclick = () => boletins([r]);
      $('.me-s', tr).onclick = () => salvar().catch(erro);
      if ($('.me-a', tr)) $('.me-a', tr).onclick = () => salvar('aprovada').catch(erro);
    });
  };
  /* boletim individual: diário do período + cálculo da medição; vários equipamentos = uma página cada */
  const boletins = lista => {
    if (!LIB_OK.pdf()) { toast('Preparando o PDF…'); return libs('pdf').then(() => boletins(lista)).catch(erro); }
    if (!lista.length) return toast('Calcule a medição primeiro.', 'erro');
    const P = pdfNovo('Boletim de medição de equipamento', false);
    const SIT = { trab: 'Trabalhou', par: 'Parado (descontado)', disp: 'À disposição' };
    lista.forEach((r, n) => {
      if (n) { P.doc.addPage(); P.y = 32; }
      const t = porTempo(r), ehCac = !t || r.viagens > 0;
      P.texto(`${r.e.prefixo} – ${r.e.descricao || ''}`, { b: true, s: 12 });
      P.texto(`Contratado: ${r.k.contratado || '—'}   ·   Modalidade: ${L.modalidade[r.k.modalidade] || 'Sem contrato'}${r.k.numero ? '   ·   Contrato nº ' + r.k.numero : ''}`, { s: 9.5, dep: 0.5 });
      P.texto(`Período: ${dt(PER.ini)} a ${dt(PER.fim)}${t && (r.dIni !== PER.ini || r.dFim !== PER.fim) ? `   ·   Contado: ${dt(r.dIni)} a ${dt(r.dFim)}` : ''}   ·   Situação: ${L.status_medeq[r.status] || 'Não salva'}`, { s: 9.5 });
      const dDiesel = d => AB.filter(x => x.equipamento_id === r.e.id && x.data === d);
      let datas;
      if (t) { datas = []; for (let d = r.dIni; d <= r.dFim; d = addDias(d, 1)) datas.push(d); }
      else datas = [...new Set([...Object.keys(r.porDia), ...AB.filter(x => x.equipamento_id === r.e.id).map(x => x.data)])].sort();
      const body = datas.map(d => { const p = r.porDia[d] || { h: 0, v: 0, cap: 0, sit: null, ob: [] }, di = dDiesel(d), l = soma(di, x => x.litros);
        const sit = p.sit ? (p.sit === 'par' && p.peso < 1 ? 'Parado meio período (½ dia)' : SIT[p.sit]) : t ? 'Trabalhou / à disposição' : 'Só abastecimento';
        const lin = [dt(d), diasSem[new Date(d + 'T12:00:00').getDay()], sit];
        if (ehCac) lin.push(p.v ? nf(p.v, 0) : '', p.v && p.cap ? nf(p.v * p.cap, 0) : ''); else lin.push(p.h ? nf(p.h, 1) : '');
        lin.push(l ? nf(l, 0) : '', (p.ob || []).filter(x => !/^Transporte \(viagens/.test(x)).join(' · ').slice(0, 70)); return lin; });
      const head = ['Data', 'Dia', 'Situação', ...(ehCac ? ['Viagens', 'Volume (m³)'] : ['Horas']), 'Diesel (l)', 'Observação'];
      const foot = ['Total', '', t ? `${r.base} dia(s), ${nf(r.rdo.par, 1)} parado(s) no RDO` : `${r.rdo.trab} dia(s) com viagem`, ...(ehCac ? [nf(r.viagens, 0), nf(r.volume, 0)] : [nf(r.horas, 1)]), nf(r.litros, 0), ''];
      if (body.length) P.tabela(head, body, { foot, fs: 8.5 }); else P.texto('Nenhum apontamento no RDO neste período.', { s: 9.5 });
      const calc = t ? [['Dias no período', String(r.base)], [`Dias parados descontados${r.par !== r.rdo.par ? ` (RDO: ${nf(r.rdo.par, 1)}; informado direto)` : ''}`, '− ' + nf(r.par, 1)], ['Dias pagos', nf(pagos(r), 1)]]
        : [['Dias com viagem', String(r.rdo.trab)], ['Viagens', nf(r.viagens, 0)]];
      P.tabela(['Cálculo da medição', 'Valor'], [...calc,
        ['Quantidade medida', `${nf(r.qtd, r.un === 'mês' ? 4 : 2)} ${r.un}`], ['Preço unitário', brl(r.vu)], ['Valor bruto', brl(total(r))],
        [`Desconto de diesel (${nf(r.litros, 0)} l)`, '− ' + brl(r.desc)], ['Outros descontos', '− ' + brl(r.outros)], ['VALOR LÍQUIDO', brl(liq(r))]], { cols: { 1: { halign: 'right', cellWidth: 55 } } });
      if (r.obs) P.texto('Observação: ' + r.obs, { s: 8.5 });
      P.assinaturas(['Nilo Alves – Aux. de engenharia', 'Eng. Yago Dias – Gestor', r.k._sem && r.e.propriedade === 'proprio' ? 'Encarregado' : 'Contratado']);
    });
    P.salvar(lista.length === 1 ? `BOLETIM_${lista[0].e.prefixo}_${PER.ini.slice(0, 7)}` : `BOLETINS_EQUIP_${PER.ini.slice(0, 7)}`);
  };
  const head = ['Prefixo', 'Equipamento', 'Contratado', 'Modalidade', 'Dias no período', 'Parados (desc.)', 'Dias pagos', 'Horas', 'Viagens', 'Diesel (l)', 'Quantidade', 'Un', 'Preço (R$)', 'Bruto (R$)', 'Desc. diesel (R$)', 'Outros desc. (R$)', 'Líquido (R$)', 'Situação', 'Observação', 'Avisos'];
  const lin = r => [r.e.prefixo, r.e.descricao, r.k.contratado, L.modalidade[r.k.modalidade] || 'Sem contrato', porTempo(r) ? r.base : '', porTempo(r) ? r.par : '', pagos(r), r.horas, r.viagens, r.litros, r.qtd, r.un, r.vu, total(r), r.desc, r.outros, liq(r), L.status_medeq[r.status] || 'Não salva', r.obs, r.avisos.join(' · ')];
  const sub = () => [`Período: ${dt($('#meI').value)} a ${dt($('#meF').value)}`];
  $('#meB').onclick = () => go().catch(erro);
  $('#meTodos').onchange = () => go().catch(erro);
  $('#mePI').onclick = () => boletins(L2);
  $('#meX').onclick = () => xlsxExport('MEDICAO_EQUIP', 'Medição de equipamentos', head, L2.map(lin), { sub: sub(), total: ['Total', '', '', '', '', soma(L2.filter(porTempo), x => x.par), soma(L2, pagos), soma(L2, x => x.horas), soma(L2, x => x.viagens), soma(L2, x => x.litros), '', '', '', soma(L2, total), soma(L2, x => x.desc), soma(L2, x => x.outros), soma(L2, liq), '', '', ''] });
  $('#meP').onclick = () => { if (!LIB_OK.pdf()) return libs('pdf').then(() => $('#meP').click()).catch(erro); const P = pdfNovo('Medição de equipamentos', true); P.texto(sub()[0], { s: 9.5 });
    P.tabela(['Prefixo', 'Equipamento', 'Contratado', 'Dias período', 'Parados', 'Dias pagos', 'Viagens', 'Diesel (l)', 'Qtd', 'Preço', 'Bruto', 'Desc. diesel', 'Outros', 'Líquido'], L2.map(r => [r.e.prefixo, r.e.descricao, r.k.contratado, porTempo(r) ? String(r.base) : '', porTempo(r) ? nf(r.par, 1) : '', nf(pagos(r), 1), r.viagens ? nf(r.viagens, 0) : '', nf(r.litros, 0), nf(r.qtd, 2) + ' ' + r.un, nf(r.vu), nf(total(r)), nf(r.desc), nf(r.outros), nf(liq(r))]),
      { foot: ['Total', '', '', '', nf(soma(L2.filter(porTempo), x => x.par), 1), nf(soma(L2, pagos), 1), nf(soma(L2, x => x.viagens), 0), nf(soma(L2, x => x.litros), 0), '', '', nf(soma(L2, total)), nf(soma(L2, x => x.desc)), nf(soma(L2, x => x.outros)), nf(soma(L2, liq))] });
    P.assinaturas(['Nilo Alves – Aux. de engenharia', 'Eng. Yago Dias – Gestor', 'Contratado']); P.salvar('MEDICAO_EQUIP'); };
  await go();
}

/* ---------- diesel: painel com filtros, gráficos, entradas × saídas e alertas ---------- */
async function dieselPainel(c) {
  const ini0 = addDias(hoje(), -29);
  const [eqs, faixa] = await Promise.all([refEquip(true), q(sb.from('equip_faixa_consumo').select('*').eq('obra_id', S.obra.id)).catch(() => [])]);
  const full = await q(sb.from('equipamentos').select('id,prefixo,descricao,tipo,propriedade,capacidade_tanque_l').eq('obra_id', S.obra.id)).catch(() => eqs);
  const tipos = [...new Set(full.map(e => e.tipo).filter(Boolean))].sort();
  c.innerHTML = `<div class="bar dz-f"><label>De <input type="date" id="dzI" value="${ini0}"></label><label>Até <input type="date" id="dzF" value="${hoje()}"></label>
   <label>Equipamento <select id="dzE"><option value="">Todos</option>${full.slice().sort((a, b) => a.prefixo < b.prefixo ? -1 : 1).map(e => `<option value="${e.id}">${h(e.prefixo)} – ${h(e.descricao)}</option>`).join('')}</select></label>
   <label>Tipo <select id="dzT"><option value="">Todos</option>${tipos.map(t => `<option>${h(t)}</option>`).join('')}</select></label>
   <label>Propriedade <select id="dzP"><option value="">Todas</option>${Object.entries(L.propriedade).map(([k, v]) => `<option value="${k}">${h(v)}</option>`).join('')}</select></label>
   <button class="pri" id="dzB">Aplicar</button><span class="sp"></span><button id="dzImp" title="Lê a planilha oficial «Controle de Abastecimentos» do posto e lança no site o que ainda não está nele"><i class="ti ti-file-import" aria-hidden="true"></i>Importar planilha do posto</button><button id="dzX">Excel</button></div><div id="dzC"><div class="vazio">Carregando…</div></div>`;
  let R = null;
  const go = async () => {
    const ini = $('#dzI').value, fim = $('#dzF').value, fe = $('#dzE').value, ft = $('#dzT').value, fp = $('#dzP').value;
    if (!ini || !fim || fim < ini) throw new Error('Período inválido.');
    const [ab, rdoEq, ent, cons, alr, dp, entAnt, abAnt] = await Promise.all([
      q(sb.from('abastecimentos').select('id,data,hora,equipamento_id,horimetro,odometro,combustivel,litros,preco_litro,valor,responsavel').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim).order('data')),
      q(sb.from('rdo_equipamentos').select('equipamento_id,diesel_litros,rdo:rdo_id!inner(data)').eq('obra_id', S.obra.id).gte('rdo.data', ini).lte('rdo.data', fim)),
      q(sb.from('diesel_entradas').select('*').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim).order('data')).catch(() => []),
      q(sb.from('vw_equip_consumo').select('*').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim)).catch(() => []),
      q(sb.from('vw_equip_alertas').select('*').eq('obra_id', S.obra.id)).catch(() => []),
      q(sb.from('diesel_precos').select('vigencia,preco_litro').eq('obra_id', S.obra.id).order('vigencia', { ascending: false })).catch(() => []),
      q(sb.from('diesel_entradas').select('litros').eq('obra_id', S.obra.id).lt('data', ini)).catch(() => []),
      q(sb.from('abastecimentos').select('litros,combustivel').eq('obra_id', S.obra.id).lt('data', ini)).catch(() => [])
    ]);
    const em = Object.fromEntries(full.map(e => [e.id, e]));
    const passa = id => { const e = em[id] || {}; return (!fe || id === fe) && (!ft || e.tipo === ft) && (!fp || e.propriedade === fp); };
    const preco = d => (dp.find(p => p.vigencia <= d) || {}).preco_litro || null;
    const dsl = x => !x.combustivel || /diesel/.test(x.combustivel);
    const A = ab.filter(x => dsl(x) && passa(x.equipamento_id)).map(x => ({ ...x, e: em[x.equipamento_id] || {}, v: x.valor ?? (x.preco_litro ? x.litros * x.preco_litro : (preco(x.data) ? x.litros * preco(x.data) : null)) }));
    const RE = rdoEq.filter(x => passa(x.equipamento_id) && Number(x.diesel_litros) > 0);
    const CO = cons.filter(x => passa(x.equipamento_id));
    const litros = soma(A, x => x.litros), valor = soma(A, x => x.v), dias = new Set(A.map(x => x.data)).size;
    const nDiasPer = Math.round((new Date(fim) - new Date(ini)) / 864e5) + 1;
    const lh = (() => { const v = CO.filter(x => x.unidade === 'l/h' && Number(x.dh) > 0); const dh = soma(v, x => x.dh); return dh ? soma(v, x => x.litros_h) / dh : null; })();
    const saiDia = {}; ab.filter(dsl).forEach(x => saiDia[x.data] = (saiDia[x.data] || 0) + Number(x.litros));
    /* entradas × saídas (todas as saídas de diesel, sem filtro de equipamento: é o estoque do canteiro) */
    const saiTot = soma(ab.filter(dsl), x => x.litros), entTot = soma(ent, x => x.litros);
    const saldoIni = soma(entAnt, x => x.litros) - soma(abAnt.filter(dsl), x => x.litros);
    /* conferência RDO × ficha por dia */
    const fichaDia = {}, rdoDia = {}; A.forEach(x => fichaDia[x.data] = (fichaDia[x.data] || 0) + Number(x.litros)); RE.forEach(x => rdoDia[x.rdo.data] = (rdoDia[x.rdo.data] || 0) + Number(x.diesel_litros));
    const datas = []; for (let d = ini; d <= fim; d = addDias(d, 1)) datas.push(d);
    const semFicha = datas.filter(d => rdoDia[d] && !fichaDia[d]);
    const difDia = datas.filter(d => rdoDia[d] && fichaDia[d] && Math.abs(rdoDia[d] - fichaDia[d]) / Math.max(rdoDia[d], fichaDia[d]) > 0.05);
    /* alertas */
    const al = [];
    if (semFicha.length) al.push(['er', `${semFicha.length} dia(s) com diesel no RDO e sem ficha de abastecimento: ${semFicha.map(d => dt(d).slice(0, 5)).join(', ')} (${nf(soma(semFicha, d => rdoDia[d]), 0)} l fora do custo). Lance as fichas em Abastecimento diário.`, 'Abastecimento diário']);
    if (difDia.length) al.push(['av', `${difDia.length} dia(s) com diferença acima de 5% entre RDO e ficha: ${difDia.map(d => `${dt(d).slice(0, 5)} (RDO ${nf(rdoDia[d], 0)} × ficha ${nf(fichaDia[d], 0)} l)`).join(', ')}.`]);
    A.filter(x => x.e.capacidade_tanque_l && Number(x.litros) > Number(x.e.capacidade_tanque_l)).forEach(x => al.push(['er', `${x.e.prefixo} em ${dt(x.data)}: ${nf(x.litros, 0)} l abastecidos, acima da capacidade do tanque (${nf(x.e.capacidade_tanque_l, 0)} l).`]));
    if (ent.length || entAnt.length) { const sf = saldoIni + entTot - saiTot; if (sf < 0) al.push(['er', `Saldo de diesel negativo (${nf(sf, 0)} l): saídas maiores que as entradas lançadas. Falta lançar nota/carregamento ou há abastecimento a mais.`]); }
    else al.push(['az', 'Sem entradas de diesel lançadas: lance as notas e os carregamentos da melosa na aba Entradas de diesel para fechar o saldo (entradas × saídas).']);
    const semLeit = A.filter(x => x.horimetro == null && x.odometro == null);
    if (semLeit.length) al.push(['av', `${semLeit.length} abastecimento(s) sem horímetro/odômetro (${nf(100 * semLeit.length / A.length, 0)}%): o consumo desses intervalos não é calculado.`]);
    alr.filter(x => passa(x.equipamento_id) && (!x.data || (x.data >= ini && x.data <= fim)) && ['consumo_faixa', 'consumo_desvio', 'leitura_inconsistente'].includes(x.regra))
      .forEach(x => al.push([x.gravidade === 'critico' ? 'er' : 'av', `${x.prefixo || ''}${x.data ? ' ' + dt(x.data) : ''}: ${x.detalhe}`]));
    const semCap = full.filter(e => passa(e.id) && !e.capacidade_tanque_l && A.some(x => x.equipamento_id === e.id)).length;
    if (semCap) al.push(['az', `${semCap} equipamento(s) abastecidos sem capacidade de tanque cadastrada (Frota): o alerta de abastecimento acima do tanque não funciona para eles.`]);
    R = { A, CO, litros, valor, dias, nDiasPer, lh, saiTot, entTot, saldoIni, fichaDia, rdoDia, saiDia, datas, al, ent, em, ini, fim };
    desenhar();
  };
  const desenhar = () => {
    const { A, CO, litros, valor, dias, lh, saiTot, entTot, saldoIni, fichaDia, rdoDia, saiDia, datas, al, ent, em } = R;
    const mDia = dias ? valor / dias : null, proj = mDia !== null ? mDia * 30 : null;
    const temEnt = ent.length || saldoIni;
    const porEq = {}; A.forEach(x => { const k = x.equipamento_id || '?'; const p = porEq[k] = porEq[k] || { e: x.e, l: 0, v: 0, n: 0 }; p.l += Number(x.litros); p.v += x.v || 0; p.n++; });
    const top = Object.values(porEq).sort((a, b) => b.l - a.l);
    /* l/h = litros_h ÷ dh; km/l = dkm ÷ litros_o (intervalos válidos da vw_equip_consumo) */
    const cEq = {}; CO.filter(x => x.unidade).forEach(x => { const k = x.equipamento_id + x.unidade; const p = cEq[k] = cEq[k] || { e: em[x.equipamento_id] || { prefixo: x.prefixo }, a: 0, b: 0, un: x.unidade, min: x.faixa_min != null ? Number(x.faixa_min) : null, max: x.faixa_max != null ? Number(x.faixa_max) : null };
      if (x.unidade === 'l/h') { p.a += Number(x.litros_h) || 0; p.b += Number(x.dh) || 0; } else { p.a += Number(x.dkm) || 0; p.b += Number(x.litros_o) || 0; } });
    const cons = Object.values(cEq).filter(x => x.b > 0).map(x => ({ ...x, m: x.a / x.b })).sort((a, b) => b.m - a.m);
    $('#dzC').innerHTML = `<div class="kpis hero dz-h">
      <div class="kpi"><span>Diesel abastecido</span><b>${nf(litros, 0)} l</b><small>${A.length} abastecimento(s) · ${dias} dia(s)</small></div>
      <div class="kpi"><span>Custo do diesel</span><b title="${brl(valor)}">${brlMi(valor)}</b><small>${mDia !== null ? brl(mDia) + '/dia com abastecimento' : 'sem preço'}</small></div>
      <div class="kpi"><span>Projeção 30 dias</span><b>${proj !== null ? brlMi(proj) : '–'}</b><small>no ritmo do período</small></div>
      <div class="kpi"><span>Consumo médio</span><b>${lh !== null ? nf(lh, 1) + ' l/h' : '–'}</b><small>máquinas com horímetro</small></div>
      <div class="kpi"><span>Saldo de diesel</span><b>${temEnt ? nf(saldoIni + entTot - saiTot, 0) + ' l' : '[a lançar]'}</b><small>${temEnt ? `entradas ${nf(entTot, 0)} l × saídas ${nf(saiTot, 0)} l no período` : 'sem entradas lançadas'}</small></div>
    </div>
    <div class="card alertas dz-al"><div class="card-h"><h3>Alertas de diesel (${al.length})</h3></div>${al.length ? al.map(([c2, t]) => `<div class="b-${c2}">${h(t)}</div>`).join('') : '<p class="muted">Sem alertas no período.</p>'}</div>
    <div class="g2 g2-igual">${cardG('dz1', 'Litros por dia: ficha × RDO', null, 270, 'Barras: fichas de abastecimento. Linha: diesel informado no RDO. Dias com RDO e sem ficha ficam fora do custo.')}${cardG('dz2', 'Litros por equipamento', null, Math.max(270, 22 * Math.min(top.length, 15) + 60), 'Os 15 que mais consumiram no período.')}</div>
    <div class="g2 g2-igual">${cardG('dz3', 'Consumo médio × faixa de referência', ['equipamentos', 'Consumo'], Math.max(260, 22 * Math.min(cons.length, 15) + 60), 'Litros ÷ horas (ou km ÷ litros) entre abastecimentos consecutivos. Vermelho: fora da faixa cadastrada por tipo.')}${cardG('dz4', 'Entradas × saídas acumuladas', null, 260, 'Entradas: notas e carregamentos da melosa. Saídas: todos os abastecimentos de diesel da obra.')}</div>
    <div class="card"><div class="card-h"><h3>Abastecimentos do período (${A.length})</h3></div><div class="tw" style="max-height:420px"><table class="grid"><thead><tr><th>Data</th><th>Hora</th><th>Equipamento</th><th class="n">Litros</th><th class="n">Horímetro / km</th><th class="n">Valor (R$)</th><th>Responsável</th></tr></thead><tbody>${A.slice().reverse().map(x => `<tr><td>${dt(x.data)}</td><td>${h((x.hora || '').slice(0, 5))}</td><td><b>${h(x.e.prefixo || '')}</b> ${h(x.e.descricao || '')}</td><td class="n">${nf(x.litros, 0)}</td><td class="n">${x.horimetro != null ? nf(x.horimetro, 1) + ' h' : x.odometro != null ? nf(x.odometro, 0) + ' km' : '<span class="neg">sem leitura</span>'}</td><td class="n">${x.v != null ? nf(x.v) : '–'}</td><td>${h(x.responsavel || '')}</td></tr>`).join('') || '<tr><td colspan="7" class="vazio">Sem abastecimentos no período.</td></tr>'}</tbody></table></div></div>`;
    const lab = datas.map(d => dt(d).slice(0, 5));
    grafico($('#dz1'), { data: { labels: lab, datasets: [
      { type: 'bar', label: 'Ficha (l)', data: datas.map(d => fichaDia[d] || 0), backgroundColor: cor('--lar'), borderRadius: 3, maxBarThickness: 18 },
      { type: 'line', label: 'RDO (l)', data: datas.map(d => rdoDia[d] ?? null), borderColor: cor('--txt'), backgroundColor: cor('--txt'), pointRadius: 2, borderWidth: 1.5, spanGaps: true }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: t => `${t.dataset.label}: ${nf(t.parsed.y, 0)} l` } } }, scales: { y: { beginAtZero: true }, x: { grid: { display: false } } } } });
    const t15 = top.slice(0, 15);
    if (!t15.length) vazioG('dz2', 'Sem abastecimentos no período.');
    else grafico($('#dz2'), { type: 'bar', data: { labels: t15.map(x => x.e.prefixo || '?'), datasets: [{ label: 'Litros', data: t15.map(x => x.l), _v: t15.map(x => x.v), backgroundColor: cor('--txt'), borderRadius: 3, maxBarThickness: 14 }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: t => `${nf(t.parsed.x, 0)} l · ${brl(t.dataset._v[t.dataIndex])}` } } }, scales: { x: { beginAtZero: true }, y: { grid: { display: false } } } } });
    const c15 = cons.slice(0, 15);
    if (!c15.length) vazioG('dz3', 'Sem intervalos de consumo calculáveis (faltam horímetro/odômetro nos abastecimentos).');
    else grafico($('#dz3'), { type: 'bar', data: { labels: c15.map(x => `${x.e.prefixo} (${x.un})`), datasets: [{ label: 'Consumo médio', data: c15.map(x => Math.round(x.m * 10) / 10), backgroundColor: c15.map(x => (x.min != null && x.m < x.min) || (x.max != null && x.m > x.max) ? cor('--er') : cor('--ok')), borderRadius: 3, maxBarThickness: 14 }] },
      options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: t => { const x = c15[t.dataIndex]; return `${nf(x.m, 1)} ${x.un}${x.min != null ? ` · faixa ${nf(x.min, 1)}–${nf(x.max, 1)}` : ' · sem faixa cadastrada'}`; } } } }, scales: { x: { beginAtZero: true }, y: { grid: { display: false } } } } });
    if (!temEnt) vazioG('dz4', 'Sem entradas lançadas. Lance as notas de diesel e os carregamentos da melosa na aba Entradas de diesel.');
    else { const eD = {}; ent.forEach(x => eD[x.data] = (eD[x.data] || 0) + Number(x.litros));
      let e1 = 0, s1 = 0;   /* saídas de toda a obra (estoque do canteiro), sem o filtro de equipamento */
      const serE = datas.map(d => (e1 += eD[d] || 0)), saida = datas.map(d => (s1 += (saiDia[d] || 0))), saldo = datas.map((d, k) => saldoIni + serE[k] - saida[k]);
      grafico($('#dz4'), { type: 'line', data: { labels: lab, datasets: [
        { label: 'Entradas acumuladas (l)', data: serE, borderColor: cor('--ok'), backgroundColor: cor('--ok'), pointRadius: 0, borderWidth: 2 },
        { label: 'Saídas acumuladas (l)', data: saida, borderColor: cor('--lar'), backgroundColor: cor('--lar'), pointRadius: 0, borderWidth: 2 },
        { label: 'Saldo (l)', data: saldo, borderColor: cor('--txt'), borderDash: [5, 4], pointRadius: 0, borderWidth: 1.5 }] },
        options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: t => `${t.dataset.label}: ${nf(t.parsed.y, 0)}` } } }, scales: { x: { grid: { display: false } } } } }); }
  };
  $('#dzB').onclick = () => go().catch(erro);
  $('#dzImp').onclick = () => importarPlanilhaPosto(() => $('#dzB').click());
  $('#dzX').onclick = () => { if (!R) return; xlsxExport('DIESEL', 'Controle de diesel', ['Data', 'Hora', 'Prefixo', 'Equipamento', 'Tipo', 'Propriedade', 'Litros', 'Horímetro', 'Odômetro', 'Valor (R$)', 'Responsável'],
    R.A.map(x => [dt(x.data), (x.hora || '').slice(0, 5), x.e.prefixo || '', x.e.descricao || '', x.e.tipo || '', L.propriedade[x.e.propriedade] || '', Number(x.litros), x.horimetro ?? '', x.odometro ?? '', x.v ?? '', x.responsavel || '']),
    { sub: [`Período: ${dt(R.ini)} a ${dt(R.fim)}`, ...R.al.map(a => 'Alerta: ' + a[1])], total: ['Total', '', '', '', '', '', R.litros, '', '', R.valor, ''] }); };
  await go();
}
function dieselEntradas(c) {
  return crud(c, { table: 'diesel_entradas', title: 'Entradas de diesel (notas e carregamentos)', doc: 'DIESEL_ENTRADAS', order: 'data', asc: false, write: 'supr', anexo: { bucket: 'comprovantes', rotulo: 'Nota fiscal (foto ou PDF)' },
    intro: 'Cada compra ou carregamento de diesel que entra no canteiro (melosa/comboio ou tanque). Com as entradas, o painel de Diesel fecha o saldo: entradas − abastecimentos.',
    cols: [{ k: 'data', l: 'Data', t: 'date', req: true, def: hoje() }, { k: 'fornecedor', l: 'Fornecedor / posto', list: ['LUBNOR', 'Posto'] }, { k: 'nota_fiscal', l: 'Nº NF' }, { k: 'litros', l: 'Litros', t: 'num', d: 1, req: true, sum: true },
      { k: 'preco_litro', l: 'Preço (R$/l)', t: 'num', d: 3 }, { k: 'valor', l: 'Valor (R$)', t: 'money', ro: true, sum: true, dica: 'Calculado: litros × preço' }, { k: 'destino_equipamento_id', l: 'Recebido por (melosa/comboio)', t: 'ref', ref: 'equip', w: 'w2' },
      { k: 'nf', l: 'NF', listOnly: true, html: true, noExp: true, v: r => r.anexo_caminho ? '<i class="ti ti-paperclip"></i>' : '<span class="badge b-av">Falta</span>' }, { k: 'observacao', l: 'Observação', t: 'area', w: 'wf', formOnly: true }] });
}

/* ================= ALIMENTAÇÃO E ALOJAMENTO (módulo do apontador) ================= */
async function pgApoio(el) {
  const ab = [{ t: 'Refeições do dia', f: refeicoesDia }, { t: 'Fechamento do mês', f: refeicoesMes }, { t: 'Quem se alimenta e onde mora', f: apoioPessoas },
    { t: 'Contratos de alimentação', f: c => contratosTab(c, 'alimentacao') }, { t: 'Alojamentos', f: alojamentos }];
  abas(el, ab);
}
async function contratoVigente(tipo, d) {
  const cs = await q(sb.from('contratos').select('*').eq('obra_id', S.obra.id).eq('tipo', tipo).in('status', ['vigente', 'encerrado'])).catch(() => []);
  return cs.filter(k => (!k.inicio || k.inicio <= d) && (!k.fim || k.fim >= d)).sort((a, b) => (b.status === 'vigente') - (a.status === 'vigente') || String(b.inicio || '').localeCompare(String(a.inicio || '')))[0] || null;
}
const REF = [['cafe', 'Café', 'coffee', 'valor_cafe'], ['almoco', 'Almoço', 'soup', 'valor_almoco'], ['jantar', 'Jantar', 'moon', 'valor_jantar']];
async function refeicoesDia(c, dataIni) {
  let d = dataIni || hoje();
  const pe = pode('campo') || S.perfil === 'almoxarife';
  const carregar = async () => {
    const [fs, rs, ex, k, nm] = await Promise.all([
      q(sb.from('funcionarios').select('id,nome,funcao,ativo,alimentacao').eq('obra_id', S.obra.id).eq('ativo', true).order('nome')),
      q(sb.from('refeicoes').select('*').eq('obra_id', S.obra.id).eq('data', d)),
      q(sb.from('refeicoes_extras').select('*').eq('obra_id', S.obra.id).eq('data', d)).catch(() => []),
      contratoVigente('alimentacao', d),
      ['admin', 'gestor'].includes(S.perfil) ? nomesPerfis() : {}
    ]);
    return { fs: fs.filter(f => f.alimentacao || rs.some(r => r.funcionario_id === f.id)), todos: fs, rs, ex, k, nm };
  };
  const desenhar = async () => {
    c.innerHTML = '<div class="vazio">Carregando…</div>';
    const D = await carregar(), mapa = Object.fromEntries(D.rs.map(r => [r.funcionario_id, r]));
    const cont = k => D.rs.filter(r => r[k]).length;
    const preco = k => D.k ? Number(D.k[REF.find(x => x[0] === k)[3]]) || 0 : 0;
    const vExtras = soma(D.ex, x => (Number(x.quantidade) || 0) * (Number(x.valor_unitario) || 0));
    const total = soma(REF, ([k]) => cont(k) * preco(k)) + vExtras;
    const semPreco = !D.k || REF.some(x => D.k[x[3]] == null);
    c.innerHTML = `<div class="bar rf-top"><button class="ic" id="rfA" aria-label="Dia anterior" title="Dia anterior"><i class="ti ti-chevron-left"></i></button><input type="date" id="rfD" value="${d}" aria-label="Data"><button class="ic" id="rfP" aria-label="Próximo dia" title="Próximo dia"><i class="ti ti-chevron-right"></i></button><button id="rfH">Hoje</button>
      <span class="muted">${D.k ? 'Contrato: ' + h(D.k.contratado) : '<span class="neg">Sem contrato de alimentação vigente: cadastre em Contratos de alimentação</span>'}</span><span class="sp"></span><button id="rfPdf"><i class="ti ti-file-type-pdf"></i>Controle do dia (PDF)</button></div>
    <div class="kpis mini">${REF.map(([k, l]) => `<div class="kpi"><span>${l}</span><b>${cont(k)}</b><small>${preco(k) ? brl(cont(k) * preco(k)) + ' (' + brl(preco(k)) + ' cada)' : 'preço [a preencher]'}</small></div>`).join('')}
      <div class="kpi"><span>Total do dia</span><b>${brl(total)}</b><small>${D.ex.length ? D.ex.length + ' extra(s) ' + brl(vExtras) : 'sem extras'}${semPreco ? ' · falta preço no contrato' : ''}</small></div></div>
    ${pe ? `<div class="bar rf-todos"><span class="muted">Marcar para todos:</span>${REF.map(([k, l]) => `<button data-todos="${k}">${l}</button>`).join('')}</div>` : ''}
    <div class="card rf-lista"><ul>${D.fs.map(f => { const r = mapa[f.id] || {}; const quem = r.registrado_por && D.nm[r.registrado_por] ? `marcado por ${D.nm[r.registrado_por]} em ${new Date(r.registrado_em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : '';
        return `<li data-f="${f.id}"><div class="rf-n"><b>${h(f.nome)}</b><small>${h(f.funcao || '')}</small></div><div class="rf-b" role="group" aria-label="Refeições de ${h(f.nome)}">${REF.map(([k, l, ic]) => `<button class="rf-t ${r[k] ? 'at' : ''}" data-k="${k}" aria-pressed="${!!r[k]}" ${pe ? '' : 'disabled'}><i class="ti ti-${ic}" aria-hidden="true"></i>${l}</button>`).join('')}</div>${quem ? `<i class="ti ti-user-check rf-q" title="${h(quem)}" aria-label="${h(quem)}"></i>` : ''}</li>`; }).join('') || '<li class="vazio">Nenhum funcionário marcado como "se alimenta". Marque na aba Quem se alimenta e onde mora.</li>'}</ul></div>
    <div class="card"><div class="card-h"><h3>Consumos extras (com autorização)</h3></div>${D.ex.length ? `<table class="grid"><tbody>${D.ex.map(x => `<tr><td>${h(x.descricao)}</td><td class="n">${nf(x.quantidade, 0)}</td><td class="n">${x.valor_unitario != null ? brl(x.valor_unitario) : '–'}</td><td class="n">${brl((Number(x.quantidade) || 0) * (Number(x.valor_unitario) || 0))}</td><td>${h(x.autorizado_por || '')}</td>${pe ? `<td><button class="lk rfxDel" data-id="${x.id}">Excluir</button></td>` : ''}</tr>`).join('')}</tbody></table>` : '<p class="muted">Nenhum extra no dia.</p>'}
     ${pe ? `<div class="bar rf-ex" style="margin-top:10px"><input id="rxD" placeholder="Descrição (ex.: marmita visitante)"><input id="rxQ" type="number" step="1" min="1" value="1" aria-label="Quantidade" style="width:80px"><input id="rxV" type="number" step="any" placeholder="Valor unit. (R$)" style="width:140px"><input id="rxA" placeholder="Autorizado por"><button id="rxS">Adicionar extra</button></div>` : ''}</div>`;
    const ir = n => { d = n; desenhar().catch(erro); };
    $('#rfA').onclick = () => ir(addDias(d, -1)); $('#rfP').onclick = () => ir(addDias(d, 1)); $('#rfH').onclick = () => ir(hoje()); $('#rfD').onchange = e => e.target.value && ir(e.target.value);
    const gravar = async (fid, patch) => {
      const atual = mapa[fid];
      const v = { obra_id: S.obra.id, data: d, funcionario_id: fid, contrato_id: D.k ? D.k.id : null, cafe: false, almoco: false, jantar: false, ...(atual ? { cafe: atual.cafe, almoco: atual.almoco, jantar: atual.jantar } : {}), ...patch };
      if (atual && !v.cafe && !v.almoco && !v.jantar) { await q(sb.from('refeicoes').delete().eq('id', atual.id)); delete mapa[fid]; D.rs = D.rs.filter(r => r.id !== atual.id); return; }
      const r = await q(sb.from('refeicoes').upsert(v, { onConflict: 'funcionario_id,data' }).select().single()); mapa[fid] = r; D.rs = D.rs.filter(x => x.funcionario_id !== fid).concat(r);
    };
    $$('.rf-t', c).forEach(b => b.onclick = async () => {
      const li = b.closest('li'), k = b.dataset.k, on = !b.classList.contains('at');
      b.classList.toggle('at', on); b.setAttribute('aria-pressed', on); b.disabled = true;
      try { await gravar(li.dataset.f, { [k]: on }); atualizarTotais(); } catch (e) { b.classList.toggle('at', !on); b.setAttribute('aria-pressed', !on); erro(e); } finally { b.disabled = false; }
    });
    const atualizarTotais = () => { $$('.kpis.mini .kpi', c).forEach((kp, i) => { if (i < 3) { const [k] = REF[i]; $('b', kp).textContent = cont(k); if (preco(k)) $('small', kp).textContent = `${brl(cont(k) * preco(k))} (${brl(preco(k))} cada)`; } else { $('b', kp).textContent = brl(soma(REF, ([k]) => cont(k) * preco(k)) + vExtras); } }); };
    $$('[data-todos]', c).forEach(b => b.onclick = async () => { const k = b.dataset.todos; const liga = D.fs.some(f => !(mapa[f.id] || {})[k]);
      try { for (const f of D.fs) if (!!(mapa[f.id] || {})[k] !== liga) await gravar(f.id, { [k]: liga }); toast(`${REF.find(x => x[0] === k)[1]}: ${liga ? 'marcado' : 'desmarcado'} para todos`, 'ok'); desenhar().catch(erro); } catch (e) { erro(e); } });
    if ($('#rxS')) $('#rxS').onclick = async () => { try { const ds = $('#rxD').value.trim(); if (!ds) throw new Error('Informe a descrição do extra.'); await q(sb.from('refeicoes_extras').insert({ obra_id: S.obra.id, data: d, contrato_id: D.k ? D.k.id : null, descricao: ds, quantidade: Number($('#rxQ').value) || 1, valor_unitario: num($('#rxV').value), autorizado_por: $('#rxA').value.trim() || null })); toast('Extra lançado', 'ok'); desenhar().catch(erro); } catch (e) { erro(e); } };
    $$('.rfxDel', c).forEach(b => b.onclick = () => confirma('Excluir este extra?', async () => { await q(sb.from('refeicoes_extras').delete().eq('id', b.dataset.id)); desenhar().catch(erro); }));
    $('#rfPdf').onclick = () => { try { refeicoesPdf(d, D, mapa); } catch (e) { erro(e); } };
  };
  await desenhar();
}
/* controle diário no modelo do fornecedor: nº, colaborador, função, café/almoço/jantar, extras, totalizador e assinaturas */
function refeicoesPdf(d, D, mapa) {
  if (!LIB_OK.pdf()) { toast('Preparando o PDF…'); return libs('pdf').then(() => refeicoesPdf(d, D, mapa)).catch(erro); }
  const P = pdfNovo(`Controle de alimentação – ${dt(d)}`, false);
  const pr = k => D.k ? Number(D.k[REF.find(x => x[0] === k)[3]]) || null : null;
  P.texto(`Fornecedor: ${D.k ? D.k.contratado : '[a preencher]'} · Valores por refeição: café ${pr('cafe') ? brl(pr('cafe')) : '[a preencher]'} · almoço ${pr('almoco') ? brl(pr('almoco')) : '[a preencher]'} · jantar ${pr('jantar') ? brl(pr('jantar')) : '[a preencher]'}`, { s: 9 });
  P.tabela(['Nº', 'Colaborador', 'Função', 'Café', 'Almoço', 'Jantar'], D.fs.map((f, i) => { const r = mapa[f.id] || {}; return [String(i + 1), f.nome, f.funcao || '', r.cafe ? 'X' : '', r.almoco ? 'X' : '', r.jantar ? 'X' : '']; }),
    { cols: { 0: { cellWidth: 9 }, 3: { halign: 'center', cellWidth: 16 }, 4: { halign: 'center', cellWidth: 16 }, 5: { halign: 'center', cellWidth: 16 } }, fs: 8 });
  if (D.ex.length) P.tabela(['Extra', 'Qtd', 'Valor unit. (R$)', 'Total (R$)', 'Autorizado por'], D.ex.map(x => [x.descricao, nf(x.quantidade, 0), x.valor_unitario != null ? nf(x.valor_unitario) : '', nf((Number(x.quantidade) || 0) * (Number(x.valor_unitario) || 0)), x.autorizado_por || '']));
  const n = k => D.rs.filter(r => r[k]).length, vx = soma(D.ex, x => (Number(x.quantidade) || 0) * (Number(x.valor_unitario) || 0));
  P.tabela(['Totalizador', 'Café', 'Almoço', 'Jantar', 'Extras', 'Total do dia'], [
    ['Quantidade', String(n('cafe')), String(n('almoco')), String(n('jantar')), String(D.ex.length), ''],
    ['Valor (R$)', ...REF.map(([k]) => pr(k) ? nf(n(k) * pr(k)) : '[a preencher]'), nf(vx), nf(soma(REF, ([k]) => n(k) * (pr(k) || 0)) + vx)]]);
  P.texto('Somente são pagas as refeições registradas no controle diário da obra. Consumos extras dependem de autorização prévia.', { s: 8 });
  P.assinaturas(['Fornecedor', 'Conferência – NIEMAIA', 'Engenheiro gestor']);
  P.salvar(`ALIMENTACAO_${d}`);
}
async function refeicoesMes(c) {
  const m0 = hoje().slice(0, 7);
  c.innerHTML = `<div class="bar"><label>Mês <input type="month" id="rmM" value="${m0}"></label><button class="pri" id="rmB">Atualizar</button><span class="sp"></span><button id="rmX">Excel</button><button id="rmP">PDF</button></div><div id="rmC"><div class="vazio">Carregando…</div></div>`;
  let R = null;
  const go = async () => {
    const m = $('#rmM').value || m0, ini = m + '-01', fim = fimMes(m);
    const [rs, val, ex, fs] = await Promise.all([
      q(sb.from('refeicoes').select('data,funcionario_id,cafe,almoco,jantar').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim)),
      q(sb.from('vw_refeicoes_valor').select('data,funcionario_id,valor').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim)).catch(() => []),
      q(sb.from('refeicoes_extras').select('data,descricao,quantidade,valor_unitario').eq('obra_id', S.obra.id).gte('data', ini).lte('data', fim)).catch(() => []),
      q(sb.from('funcionarios').select('id,nome,funcao').eq('obra_id', S.obra.id))
    ]);
    const fm = Object.fromEntries(fs.map(f => [f.id, f]));
    const dias = []; for (let d = ini; d <= fim; d = addDias(d, 1)) dias.push(d);
    const vd = {}; val.forEach(v => vd[v.data] = (vd[v.data] || 0) + (Number(v.valor) || 0));
    const xd = {}; ex.forEach(x => xd[x.data] = (xd[x.data] || 0) + (Number(x.quantidade) || 0) * (Number(x.valor_unitario) || 0));
    const linhas = dias.map(d => { const r = rs.filter(x => x.data === d); return [d, r.filter(x => x.cafe).length, r.filter(x => x.almoco).length, r.filter(x => x.jantar).length, xd[d] || 0, (vd[d] || 0) + (xd[d] || 0)]; }).filter(l => l[1] || l[2] || l[3] || l[4]);
    const pp = {}; rs.forEach(r => { const p = pp[r.funcionario_id] = pp[r.funcionario_id] || [0, 0, 0, 0]; p[0] += r.cafe; p[1] += r.almoco; p[2] += r.jantar; });
    val.forEach(v => { if (pp[v.funcionario_id]) pp[v.funcionario_id][3] += Number(v.valor) || 0; });
    const pessoas = Object.entries(pp).map(([id, p]) => [fm[id] ? fm[id].nome : '?', fm[id] ? fm[id].funcao || '' : '', ...p]).sort((a, b) => a[0].localeCompare(b[0]));
    R = { m, linhas, pessoas, tot: [soma(linhas, l => l[1]), soma(linhas, l => l[2]), soma(linhas, l => l[3]), soma(linhas, l => l[4]), soma(linhas, l => l[5])] };
    $('#rmC').innerHTML = `<div class="kpis mini"><div class="kpi"><span>Cafés</span><b>${R.tot[0]}</b></div><div class="kpi"><span>Almoços</span><b>${R.tot[1]}</b></div><div class="kpi"><span>Jantares</span><b>${R.tot[2]}</b></div><div class="kpi"><span>Total do mês</span><b>${brl(R.tot[4])}</b><small>extras ${brl(R.tot[3])} · ${linhas.length} dia(s)</small></div></div>
     ${cardG('rmG', 'Valor por dia (R$)', null, 220)}
     <div class="g2 g2-igual"><div class="card"><div class="card-h"><h3>Por dia</h3></div><div class="tw" style="box-shadow:none;max-height:420px"><table class="grid"><thead><tr><th>Data</th><th class="n">Café</th><th class="n">Almoço</th><th class="n">Jantar</th><th class="n">Extras (R$)</th><th class="n">Total (R$)</th></tr></thead><tbody>${linhas.map(l => `<tr><td>${dt(l[0])}</td><td class="n">${l[1]}</td><td class="n">${l[2]}</td><td class="n">${l[3]}</td><td class="n">${nf(l[4])}</td><td class="n">${nf(l[5])}</td></tr>`).join('') || '<tr><td colspan="6" class="vazio">Sem refeições no mês.</td></tr>'}</tbody><tfoot><tr><td>Total</td>${R.tot.map((v, i) => `<td class="n">${i < 3 ? v : nf(v)}</td>`).join('')}</tr></tfoot></table></div></div>
     <div class="card"><div class="card-h"><h3>Por colaborador</h3></div><div class="tw" style="box-shadow:none;max-height:420px"><table class="grid"><thead><tr><th>Colaborador</th><th class="n">Café</th><th class="n">Almoço</th><th class="n">Jantar</th><th class="n">Valor (R$)</th></tr></thead><tbody>${pessoas.map(p => `<tr><td>${h(p[0])}<br><small class="muted">${h(p[1])}</small></td><td class="n">${p[2]}</td><td class="n">${p[3]}</td><td class="n">${p[4]}</td><td class="n">${nf(p[5])}</td></tr>`).join('') || '<tr><td colspan="5" class="vazio">–</td></tr>'}</tbody></table></div></div></div>`;
    if (!linhas.length) vazioG('rmG', 'Sem refeições registradas no mês.');
    else grafico($('#rmG'), { type: 'bar', data: { labels: linhas.map(l => dt(l[0]).slice(0, 5)), datasets: [{ label: 'R$', data: linhas.map(l => l[5]), backgroundColor: cor('--lar'), borderRadius: 3, maxBarThickness: 20 }] }, options: { maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: t => brl(t.parsed.y) } } }, scales: { y: { beginAtZero: true, ticks: { callback: brlK } }, x: { grid: { display: false } } } } });
  };
  $('#rmB').onclick = () => go().catch(erro);
  const head = ['Data', 'Café', 'Almoço', 'Jantar', 'Extras (R$)', 'Total (R$)'];
  $('#rmX').onclick = () => R && xlsxExport('ALIMENTACAO_MES', 'Fechamento de alimentação', head, R.linhas.map(l => [dt(l[0]), ...l.slice(1)]), { sub: [`Mês: ${R.m.slice(5)}/${R.m.slice(0, 4)}`], total: ['Total', ...R.tot] });
  $('#rmP').onclick = () => { if (!R) return; if (!LIB_OK.pdf()) return libs('pdf').then(() => $('#rmP').click()).catch(erro); const P = pdfNovo(`Fechamento de alimentação – ${R.m.slice(5)}/${R.m.slice(0, 4)}`, false);
    P.tabela(head, R.linhas.map(l => [dt(l[0]), String(l[1]), String(l[2]), String(l[3]), nf(l[4]), nf(l[5])]), { foot: ['Total', String(R.tot[0]), String(R.tot[1]), String(R.tot[2]), nf(R.tot[3]), nf(R.tot[4])] });
    P.tabela(['Colaborador', 'Função', 'Café', 'Almoço', 'Jantar', 'Valor (R$)'], R.pessoas.map(p => [p[0], p[1], String(p[2]), String(p[3]), String(p[4]), nf(p[5])]));
    P.assinaturas(['Fornecedor', 'Conferência – NIEMAIA', 'Engenheiro gestor']); P.salvar('ALIMENTACAO_MES'); };
  await go();
}
async function apoioPessoas(c) {
  const ed = pode('planejar');
  const [fs, aloj] = await Promise.all([q(sb.from('funcionarios').select('id,nome,funcao,ativo,alimentacao,alojamento_contrato_id').eq('obra_id', S.obra.id).order('nome')),
    q(sb.from('contratos').select('id,contratado,endereco_imovel,vagas,status').eq('obra_id', S.obra.id).eq('tipo', 'alojamento').neq('status', 'encerrado')).catch(() => [])]);
  const at = fs.filter(f => f.ativo);
  c.innerHTML = `<p class="muted">Marque quem se alimenta pela obra (entra na lista de Refeições do dia) e em qual alojamento a pessoa mora. Para incluir alguém, cadastre em Mão de obra → Funcionários.</p>
  <div class="bar"><input class="busca" id="apB" placeholder="Buscar" aria-label="Buscar"><span class="sp"></span><span class="muted">${at.filter(f => f.alimentacao).length} de ${at.length} se alimentam · ${at.filter(f => f.alojamento_contrato_id).length} alojados</span></div>
  <div class="tw"><table class="grid"><thead><tr><th>Nome</th><th>Função</th><th>Se alimenta</th><th>Alojamento</th></tr></thead><tbody>${at.map(f => `<tr data-f="${f.id}"><td>${h(f.nome)}</td><td>${h(f.funcao || '')}</td>
    <td><label class="chk"><input type="checkbox" class="apA" ${f.alimentacao ? 'checked' : ''} ${ed ? '' : 'disabled'}><span>Sim</span></label></td>
    <td><select class="apJ" ${ed ? '' : 'disabled'} aria-label="Alojamento de ${h(f.nome)}"><option value="">Não alojado</option>${aloj.map(a => `<option value="${a.id}" ${a.id === f.alojamento_contrato_id ? 'selected' : ''}>${h(a.endereco_imovel || a.contratado)}</option>`).join('')}</select></td></tr>`).join('') || '<tr><td colspan="4" class="vazio">Nenhum funcionário ativo.</td></tr>'}</tbody></table></div>`;
  $('#apB').oninput = e => { const b = e.target.value.toLowerCase(); $$('tbody tr', c).forEach(tr => tr.hidden = b && !tr.textContent.toLowerCase().includes(b)); };
  $$('.apA', c).forEach(i => i.onchange = async () => { try { await q(sb.from('funcionarios').update({ alimentacao: i.checked }).eq('id', i.closest('tr').dataset.f)); toast('Salvo', 'ok'); } catch (e) { i.checked = !i.checked; erro(e); } });
  $$('.apJ', c).forEach(s => s.onchange = async () => { try { await q(sb.from('funcionarios').update({ alojamento_contrato_id: s.value || null }).eq('id', s.closest('tr').dataset.f)); toast('Salvo', 'ok'); } catch (e) { erro(e); } });
}
async function alojamentos(c) {
  c.innerHTML = '<div id="ajR"></div><div id="ajC"></div>';
  const [cs, fs] = await Promise.all([q(sb.from('contratos').select('*').eq('obra_id', S.obra.id).eq('tipo', 'alojamento')).catch(() => []), q(sb.from('funcionarios').select('nome,alojamento_contrato_id,ativo').eq('obra_id', S.obra.id))]);
  const vig = cs.filter(k => k.status === 'vigente');
  $('#ajR').innerHTML = vig.length ? `<div class="kpis mini">${vig.map(k => { const n = fs.filter(f => f.ativo && f.alojamento_contrato_id === k.id).length; return `<div class="kpi"><span>${h(k.endereco_imovel || k.contratado)}</span><b>${n}${k.vagas ? ' / ' + k.vagas : ''} pessoa(s)</b><small>${k.valor_mensal ? brl(k.valor_mensal) + '/mês' : k.valor_unitario ? brl(k.valor_unitario) + ' por ' + (k.unidade || 'diária') : 'valor [a preencher]'}${k.fim ? ' · até ' + dt(k.fim) : ''}</small></div>`; }).join('')}</div>` : '';
  await contratosTab($('#ajC'), 'alojamento');
}

/* ===== Importação da planilha oficial do posto (Controle de Abastecimentos por Centro de Custo) =====
   Planilha = fonte. O site só acrescenta o que falta (chave: vale + combustível + equipamento), então reimportar não duplica.
   Centro de custo → obra/CC do site; placa do comboio no CC de uma obra → entrada de diesel do comboio; demais → abastecimento. */
const COMB_POSTO = s => { s = semAcento(s); if (/arla/.test(s)) return 'arla32'; if (/s ?500/.test(s)) return 'diesel_s500'; if (/diesel|s ?10/.test(s)) return 'diesel_s10'; if (/gasol/.test(s)) return 'gasolina'; if (/oleo/.test(s)) return 'oleo_lubrificante'; return null; };
const chavePlaca = s => semAcento(s).toUpperCase().replace(/[^A-Z0-9]/g, '');
function ccParaObra(cc) {
  const s = semAcento(cc);
  const por = cod => S.obras.find(o => o.codigo === cod);
  if (/usina/.test(s)) return por('USINA');
  if (/polo/.test(s)) return por('POLO');
  if (/pavimenta.*sousa|ruas/.test(s)) return por('RUAS');
  if (/alca/.test(s)) return por('ALCA');
  return null;
}
function lerPlanilhaPosto(wb) {
  const nome = wb.SheetNames.find(n => semAcento(n).startsWith('lancamento')) || wb.SheetNames[0];
  const aoa = XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: null });
  const ih = aoa.findIndex(r => r && r.some(c => semAcento(c) === 'centro de custo') && r.some(c => semAcento(c).startsWith('litros')));
  if (ih < 0) throw new Error('Não achei o cabeçalho (Data, Nº Cupom, Placa, Litros, Centro de Custo) na aba Lançamentos.');
  const H = aoa[ih].map(semAcento), col = re => H.findIndex(x => re.test(x));
  const C = { data: col(/^data/), vale: col(/cupom|requisi/), placa: col(/placa|prefixo/), veic: col(/veiculo|equipamento/), mot: col(/motorista|operador/), comb: col(/combust/), hor: col(/hodometro|horimetro/), lit: col(/^litros/), val: col(/valor total/), cc: col(/centro de custo/), obs: col(/observa/) };
  return aoa.slice(ih + 1).filter(r => r && r[C.data] != null && num(r[C.lit])).map(r => ({
    data: normData(r[C.data]), vale: String(r[C.vale] ?? '').trim(), placa: String(r[C.placa] ?? '').trim(), veic: String(r[C.veic] ?? '').trim(), mot: r[C.mot] ? String(r[C.mot]).trim() : null,
    comb: COMB_POSTO(r[C.comb]), combTxt: r[C.comb], hor: num(r[C.hor]), litros: +r[C.lit], valor: num(r[C.val]), cc: String(r[C.cc] ?? '').trim(), obs: r[C.obs] ? String(r[C.obs]).trim() : null }));
}
async function importarPlanilhaPosto(depois) {
  const box = document.createElement('div');
  box.innerHTML = `<p class="muted">Use a planilha oficial <b>Controle de Abastecimentos – [mês]</b> do posto. O site lança só o que ainda não tem: <b>reimportar a mesma planilha não duplica</b>. Centros de custo fora das obras do site são ignorados e listados.</p>
   <input type="file" accept=".xlsx,.xls" id="ipF"><div id="ipR" style="margin-top:var(--s3)"></div>`;
  let plano = null;
  $('#ipF', box).onchange = async e => {
    const f = e.target.files[0]; if (!f) return; $('#ipR', box).innerHTML = '<div class="vazio">Lendo…</div>';
    try { await libs('xlsx'); plano = await planoPosto(lerPlanilhaPosto(XLSX.read(await f.arrayBuffer()))); $('#ipR', box).innerHTML = resumoPlano(plano); }
    catch (er) { plano = null; $('#ipR', box).innerHTML = `<div class="vazio">${h(er.message || er)}</div>`; }
  };
  modal('Importar planilha do posto', box, [{ t: 'Cancelar' }, '|', { t: 'Lançar no site', c: 'pri', f: async () => {
    if (!plano) { toast('Escolha a planilha primeiro.', 'erro'); return false; }
    const n = await executarPlano(plano, box); toast(`Planilha importada: ${n.ab} abastecimento(s), ${n.ent} entrada(s) do comboio${n.eq ? `, ${n.eq} equipamento(s) cadastrado(s)` : ''}${n.up ? `, ${n.up} nº de vale atualizado(s)` : ''}`, 'ok'); depois && depois();
  } }]);
}
async function planoPosto(L) {
  const ids = S.obras.map(o => o.id);
  const [eqs, abs, ents] = await Promise.all([
    q(sb.from('equipamentos').select('id,obra_id,prefixo,placa,descricao,tipo').in('obra_id', ids)),
    q(sb.from('abastecimentos').select('id,obra_id,data,litros,combustivel,documento').in('obra_id', ids).like('documento', 'Vale %')),
    q(sb.from('diesel_entradas').select('id,obra_id,data,litros,nota_fiscal').in('obra_id', ids).like('nota_fiscal', 'Vale %')).catch(() => [])
  ]);
  const porPlaca = {}; eqs.forEach(e => { [e.placa, e.prefixo, (e.prefixo || '').replace(/^CB-/, '')].forEach(k => { const c = chavePlaca(k); if (c && !porPlaca[c]) porPlaca[c] = e; }); });
  const ehComboio = e => e && /comboio|melosa/.test(semAcento((e.tipo || '') + ' ' + (e.descricao || '') + ' ' + e.prefixo));
  /* chave = obra + vale + produto; conta quantas linhas já existem para não duplicar nem perder linhas repetidas do mesmo vale */
  const jaAb = {}; abs.forEach(a => { const k = `${a.obra_id}|${a.documento}|${a.combustivel}`; jaAb[k] = (jaAb[k] || 0) + 1; }); const jaEnt = new Set(ents.map(x => x.nota_fiscal));
  /* linha sem nº de vale entra como «Vale s/nº»; quando a planilha trouxer o número, o site troca o documento em vez de lançar de novo */
  const semVale = v => !/\d/.test(v || ''), achaSN = (lista, r, ob, campo, extra) => lista.find(x => !x._usado && x.obra_id === ob.id && x.data === r.data && Math.abs(+x.litros - r.litros) < 0.6 && /^Vale s\/n/.test(x[campo]) && (!extra || extra(x)));
  const P = { eqs, novosEq: {}, ab: [], ent: [], upAb: [], upEnt: [], ja: 0, fora: {}, semComb: [] };
  for (const r of L) {
    const ob = ccParaObra(r.cc); if (!ob) { P.fora[r.cc || '(sem centro de custo)'] = (P.fora[r.cc || '(sem centro de custo)'] || 0) + r.litros; continue; }
    if (!r.comb) { P.semComb.push(r); continue; }
    const sv = semVale(r.vale), doc = sv ? `Vale s/nº ${r.data.slice(8, 10)}/${r.data.slice(5, 7)} ${chavePlaca(r.placa) || 'TAMBOR'} ${nf(r.litros, 1)} l` : 'Vale ' + r.vale, preco = r.valor != null ? Math.round(r.valor / r.litros * 1000) / 1000 : null;
    let e = porPlaca[chavePlaca(r.placa)];
    if (ehComboio(e) && ob.codigo !== 'USINA') {
      if (jaEnt.has(doc)) { P.ja++; continue; }
      const sn = !sv && achaSN(ents, r, ob, 'nota_fiscal'); if (sn) { sn._usado = true; P.upEnt.push({ id: sn.id, nota_fiscal: doc, preco_litro: preco }); jaEnt.add(doc); continue; }
      P.ent.push({ obra_id: ob.id, data: r.data, fornecedor: 'Posto Frei Damião 3', nota_fiscal: doc, litros: r.litros, preco_litro: preco, destino_equipamento_id: e.id, observacao: 'Importado da planilha oficial do posto' + (r.obs ? ' · ' + r.obs : '') });
      jaEnt.add(doc); continue;
    }
    const tambor = !r.placa || /^tambor/i.test(r.placa) || (ehComboio(e) && ob.codigo === 'USINA');   /* carga do comboio no CC Usina = tambores da usina */
    const k = tambor ? 'TAMBOR-' + ob.codigo : (e ? null : chavePlaca(r.placa));
    if (tambor) e = eqs.find(x => x.prefixo === k) || null;
    if (!e) { P.novosEq[k] = P.novosEq[k] || { obra_id: ob.id, prefixo: k, descricao: tambor ? `Tambores de combustível – ${ob.codigo} (abastecimento no posto)` : (r.veic || k), tipo: tambor ? 'Tanque/tambor' : 'Veículo', placa: tambor ? null : r.placa, propriedade: 'proprio', status: 'operando', observacao: 'Cadastrado pela importação da planilha do posto – conferir tipo e propriedade' }; }
    const eid = e ? e.id : null, chave = `${ob.id}|${doc}|${r.comb}`;
    if (jaAb[chave] > 0) { jaAb[chave]--; P.ja++; continue; }
    const sn = !sv && achaSN(abs, r, ob, 'documento', x => x.combustivel === r.comb); if (sn) { sn._usado = true; P.upAb.push({ id: sn.id, documento: doc, preco_litro: preco }); continue; }
    P.ab.push({ _novo: e ? null : k, obra_id: ob.id, data: r.data, equipamento_id: eid, combustivel: r.comb, litros: Math.round(r.litros * 10) / 10, preco_litro: preco, origem: 'Posto Frei Damião 3', documento: doc, responsavel: r.mot,
      horimetro: null, observacao: [tambor && r.veic ? 'Uso: ' + r.veic : null, ehComboio(porPlaca[chavePlaca(r.placa)]) ? 'Carga levada pelo comboio ' + r.placa : null, r.hor ? 'Hodôm./horím. ' + r.hor : null, r.obs, 'Importado da planilha oficial do posto'].filter(Boolean).join(' · '), _cod: ob.codigo, _valor: r.valor });
  }
  return P;
}
function resumoPlano(P) {
  const por = {}; P.ab.forEach(a => { const o = por[a._cod] = por[a._cod] || { n: 0, l: 0, v: 0 }; o.n++; o.l += a.litros; o.v += a._valor || 0; });
  const ent = soma(P.ent, x => x.litros), nEq = Object.keys(P.novosEq).length;
  return `<table class="tab"><thead><tr><th>O que vai entrar</th><th class="num">Linhas</th><th class="num">Litros</th><th class="num">R$</th></tr></thead><tbody>
   ${Object.entries(por).map(([k, o]) => `<tr><td>Abastecimentos – ${h(k)}</td><td class="num">${o.n}</td><td class="num">${nf(o.l, 1)}</td><td class="num">${nf(o.v)}</td></tr>`).join('')}
   ${P.ent.length ? `<tr><td>Entradas no comboio</td><td class="num">${P.ent.length}</td><td class="num">${nf(ent, 1)}</td><td class="num">–</td></tr>` : ''}
   <tr><td class="muted">Já estavam no site (ignorados)</td><td class="num">${P.ja}</td><td></td><td></td></tr></tbody></table>
   ${P.upAb.length + P.upEnt.length ? `<p class="muted">${P.upAb.length + P.upEnt.length} lançamento(s) que estavam sem nº de vale recebem o número agora (sem lançar de novo).</p>` : ''}
   ${nEq ? `<h4 style="margin:var(--s3) 0 var(--s1)">Placas/prefixos que o site ainda não conhece</h4><p class="muted">Ligue a um equipamento já cadastrado ou deixe «Cadastrar novo».</p>
    <table class="tab"><tbody>${Object.values(P.novosEq).map(n => `<tr><td><b>${h(n.prefixo)}</b> <small class="muted">${h(n.descricao)}</small></td><td><select class="ipLig" data-k="${h(n.prefixo)}"><option value="">Cadastrar novo</option>${P.eqs.filter(e => !/^TAMBOR/.test(e.prefixo)).sort((a, b) => (a.obra_id === n.obra_id ? 0 : 1) - (b.obra_id === n.obra_id ? 0 : 1) || (a.prefixo < b.prefixo ? -1 : 1)).map(e => `<option value="${e.id}">${h(e.prefixo)} – ${h(e.descricao || '')}</option>`).join('')}</select></td></tr>`).join('')}</tbody></table>` : ''}
   ${Object.keys(P.fora).length ? `<p class="muted">Centros de custo fora das obras do site (não lançados): ${Object.entries(P.fora).map(([k, l]) => `${h(k)} (${nf(l, 1)} l)`).join('; ')}.</p>` : ''}
   ${P.semComb.length ? `<p class="muted">${P.semComb.length} linha(s) com produto não reconhecido (não lançadas).</p>` : ''}
   ${!P.ab.length && !P.ent.length && !P.upAb.length && !P.upEnt.length ? '<div class="vazio">Nada novo: tudo desta planilha já está no site.</div>' : ''}`;
}
async function executarPlano(P, box) {
  const lig = {}; box && $$('.ipLig', box).forEach(x => { if (x.value) lig[x.dataset.k] = x.value; });
  const novos = Object.values(P.novosEq).filter(n => !lig[n.prefixo]), mapa = { ...lig };
  if (novos.length) (await q(sb.from('equipamentos').insert(novos).select('id,prefixo'))).forEach(e => mapa[e.prefixo] = e.id);
  const ab = P.ab.map(({ _novo, _cod, _valor, ...a }) => ({ ...a, equipamento_id: a.equipamento_id || mapa[_novo] }));
  for (let i = 0; i < ab.length; i += 200) await q(sb.from('abastecimentos').insert(ab.slice(i, i + 200)));
  if (P.ent.length) await q(sb.from('diesel_entradas').insert(P.ent));
  for (const u of P.upAb) { const { id, ...v } = u; await q(sb.from('abastecimentos').update(v).eq('id', id)); }
  for (const u of P.upEnt) { const { id, ...v } = u; await q(sb.from('diesel_entradas').update(v).eq('id', id)); }
  S.ref = {};
  return { ab: ab.length, ent: P.ent.length, eq: novos.length, up: P.upAb.length + P.upEnt.length };
}
