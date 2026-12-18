/* ================= VISÃO GERAL DAS OBRAS =================
   Consolida as obras liberadas ao usuário: valores do contrato, execução, medição, custo/resultado, prazo e planejamento.
   Fonte única: vw_obra_resumo (mesmos números do Painel de cada obra). Produção mensal = memória de cálculo + CBUQ × preço da planilha. */
const GERAL_OBRA = { codigo: 'GERAL', nome: 'Visão geral das obras' };
const MES_TXT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const mesLbl = m => MES_TXT[+m.slice(5, 7) - 1] + '/' + m.slice(2, 4);
const brlMi = v => Math.abs(Number(v) || 0) >= 1e6 ? 'R$ ' + nf(v / 1e6, 2) + ' mi' : brl(v || 0);
const nnG = v => (v === null || v === undefined || v === '' ? null : Number(v));

async function dadosGeral() {
  const obras = obrasReais(), ccs = S.obras.filter(ehCC);
  const ini = (() => { const d = new Date(hoje() + 'T12:00:00'); d.setDate(1); d.setMonth(d.getMonth() - 5); return d.toISOString().slice(0, 10); })();   /* últimos 6 meses */
  const perfis = await Promise.all(obras.map(o => o.id === S.obra.id ? S.perfil : q(sb.rpc('perfil_obra', { p_obra: o.id })).catch(() => null)));
  const podeC = Object.fromEntries(obras.map((o, i) => [o.id, PODE.custos.includes(perfis[i])]));
  const idsC = obras.filter(o => podeC[o.id]).map(o => o.id);
  let ccCustos = [];
  const [R, rdos, eap, meds, pend, mem, cbuq, itens, custos] = await Promise.all([
    q(sb.from('vw_obra_resumo').select('*')),
    q(sb.from('rdo').select('obra_id,data,status').order('data')),
    q(sb.from('vw_eap_avanco').select('obra_id,codigo,nome,frente,inicio_previsto,fim_previsto,status,percentual,peso_valor').order('ordem')).catch(() => []),
    q(sb.from('medicoes').select('obra_id,numero,status,periodo_inicio,periodo_fim,data_envio').order('numero')).catch(() => []),
    q(sb.from('pendencias').select('obra_id,status,prazo')).catch(() => []),
    q(sb.from('memoria_calculo').select('obra_id,orcamento_item_id,quantidade,data').gte('data', ini)),
    q(sb.from('producao_cbuq').select('obra_id,orcamento_item_id,data,area,massa_teorica').gte('data', ini)).catch(() => []),
    q(sb.from('orcamento_itens').select('id,obra_id,unidade,preco_unitario').eq('ativo', true)),
    idsC.length ? q(sb.from('vw_custo_real').select('obra_id,data,valor').in('obra_id', idsC)).catch(() => []) : [],
    ccs.length ? q(sb.from('vw_custo_real').select('obra_id,data,categoria,valor').in('obra_id', ccs.map(o => o.id))).catch(() => []) : []
  ]).then(r => { ccCustos = r.pop() || []; return r; });
  return { obras, ccs, ccCustos, perfis, podeC, ini, R: R || [], rdos, eap, meds, pend, mem, cbuq, itens, custos: (custos || []).filter(c => podeC[c.obra_id]) };
}

function indicadoresGeral(D) {
  const pu = Object.fromEntries(D.itens.map(i => [i.id, i]));
  const meses = []; for (let m = D.ini.slice(0, 7); m <= hoje().slice(0, 7);) { meses.push(m); const d = new Date(m + '-15T12:00:00'); d.setMonth(d.getMonth() + 1); m = d.toISOString().slice(0, 7); }
  const O = D.obras.map(o => {
    const R = D.R.find(r => r.obra_id === o.id) || {};
    const rd = D.rdos.filter(r => r.obra_id === o.id), ult = rd.length ? rd[rd.length - 1].data : null;
    const at = D.eap.filter(a => a.obra_id === o.id && a.status !== 'marco');
    const atras = at.filter(a => a.fim_previsto && a.fim_previsto < hoje() && (Number(a.percentual) || 0) < 100);
    const prox = at.filter(a => a.inicio_previsto && a.inicio_previsto >= hoje() && a.inicio_previsto <= addDias(hoje(), 15));
    const semData = at.filter(a => !a.inicio_previsto || !a.fim_previsto).length;
    const meds = D.meds.filter(m => m.obra_id === o.id), ultMed = meds[meds.length - 1] || null;
    const prodMes = Object.fromEntries(meses.map(m => [m, 0]));
    D.mem.filter(m => m.obra_id === o.id).forEach(m => { const it = pu[m.orcamento_item_id], k = String(m.data).slice(0, 7); if (it && k in prodMes) prodMes[k] += (Number(m.quantidade) || 0) * (Number(it.preco_unitario) || 0); });
    D.cbuq.filter(c => c.obra_id === o.id).forEach(c => { const it = pu[c.orcamento_item_id], k = String(c.data).slice(0, 7); if (it && k in prodMes) prodMes[k] += (String(it.unidade).toLowerCase() === 't' ? Number(c.massa_teorica) || 0 : Number(c.area) || 0) * (Number(it.preco_unitario) || 0); });
    const custoMes = Object.fromEntries(meses.map(m => [m, 0]));
    D.custos.filter(c => c.obra_id === o.id).forEach(c => { const k = String(c.data || '').slice(0, 7); if (k in custoMes) custoMes[k] += Number(c.valor) || 0; });
    const contrato = nnG(R.contrato_atualizado) || nnG(o.valor_contrato) || 0, exec = nnG(R.valor_executado) || 0, medido = nnG(R.medido_aprovado) || 0;
    const custo = D.podeC[o.id] ? nnG(R.custo_real) : null;
    const fis = nnG(R.fisico_pct), prev = nnG(R.previsto_eap), fisEap = nnG(R.fisico_eap);
    return { o, R, contrato, aditivo: nnG(R.aditivo_valor) || 0, exec, medido, saldo: contrato - medido, aMedir: Math.max(0, exec - medido),
      execPct: contrato ? 100 * exec / contrato : null, medPct: contrato ? 100 * medido / contrato : null,
      fis, fisEap, prev, desvio: prev !== null && fisEap !== null && at.some(a => a.inicio_previsto && a.fim_previsto) ? fisEap - prev : null,
      prazo: nnG(R.prazo_atualizado), decorridos: nnG(R.dias_decorridos), prazoPct: nnG(R.prazo_pct), termino: R.termino_previsto || null, inicio: R.inicio_contrato || o.data_os || o.data_inicio || null,
      custo, podeC: D.podeC[o.id], resultado: custo !== null ? exec - custo : null, margem: custo !== null && exec > 0 ? 100 * (exec - custo) / exec : null,
      nRdo: rd.length, ult, aguard: rd.filter(r => r.status === 'enviado').length, devolv: rd.filter(r => r.status === 'devolvido').length,
      semRdo: ['em_andamento', 'mobilizacao'].includes(o.status) && rd.length ? diasSemRdo(rd.map(r => r.data), o.data_inicio).length : 0,
      nAt: at.length, atras, prox, semData, ultMed, pend: D.pend.filter(p => p.obra_id === o.id && p.status !== 'resolvida').length,
      prodMes, custoMes, prodUlt: prodMes[meses[meses.length - 1]] || 0 };
  });
  const T = { contrato: soma(O, x => x.contrato), exec: soma(O, x => x.exec), medido: soma(O, x => x.medido), aMedir: soma(O, x => x.aMedir) };
  T.saldo = T.contrato - T.medido; T.execPct = T.contrato ? 100 * T.exec / T.contrato : null; T.medPct = T.contrato ? 100 * T.medido / T.contrato : null;
  const comC = O.filter(x => x.custo !== null);
  T.temCusto = comC.length > 0; T.custo = soma(comC, x => x.custo); T.execC = soma(comC, x => x.exec);
  T.resultado = T.execC - T.custo; T.margem = T.execC > 0 ? 100 * T.resultado / T.execC : null; T.custoParcial = comC.length < O.length;
  T.andamento = O.filter(x => x.o.status === 'em_andamento').length;
  return { O, T, meses };
}

/* situação da obra em uma frase: o que a gestão precisa saber primeiro */
function leituraObra(x) {
  if (x.o.status === 'paralisada') return ['er', 'Obra paralisada.'];
  if (x.desvio !== null && x.desvio < -5) return ['er', `Atraso físico de ${nf(-x.desvio, 1)} p.p. sobre o cronograma.`];
  if (x.atras.length) return ['av', `${x.atras.length} atividade(s) com prazo vencido na EAP.`];
  if (x.aguard) return ['av', `${x.aguard} RDO(s) aguardando aprovação.`];
  if (x.prazoPct !== null && x.fis !== null && x.prazoPct - x.fis > 15) return ['av', `Prazo consumido (${pct(x.prazoPct)}) à frente do físico (${pct(x.fis)}).`];
  if (x.o.status === 'mobilizacao' || x.o.status === 'planejamento') return ['az', 'Em ' + (L.status_obra[x.o.status] || '').toLowerCase() + '.'];
  return ['ok', 'Dentro do previsto pelos dados lançados.'];
}

async function pgGeral(el) {
  const D = await dadosGeral(), { O, T, meses } = indicadoresGeral(D);
  const cores = COR_TOP[document.documentElement.dataset.tema === 'escuro' ? 'escuro' : 'claro'];
  const corO = i => cores[i % cores.length];
  el.innerHTML = `<div class="bar geral-bar"><span class="muted">${O.length} obra(s) · ${T.andamento} em andamento · dados de ${agora()}</span><span class="sp"></span><button id="gXls"><i class="ti ti-file-spreadsheet" aria-hidden="true"></i>Excel</button><button id="gPdf"><i class="ti ti-file-type-pdf" aria-hidden="true"></i>PDF</button></div>
  <section class="banner"><div><div class="eyb">${O.length} obra(s)${D.ccs.length ? ' + ' + D.ccs.length + ' centro(s) de custo' : ''} · dados de ${agora()}</div><h2>Todas as obras em tempo real</h2>
   <div class="hk"><div><span>Executado</span><b data-conta="${T.exec}" data-fmt="brlMi">${brlMi(T.exec)}</b></div><div><span>Medido aprovado</span><b data-conta="${T.medido}" data-fmt="brlMi">${brlMi(T.medido)}</b></div>${T.temCusto ? `<div><span>Custo real</span><b data-conta="${T.custo}" data-fmt="brlMi">${brlMi(T.custo)}</b></div>` : ''}</div>
   <div class="hint">Passe o mouse ou toque numa máquina para ver o indicador.</div></div>${SVG_FRENTE}<div class="pt"></div></section>
  <div class="kpis hero">
   <div class="kpi"><span>Carteira contratada</span><b title="${brl(T.contrato)}">${brlMi(T.contrato)}</b><small>${O.length} contrato(s)${soma(O, x => x.aditivo) ? ' · aditivos ' + brl(soma(O, x => x.aditivo)) : ''}</small></div>
   <div class="kpi"><span>Executado</span><b title="${brl(T.exec)}">${brlMi(T.exec)}</b>${barra(T.execPct)}<small>${pct(T.execPct)} da carteira · preço da planilha</small></div>
   <div class="kpi"><span>Medido aprovado</span><b title="${brl(T.medido)}">${brlMi(T.medido)}</b>${barra(T.medPct)}<small>${pct(T.medPct)} da carteira · a medir ${brl(T.aMedir)}</small></div>
   <div class="kpi"><span>Saldo dos contratos</span><b title="${brl(T.saldo)}">${brlMi(T.saldo)}</b><small>contrato atualizado − medido aprovado</small></div>
   ${T.temCusto ? `<div class="kpi"><span>Resultado (executado − custo)</span><b title="${brl(T.resultado)}">${brlMi(T.resultado)}</b><small>custo real ${brl(T.custo)}${T.margem !== null ? ' · margem ' + pct(T.margem) : ''}${T.custoParcial ? ' · só obras com acesso a custos' : ''}</small></div>` : ''}
  </div>
  <div class="geral-graf">
   ${cardG('gV1', 'Contrato × executado × medido', null, 270, 'Executado = qtd. executada (memória de cálculo + CBUQ) × preço da planilha, limitado ao contratado. Medido = medições aprovadas.')}
   ${cardG('gP1', 'Produção mensal por obra (R$)', null, 270, 'Memória de cálculo + CBUQ × preço da planilha, por mês de execução.')}
   ${cardG('gL1', 'Prazo × físico por obra', null, 270, 'Prazo = dias desde a OS ÷ prazo atualizado. Previsto pela EAP; realizado = executado ÷ planilha.')}
  </div>
  <div class="geral-obras">${O.map((x, i) => cardObraGeral(x, corO(i))).join('')}</div>
  ${cardsCentroCusto(D)}
  <div class="geral-abas"></div>`;
  grafValores(O); grafProducao(O, meses, corO); grafPrazo(O); contar(el);
  { const bn = $('.banner', el), pt = $('.pt', bn), mesAt = meses[meses.length - 1];
    const info = { equipamentos: ['RDOs aguardando aprovação', nf(soma(O, x => x.aguard), 0)], producao: ['Produção de ' + mesLbl(mesAt), brl(soma(O, x => x.prodUlt))], medicao: ['Executado a medir', brl(T.aMedir)] };
    $$('.peca', bn).forEach(g => { const mostra = () => { const [t, v] = info[g.dataset.mod], r = g.getBoundingClientRect(), b = bn.getBoundingClientRect(); pt.innerHTML = `${h(t)}<b>${h(v)}</b>`; pt.style.left = (r.left + r.width / 2 - b.left) + 'px'; pt.style.top = (r.top - b.top) + 'px'; pt.style.opacity = 1; };
      g.addEventListener('mouseenter', mostra); g.addEventListener('focus', mostra); g.addEventListener('click', mostra); g.addEventListener('mouseleave', () => pt.style.opacity = 0); g.addEventListener('blur', () => pt.style.opacity = 0); }); }
  $$('.go-abrir', el).forEach(b => b.onclick = async () => { try { await trocarObra(b.dataset.id, true); location.hash = '#' + b.dataset.dst; } catch (e) { erro(e); } });
  $('#gXls').onclick = () => exportarGeral('xlsx', O, T);
  $('#gPdf').onclick = () => exportarGeral('pdf', O, T);
  abas($('.geral-abas', el), [
    { t: 'Valores', f: c => abaGeralValores(c, O, T, corO) },
    { t: 'Produção e resultado', f: c => abaGeralProducao(c, O, T, meses, corO) },
    { t: 'Planejamento e prazo', f: c => abaGeralPlanejamento(c, O, corO) }
  ]);
}

/* centros de custo (USINA…): custo próprio, fora do resultado das obras */
function cardsCentroCusto(D) {
  if (!D.ccs || !D.ccs.length) return '';
  const mes = hoje().slice(0, 7), ant = (() => { const d = new Date(mes + '-15T12:00:00'); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); })();
  const CAT = { combustivel: 'Combustível', equipamento: 'Equipamentos', alimentacao: 'Alimentação' };
  return `<h3 class="geral-cc-t">Centros de custo <small class="muted">separados das obras · não entram no resultado acima</small></h3><div class="geral-obras">${D.ccs.map(o => {
    const cs = D.ccCustos.filter(c => c.obra_id === o.id), tot = f => soma(cs.filter(f), c => +c.valor || 0);
    const cats = {}; cs.forEach(c => { const k = CAT[c.categoria] || 'Outros'; cats[k] = (cats[k] || 0) + (+c.valor || 0); });
    return `<article class="card go-card" style="--c:var(--az)"><header class="go-h"><div><span class="go-cod">${h(o.codigo)}</span><span class="badge b-az">Centro de custo</span></div><h3 title="${h(o.nome)}">${h(o.nome)}</h3></header>
     <dl class="go-num"><div><dt>Custo no mês</dt><dd>${brl(tot(c => (c.data || '').startsWith(mes)))}</dd></div><div><dt>Mês anterior</dt><dd>${brl(tot(c => (c.data || '').startsWith(ant)))}</dd></div><div><dt>Acumulado</dt><dd>${brl(tot(() => true))}</dd></div>
     ${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div><dt>${h(k)}</dt><dd>${brl(v)}</dd></div>`).join('')}</dl>
     <div class="go-acoes"><button class="go-abrir pri" data-id="${o.id}" data-dst="equipamentos">Equipamentos</button><button class="go-abrir" data-id="${o.id}" data-dst="custos">Custos</button></div></article>`; }).join('')}</div>`;
}

function cardObraGeral(x, c) {
  const [tom, frase] = leituraObra(x), o = x.o;
  const linha = (l, v, s = '') => `<div><dt>${l}</dt><dd>${v}${s ? `<small>${s}</small>` : ''}</dd></div>`;
  return `<article class="card go-card" style="--c:${c}">
   <header class="go-h"><div><span class="go-cod">${h(o.codigo)}</span>${badge(o.status, L.status_obra)}</div><h3 title="${h(o.nome)}">${h(o.nome)}</h3><p class="muted">${h(o.contratante || 'Contratante a preencher')}</p></header>
   <div class="go-leitura b-${tom}">${h(frase)}</div>
   <div class="go-barras">
    <div><span>Físico <b>${pct(x.fis)}</b>${x.prev !== null && x.desvio !== null ? ` <em class="${x.desvio < -5 ? 'neg' : ''}">prev. ${pct(x.prev)}</em>` : ''}</span>${barra(x.fis ?? 0, x.desvio !== null ? x.prev : null)}</div>
    <div><span>Financeiro (medido) <b>${pct(x.medPct)}</b></span>${barra(x.medPct ?? 0)}</div>
    <div><span>Prazo <b>${x.prazo ? `${x.decorridos ?? 0} de ${x.prazo} dias` : 'a preencher'}</b></span>${x.prazo ? barra(x.prazoPct ?? 0) : ''}</div>
   </div>
   <dl class="go-num">
    ${linha('Contrato', brl(x.contrato), x.aditivo ? 'aditivos ' + brl(x.aditivo) : '')}
    ${linha('Executado', brl(x.exec), pct(x.execPct) + ' do contrato')}
    ${linha('Medido aprovado', brl(x.medido), x.ultMed ? `última: nº ${x.ultMed.numero} – ${h(L.status_med[x.ultMed.status] || x.ultMed.status)}` : 'nenhuma medição')}
    ${linha('Saldo do contrato', brl(x.saldo))}
    ${x.podeC ? linha('Custo real', x.custo !== null ? brl(x.custo) : 'R$ 0,00', x.margem !== null ? `resultado ${brl(x.resultado)} · margem ${pct(x.margem)}` : 'sem execução para comparar') : ''}
    ${linha('Término previsto', x.termino ? dt(x.termino) : 'a preencher', x.inicio ? 'início ' + dt(x.inicio) : 'informe OS/início em Obras')}
   </dl>
   <ul class="go-sinais">
    <li><i class="ti ti-notebook" aria-hidden="true"></i>${x.nRdo ? `${x.nRdo} RDO(s) · último ${dt(x.ult)}` : 'Nenhum RDO lançado'}${x.aguard ? ` · <b>${x.aguard} aguardando</b>` : ''}${x.devolv ? ` · <b>${x.devolv} devolvido(s)</b>` : ''}${x.semRdo ? ` · ${x.semRdo} dia(s) sem RDO` : ''}</li>
    <li><i class="ti ti-calendar-stats" aria-hidden="true"></i>${x.nAt ? `EAP: ${x.atras.length} atrasada(s) · ${x.prox.length} começa(m) em 15 dias${x.semData ? ` · ${x.semData} sem data` : ''}` : 'EAP não cadastrada'}</li>
    <li><i class="ti ti-list-check" aria-hidden="true"></i>${x.pend} pendência(s) em aberto</li>
   </ul>
   <div class="go-acoes"><button class="go-abrir pri" data-id="${o.id}" data-dst="painel">Painel da obra</button><button class="go-abrir" data-id="${o.id}" data-dst="planejamento">Planejamento</button></div>
  </article>`;
}

function abaGeralValores(c, O, T, corO) {
  c.innerHTML = `<div class="tw" style="margin-bottom:var(--s4)"><table class="grid"><thead><tr><th>Obra</th><th>Situação</th><th class="n">Contrato (R$)</th><th class="n">Executado (R$)</th><th class="n">% exec.</th><th class="n">Medido aprov. (R$)</th><th class="n">% med.</th><th class="n">Executado a medir (R$)</th><th class="n">Saldo contrato (R$)</th>${T.temCusto ? '<th class="n">Custo real (R$)</th><th class="n">Resultado (R$)</th><th class="n">Margem</th>' : ''}</tr></thead>
  <tbody>${O.map(x => `<tr><td><b>${h(x.o.codigo)}</b> <span class="muted">${h(x.o.nome)}</span></td><td>${badge(x.o.status, L.status_obra)}</td><td class="n">${nf(x.contrato)}</td><td class="n">${nf(x.exec)}</td><td class="n">${pct(x.execPct)}</td><td class="n">${nf(x.medido)}</td><td class="n">${pct(x.medPct)}</td><td class="n">${nf(x.aMedir)}</td><td class="n">${nf(x.saldo)}</td>${T.temCusto ? `<td class="n">${x.custo !== null ? nf(x.custo) : '–'}</td><td class="n">${x.resultado !== null ? nf(x.resultado) : '–'}</td><td class="n">${pct(x.margem)}</td>` : ''}</tr>`).join('')}</tbody>
  <tfoot><tr><td>Total</td><td></td><td class="n">${nf(T.contrato)}</td><td class="n">${nf(T.exec)}</td><td class="n">${pct(T.execPct)}</td><td class="n">${nf(T.medido)}</td><td class="n">${pct(T.medPct)}</td><td class="n">${nf(T.aMedir)}</td><td class="n">${nf(T.saldo)}</td>${T.temCusto ? `<td class="n">${nf(T.custo)}</td><td class="n">${nf(T.resultado)}</td><td class="n">${pct(T.margem)}</td>` : ''}</tr></tfoot></table></div>
  ${T.custoParcial && T.temCusto ? '<p class="muted nota">Custo e resultado somam só as obras em que seu perfil tem acesso a custos.</p>' : ''}
  <div class="g2 g2-igual">${cardG('gV2', 'Composição da carteira', null, 250)}<div class="card"><div class="card-h"><h3>Executado ainda não medido</h3></div><ul class="lista-at go-lista">${O.map(x => `<li><b>${h(x.o.codigo)}</b><span>${brl(x.aMedir)}</span><small>executado ${brl(x.exec)} · medido ${brl(x.medido)}</small></li>`).join('')}</ul><p class="muted nota">Valor que já pode entrar nas próximas medições (preço da planilha).</p></div></div>`;
  const lab = O.map(x => x.o.codigo);
  grafico($('#gV2'), { type: 'doughnut', data: { labels: lab, datasets: [{ data: O.map(x => x.contrato), backgroundColor: O.map((x, i) => corO(i)), borderColor: cor('--sup'), borderWidth: 2 }] },
    options: { maintainAspectRatio: false, cutout: '62%', plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: x => `${x.label}: ${brl(x.parsed)} (${pct(T.contrato ? 100 * x.parsed / T.contrato : null)})` } } } } });
}
/* ---- gráficos principais (topo da visão geral) ---- */
function grafValores(O) {
  const lab = O.map(x => x.o.codigo);
  grafico($('#gV1'), { type: 'bar', data: { labels: lab, datasets: [
    { label: 'Contrato', data: O.map(x => x.contrato), backgroundColor: cor('--lin-forte'), borderRadius: 4, maxBarThickness: 16 },
    { label: 'Executado', data: O.map(x => x.exec), backgroundColor: cor('--lar'), borderRadius: 4, maxBarThickness: 16 },
    { label: 'Medido aprovado', data: O.map(x => x.medido), backgroundColor: cor('--az'), borderRadius: 4, maxBarThickness: 16 }] },
    options: { indexAxis: 'y', maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: x => `${x.dataset.label}: ${brl(x.parsed.x)}` } } }, scales: { x: { beginAtZero: true, ticks: { callback: brlK } }, y: { grid: { display: false } } } } });
}
function grafProducao(O, meses, corO) {
  const totMes = meses.map(m => soma(O, x => x.prodMes[m]));
  if (!totMes.some(v => v > 0)) return vazioG('gP1', 'Sem produção lançada nos últimos 6 meses. A memória de cálculo é preenchida pelos RDOs aprovados e pelas fichas.');
  grafico($('#gP1'), { type: 'bar', data: { labels: meses.map(mesLbl), datasets: O.map((x, i) => ({ label: x.o.codigo, data: meses.map(m => x.prodMes[m]), backgroundColor: corO(i), borderRadius: 3, stack: 's', maxBarThickness: 34 })) },
    options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { filter: t => t.parsed.y > 0, callbacks: { label: t => `${t.dataset.label}: ${brl(t.parsed.y)}`, footer: it => 'Total: ' + brl(totMes[it[0].dataIndex]) } } }, scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { callback: brlK } } } } });
}
function grafPrazo(O) {
  grafico($('#gL1'), { type: 'bar', data: { labels: O.map(x => x.o.codigo), datasets: [
    { label: 'Prazo decorrido', data: O.map(x => x.prazoPct === null ? null : Math.min(100, x.prazoPct)), backgroundColor: cor('--lin-forte'), borderRadius: 4, maxBarThickness: 14 },
    { label: 'Físico previsto (EAP)', data: O.map(x => x.desvio !== null ? x.prev : null), backgroundColor: cor('--sec'), borderRadius: 4, maxBarThickness: 14 },
    { label: 'Físico realizado', data: O.map(x => x.fis), backgroundColor: cor('--lar'), borderRadius: 4, maxBarThickness: 14 }] },
    options: { indexAxis: 'y', maintainAspectRatio: false, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: t => `${t.dataset.label}: ${t.parsed.x === null ? 'a preencher' : nf(t.parsed.x, 1) + '%'}` } } }, scales: { x: { min: 0, max: 100, ticks: { callback: v => v + '%' } }, y: { grid: { display: false } } } } });
}

function abaGeralProducao(c, O, T, meses, corO) {
  const totMes = meses.map(m => soma(O, x => x.prodMes[m]));
  const mAt = meses[meses.length - 1], mAnt = meses[meses.length - 2];
  const comC = O.filter(x => x.podeC);
  c.innerHTML = `<div class="kpis mini">
    <div class="kpi"><span>Produção em ${mesLbl(mAt)}</span><b>${brl(totMes[totMes.length - 1])}</b><small>${mAnt ? `${mesLbl(mAnt)}: ${brl(totMes[totMes.length - 2])}` : ''}</small></div>
    <div class="kpi"><span>Média mensal (${meses.length} meses)</span><b>${brl(soma(totMes, v => v) / meses.length)}</b><small>todas as obras, preço da planilha</small></div>
    ${O.map(x => `<div class="kpi"><span>${h(x.o.codigo)} em ${mesLbl(mAt)}</span><b>${brl(x.prodUlt)}</b><small>${T.exec ? pct(100 * x.exec / T.exec) + ' do executado total' : 'sem execução'}</small></div>`).join('')}
  </div>
  ${comC.length ? cardG('gP2', 'Custo real × produção (últimos 6 meses)', null, 290, 'Custo real = lançamentos + horas de máquina × custo horário + diesel dos abastecimentos.' + (comC.length < O.length ? ' Só obras com acesso a custos.' : '')) : '<div class="card"><p class="muted">Seu perfil não tem acesso a custos.</p></div>'}`;
  if (comC.length) {
    const cM = meses.map(m => soma(comC, x => x.custoMes[m])), pM = meses.map(m => soma(comC, x => x.prodMes[m]));
    if (!cM.some(Boolean) && !pM.some(Boolean)) vazioG('gP2', 'Sem custo nem produção nos últimos 6 meses.');
    else grafico($('#gP2'), { type: 'bar', data: { labels: meses.map(mesLbl), datasets: [
      { label: 'Produção (R$)', data: pM, backgroundColor: cor('--lar'), borderRadius: 4, maxBarThickness: 22 },
      { label: 'Custo real (R$)', data: cM, backgroundColor: cor('--txt'), borderRadius: 4, maxBarThickness: 22 },
      { type: 'line', label: 'Resultado do mês (R$)', data: meses.map((m, k) => pM[k] - cM[k]), borderColor: cor('--az'), backgroundColor: cor('--az'), pointRadius: 3, tension: .25 }] },
      options: { maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, plugins: { legend: { position: 'bottom' }, tooltip: { callbacks: { label: t => `${t.dataset.label}: ${brl(t.parsed.y)}` } } }, scales: { y: { ticks: { callback: brlK } }, x: { grid: { display: false } } } } });
  }
}

function abaGeralPlanejamento(c, O, corO) {
  const atras = O.flatMap(x => x.atras.map(a => ({ ...a, cod: x.o.codigo }))).sort((a, b) => a.fim_previsto < b.fim_previsto ? -1 : 1);
  const prox = O.flatMap(x => x.prox.map(a => ({ ...a, cod: x.o.codigo }))).sort((a, b) => a.inicio_previsto < b.inicio_previsto ? -1 : 1);
  const li = (a, d) => `<li><b>${h(a.cod)}</b><span>${h(a.codigo ? a.codigo + ' – ' : '')}${h(a.nome)}</span><small>${d} · ${pct(a.percentual)}${a.frente ? ' · ' + h(a.frente) : ''}</small></li>`;
  c.innerHTML = `<div><div class="card"><div class="card-h"><h3>Medições</h3></div><div class="tw" style="box-shadow:none"><table class="grid"><thead><tr><th>Obra</th><th>Última</th><th>Período</th><th>Situação</th></tr></thead><tbody>${O.map(x => `<tr><td><b>${h(x.o.codigo)}</b></td>${x.ultMed ? `<td>nº ${x.ultMed.numero}</td><td>${dt(x.ultMed.periodo_inicio)} a ${dt(x.ultMed.periodo_fim)}</td><td>${badge(x.ultMed.status, L.status_med)}</td>` : '<td colspan="3" class="muted">Nenhuma medição</td>'}</tr>`).join('')}</tbody></table></div></div></div>
  <div class="g2 g2-igual"><div class="card"><div class="card-h"><h3>Atividades atrasadas (${atras.length})</h3></div>${atras.length ? `<ul class="lista-at go-lista">${atras.slice(0, 15).map(a => li(a, 'fim previsto ' + dt(a.fim_previsto))).join('')}</ul>${atras.length > 15 ? `<p class="muted">+${atras.length - 15} atividade(s).</p>` : ''}` : '<p class="muted">Nenhuma atividade com prazo vencido.</p>'}</div>
  <div class="card"><div class="card-h"><h3>Começam nos próximos 15 dias (${prox.length})</h3></div>${prox.length ? `<ul class="lista-at go-lista">${prox.slice(0, 15).map(a => li(a, 'início ' + dt(a.inicio_previsto))).join('')}</ul>${prox.length > 15 ? `<p class="muted">+${prox.length - 15} atividade(s).</p>` : ''}` : '<p class="muted">Nenhuma atividade prevista para começar.</p>'}</div></div>
  ${O.some(x => x.semData) ? `<p class="muted nota">Atividades da EAP sem datas previstas não entram no previsto: ${O.filter(x => x.semData).map(x => `${h(x.o.codigo)} ${x.semData} de ${x.nAt}`).join(' · ')}. Complete as datas em Planejamento.</p>` : ''}`;
}

async function exportarGeral(tipo, O, T) {
  try {
    await libs(tipo === 'xlsx' ? 'xlsx' : 'pdf');
    const head = ['Obra', 'Situação', 'Contrato (R$)', 'Executado (R$)', '% executado', 'Medido aprovado (R$)', '% medido', 'Executado a medir (R$)', 'Saldo do contrato (R$)', 'Físico itens (%)', 'Físico previsto EAP (%)', 'Prazo decorrido (%)', 'Término previsto', ...(T.temCusto ? ['Custo real (R$)', 'Resultado (R$)', 'Margem (%)'] : []), 'RDOs', 'Último RDO', 'RDOs aguardando', 'EAP atrasadas', 'Pendências abertas'];
    const r2 = v => v === null || v === undefined ? '' : Math.round(v * 100) / 100;
    const body = O.map(x => [x.o.codigo + ' – ' + x.o.nome, L.status_obra[x.o.status] || x.o.status || '', r2(x.contrato), r2(x.exec), r2(x.execPct), r2(x.medido), r2(x.medPct), r2(x.aMedir), r2(x.saldo), r2(x.fis), x.desvio !== null ? r2(x.prev) : '', r2(x.prazoPct), x.termino ? dt(x.termino) : '[a preencher]',
      ...(T.temCusto ? [x.custo !== null ? r2(x.custo) : '', x.resultado !== null ? r2(x.resultado) : '', r2(x.margem)] : []), x.nRdo, x.ult ? dt(x.ult) : '', x.aguard, x.atras.length, x.pend]);
    const total = ['TOTAL', '', r2(T.contrato), r2(T.exec), r2(T.execPct), r2(T.medido), r2(T.medPct), r2(T.aMedir), r2(T.saldo), '', '', '', '', ...(T.temCusto ? [r2(T.custo), r2(T.resultado), r2(T.margem)] : []), soma(O, x => x.nRdo), '', soma(O, x => x.aguard), soma(O, x => x.atras.length), soma(O, x => x.pend)];
    const sub = [`Obras: ${O.map(x => x.o.codigo).join(', ')} · posição em ${dt(hoje())}`, 'Executado = qtd. executada × preço unitário da planilha (limitado ao contratado). Medido = medições aprovadas.'];
    const o = S.obra; S.obra = GERAL_OBRA;   /* cabeçalho e nome do arquivo como GERAL */
    try {
      if (tipo === 'xlsx') xlsxExport('VISAO_GERAL', 'Visão geral das obras', head, body, { total, sub });
      else {   /* PDF: só as colunas de valores e prazo, para caber em A4 paisagem */
        const k = [0, 1, 2, 3, 4, 5, 6, 8, 9, 11, 12, ...(T.temCusto ? [13, 14, 15] : [])], pk = r => k.map(i => r[i]);
        tabelaPdf('VISAO_GERAL', 'Visão geral das obras', pk(head), body.map(pk), { paisagem: true, sub, total: pk(total) });
      }
    } finally { S.obra = o; }
  } catch (e) { erro(e); }
}
