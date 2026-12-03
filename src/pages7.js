/* ================= PÁTIO 3D E FICHA DO EQUIPAMENTO =================
   Situação vem de vw_equip_situacao (calculada no banco). Three.js só é baixado ao abrir a aba.
   Desenho sob demanda (só quando algo muda): fora da tela ou parado, não consome GPU.
   Sem WebGL, aparelho fraco ou prefers-reduced-motion: grade 2D com os mesmos cartões clicáveis. */
const SIT_EQ = {
  ok: { t: 'Operando', b: 'b-ok', c: '#2FA36B' },
  atencao: { t: 'Em atenção', b: 'b-av', c: '#E8A317' },
  parado: { t: 'Parado / crítico', b: 'b-er', c: '#D6402F' },
  desmobilizado: { t: 'Desmobilizado', b: '', c: '#8C9099' }
};
const L_PROP = { proprio: 'Próprio', locado: 'Locado', terceiro_producao: 'Terceiro (produção)' };
const GRAV = { critico: ['Crítico', 'b-er'], atencao: ['Atenção', 'b-av'], informativo: ['Informativo', 'b-az'] };
const numBr = v => num(String(v ?? '').includes(',') ? String(v).replace(/\./g, '').replace(',', '.') : v);
const decBr = s => String(s ?? '').replace(/(\d)\.(\d)/g, '$1,$2');
const semAc = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function modelo3d(tipo) {
  const t = semAc(tipo);
  if (/escavadeira/.test(t)) return 'esc';
  if (/esteira/.test(t)) return 'esteira';
  if (/motoniveladora|patrol/.test(t)) return 'patrol';
  if (/rolo/.test(t)) return 'rolo';
  if (/carregadeira/.test(t)) return 'pa';
  if (/pipa/.test(t)) return 'pipa';
  if (/melosa|comboio/.test(t)) return 'melosa';
  if (/carreta/.test(t)) return 'carreta';
  if (/gerador/.test(t)) return 'gerador';
  if (/trator/.test(t)) return 'trator';
  if (/cacamba|caminhao/.test(t)) return 'cacamba';
  return 'generico';
}
let THREE_P = null;
const carregaThree = () => THREE_P || (THREE_P = Promise.race([
  import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js'),
  new Promise((_, no) => setTimeout(() => no(new Error('tempo esgotado ao carregar o 3D')), 12000))
]).catch(e => { THREE_P = null; throw e; }));
function suporta3d() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; }
}
const aparelhoFraco = () => (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= 2;
const reduzMov = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

async function patio3d(c) {
  const tok = S.nav;
  c.innerHTML = '<p class="muted">Carregando frota…</p>';
  const eqs = await q(sb.from('vw_equip_situacao').select('*').eq('obra_id', S.obra.id).order('prefixo'));
  if (tok !== S.nav) return;
  const tipos = [...new Set(eqs.map(e => e.tipo))].sort();
  const ok3d = suporta3d();
  let modo = ok3d && !aparelhoFraco() && !reduzMov() ? '3d' : 'lista';
  c.innerHTML = `<div class="bar p3d-f" role="group" aria-label="Filtros do pátio">
      <label>Tipo <select id="pfT"><option value="">Todos</option>${tipos.map(t => `<option>${h(t)}</option>`).join('')}</select></label>
      <label>Situação <select id="pfS"><option value="">Todas</option>${Object.entries(SIT_EQ).map(([k, v]) => `<option value="${k}">${v.t}</option>`).join('')}</select></label>
      <label>Propriedade <select id="pfP"><option value="">Todas</option>${Object.entries(L_PROP).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></label>
      <label class="chk"><input type="checkbox" id="pfD"> Mostrar desmobilizados</label>
      <span class="sp"></span>
      <div class="seg" role="group" aria-label="Visualização"><button id="pv3" ${ok3d ? '' : 'disabled title="Este aparelho não suporta 3D"'}>3D</button><button id="pvL">Lista</button></div>
    </div>
    <div class="p3d-leg" id="pLeg"></div>
    <div id="pV"></div>`;
  const filtrados = () => eqs.filter(e => (!$('#pfT').value || e.tipo === $('#pfT').value) && (!$('#pfS').value || e.situacao === $('#pfS').value)
    && (!$('#pfP').value || e.propriedade === $('#pfP').value) && ($('#pfD').checked || $('#pfS').value === 'desmobilizado' || e.situacao !== 'desmobilizado'));
  let cena = null;
  const desenhar = async () => {
    const lst = filtrados();
    $('#pLeg').innerHTML = Object.entries(SIT_EQ).map(([k, v]) => `<span><i style="background:${v.c}"></i>${v.t}: <b>${lst.filter(e => e.situacao === k).length}</b></span>`).join('')
      + `<span class="muted">${lst.length} de ${eqs.length} equipamentos</span>`;
    $('#pv3').classList.toggle('at', modo === '3d'); $('#pvL').classList.toggle('at', modo === 'lista');
    $('#pv3').setAttribute('aria-pressed', modo === '3d'); $('#pvL').setAttribute('aria-pressed', modo === 'lista');
    if (modo === '3d') {
      if (cena) { cena.atualizar(lst); return; }
      $('#pV').innerHTML = '<div class="p3d" id="p3"><p class="muted p3d-msg">Carregando o pátio 3D…</p></div>';
      try {
        const T = await carregaThree(); if (tok !== S.nav) return;
        cena = montarCena(T, $('#p3'), lst, abrirFichaEquip);
      } catch (e) {
        console.warn(e); modo = 'lista'; cena = null;
        toast('Não foi possível abrir o 3D neste aparelho. Mostrando a lista.');
        desenhar();
      }
    } else {
      if (cena) { cena.destruir(); cena = null; }
      $('#pV').innerHTML = lst.length ? `<div class="eqgrid">${lst.map(cartaoEquip).join('')}</div>` : '<p class="muted">Nenhum equipamento com esses filtros.</p>';
    }
  };
  $('#pV').onclick = ev => { const b = ev.target.closest('[data-eq]'); if (b) abrirFichaEquip(b.dataset.eq); };
  ['#pfT', '#pfS', '#pfP', '#pfD'].forEach(s => $(s).onchange = () => desenhar().catch(erro));
  $('#pv3').onclick = () => { modo = '3d'; desenhar().catch(erro); };
  $('#pvL').onclick = () => { modo = 'lista'; desenhar().catch(erro); };
  await desenhar();
}
function cartaoEquip(e) {
  const s = SIT_EQ[e.situacao] || SIT_EQ.ok;
  return `<button class="eqcard" data-eq="${e.equipamento_id}" style="--sc:${s.c}">
    <span class="eqc-top"><b>${h(e.prefixo)}</b><span class="badge ${s.b}">${s.t}</span></span>
    <span class="eqc-d">${h(e.descricao || e.tipo || '')}</span>
    <span class="eqc-m"><span>${e.horimetro != null ? `Horím. ${nf(e.horimetro, 1)} h` : e.odometro != null ? `Odôm. ${nf(e.odometro, 0)} km` : 'Sem leitura'}</span>
    <span>${e.ultimo_abastecimento ? 'Abast. ' + dt(e.ultimo_abastecimento) : 'Sem abastecimento'}</span></span>
    ${e.alertas_criticos || e.alertas_atencao ? `<span class="eqc-al">${e.alertas_criticos ? `${e.alertas_criticos} crítico(s) ` : ''}${e.alertas_atencao ? `${e.alertas_atencao} em atenção` : ''}</span>` : ''}
  </button>`;
}

/* ---------- cena ---------- */
function montarCena(T, box, lista, aoClicar) {
  const AMAR = 0xE8A317, GRAF = 0x2B2D31, PNEU = 0x16171A, VIDRO = 0x9FB7C9, CINZA = 0x8F9399, CLARO = 0xD9DCE0, LAR = 0xF95414;
  const R = new T.WebGLRenderer({ antialias: true, powerPreference: 'low-power' });
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  R.outputColorSpace = T.SRGBColorSpace;
  box.innerHTML = ''; box.appendChild(R.domElement);
  R.domElement.setAttribute('role', 'img');
  R.domElement.setAttribute('aria-label', 'Pátio da obra em 3D. Use a visualização em Lista para navegar pelo teclado.');
  const escuro = document.documentElement.dataset.tema === 'escuro';
  const cena = new T.Scene(); cena.background = new T.Color(escuro ? 0x121316 : 0xEEF0F3);
  cena.add(new T.HemisphereLight(0xffffff, 0x8a6a4a, 1.6));
  const sol = new T.DirectionalLight(0xffffff, 1.6); sol.position.set(30, 60, 25); cena.add(sol);
  const cam = new T.PerspectiveCamera(42, 1, 0.5, 900);
  const mats = {}; const mat = cor => mats[cor] || (mats[cor] = new T.MeshLambertMaterial({ color: cor }));
  const geos = [];
  const add = (g, cor, x, y, z, pai, rot) => { geos.push(g); const m = new T.Mesh(g, mat(cor)); m.position.set(x, y, z); if (rot) m.rotation.set(rot[0] || 0, rot[1] || 0, rot[2] || 0); pai.add(m); return m; };
  const cx = (w, hh, d, cor, x, y, z, p, rot) => add(new T.BoxGeometry(w, hh, d), cor, x, y, z, p, rot);
  const roda = (r, w, x, z, p, y) => add(new T.CylinderGeometry(r, r, w, 14), PNEU, x, y ?? r, z, p, [Math.PI / 2, 0, 0]);
  const esteiras = (comp, p) => { cx(comp, 0.9, 0.7, PNEU, 0, 0.45, 1.1, p); cx(comp, 0.9, 0.7, PNEU, 0, 0.45, -1.1, p); };
  const cabine = (x, y, z, p, w = 1.5, hh = 1.5, d = 2.2) => { cx(w, hh, d, AMAR, x, y, z, p); cx(w * 0.62, hh * 0.45, d + 0.02, VIDRO, x + w * 0.12, y + hh * 0.12, z, p); };
  const caminhao = p => { cx(7, 0.4, 1.4, GRAF, 0, 1.0, 0, p); cabine(2.7, 2.0, 0, p, 1.7, 1.7, 2.3); [2.6, -1.4, -2.6].forEach(x => { roda(0.52, 0.45, x, 1.05, p); roda(0.52, 0.45, x, -1.05, p); }); };
  const MOD = {
    cacamba: p => { caminhao(p); cx(4.6, 1.4, 2.4, CINZA, -0.9, 1.95, 0, p); },
    pipa: p => { caminhao(p); add(new T.CylinderGeometry(1.05, 1.05, 4.6, 18), CLARO, -0.9, 2.3, 0, p, [0, 0, Math.PI / 2]); },
    melosa: p => { caminhao(p); add(new T.CylinderGeometry(0.95, 0.95, 4.4, 18), CINZA, -0.9, 2.2, 0, p, [0, 0, Math.PI / 2]); add(new T.CylinderGeometry(0.97, 0.97, 0.35, 18), LAR, -0.9, 2.2, 0, p, [0, 0, Math.PI / 2]); },
    carreta: p => { cx(2.6, 0.4, 1.4, GRAF, 4.4, 1.0, 0, p); cabine(5.0, 2.0, 0, p, 1.7, 1.7, 2.3); cx(9, 0.35, 2.5, GRAF, -1.2, 1.35, 0, p); [5.0, 3.6, -3.8, -5.0].forEach(x => { roda(0.52, 0.45, x, 1.05, p); roda(0.52, 0.45, x, -1.05, p); }); },
    esc: p => { esteiras(4.4, p); cx(1.0, 0.4, 1.0, GRAF, 0, 1.1, 0, p); cx(3.2, 1.1, 2.4, AMAR, -0.3, 1.8, 0, p); cabine(0.9, 2.9, 0.65, p, 1.1, 1.4, 1.0);
      cx(3.8, 0.42, 0.42, AMAR, 2.5, 3.1, -0.3, p, [0, 0, 0.55]); cx(2.6, 0.36, 0.36, AMAR, 4.6, 2.5, -0.3, p, [0, 0, -1.05]); cx(0.9, 0.85, 1.1, GRAF, 5.1, 1.1, -0.3, p); },
    esteira: p => { esteiras(3.8, p); cx(3.4, 1.4, 2.2, AMAR, 0, 1.6, 0, p); cabine(-0.6, 3.0, 0, p, 1.4, 1.3, 1.6); cx(0.25, 1.3, 3.3, GRAF, 2.4, 0.8, 0, p); cx(1.2, 0.2, 0.2, GRAF, 1.8, 1.0, 1.0, p); cx(1.2, 0.2, 0.2, GRAF, 1.8, 1.0, -1.0, p); },
    patrol: p => { cx(5.4, 0.42, 0.5, AMAR, 1.0, 1.5, 0, p); cx(2.2, 1.4, 2.1, AMAR, -2.2, 1.6, 0, p); cabine(-0.6, 2.7, 0, p, 1.4, 1.6, 1.7);
      roda(0.6, 0.5, 3.4, 1.0, p); roda(0.6, 0.5, 3.4, -1.0, p); [-1.6, -2.9].forEach(x => { roda(0.6, 0.5, x, 1.15, p); roda(0.6, 0.5, x, -1.15, p); }); cx(0.15, 0.6, 3.4, GRAF, 0.8, 0.5, 0, p, [0, 0.35, 0]); },
    rolo: p => { add(new T.CylinderGeometry(0.78, 0.78, 2.1, 20), CINZA, 1.7, 0.78, 0, p, [Math.PI / 2, 0, 0]); cx(0.9, 0.5, 2.3, AMAR, 1.7, 1.75, 0, p); cx(3.0, 1.2, 1.9, AMAR, -0.7, 1.3, 0, p);
      roda(0.7, 0.6, -1.3, 0.75, p); roda(0.7, 0.6, -1.3, -0.75, p); [[-0.1, 0.8], [-0.1, -0.8], [-1.2, 0.8], [-1.2, -0.8]].forEach(([x, z]) => cx(0.09, 1.3, 0.09, GRAF, x, 2.55, z, p)); cx(1.4, 0.1, 1.8, AMAR, -0.65, 3.2, 0, p); },
    pa: p => { cx(3.2, 1.3, 2.1, AMAR, -0.7, 1.5, 0, p); cabine(0.1, 2.85, 0, p, 1.3, 1.4, 1.5); [1.3, -1.7].forEach(x => { roda(0.8, 0.6, x, 1.1, p); roda(0.8, 0.6, x, -1.1, p); });
      cx(2.3, 0.3, 0.3, AMAR, 1.9, 1.8, 0.75, p, [0, 0, -0.35]); cx(2.3, 0.3, 0.3, AMAR, 1.9, 1.8, -0.75, p, [0, 0, -0.35]); cx(0.9, 1.0, 2.7, GRAF, 3.1, 0.8, 0, p); },
    trator: p => { cx(2.0, 0.8, 0.9, AMAR, 0.8, 1.2, 0, p); cabine(-0.8, 2.0, 0, p, 1.2, 1.6, 1.3); roda(0.85, 0.5, -0.9, 0.95, p); roda(0.85, 0.5, -0.9, -0.95, p); roda(0.45, 0.3, 1.4, 0.75, p); roda(0.45, 0.3, 1.4, -0.75, p); },
    gerador: p => { cx(3.2, 0.25, 1.5, GRAF, 0, 0.12, 0, p); cx(3.0, 1.6, 1.3, AMAR, 0, 1.05, 0, p); add(new T.CylinderGeometry(0.1, 0.1, 0.8, 8), GRAF, -1.0, 2.2, 0.3, p); },
    generico: p => { cx(3.0, 1.8, 2.0, AMAR, 0, 0.9, 0, p); }
  };
  const rotulo = txt => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 64; const g = cv.getContext('2d');
    g.fillStyle = 'rgba(20,21,24,.86)'; g.beginPath(); g.roundRect ? g.roundRect(4, 8, 248, 48, 10) : g.rect(4, 8, 248, 48); g.fill();
    g.fillStyle = '#fff'; g.font = '600 28px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 33);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace; const sp = new T.Sprite(new T.SpriteMaterial({ map: tx, depthTest: false }));
    sp.scale.set(6.4, 1.6, 1); sp.renderOrder = 2; return sp;
  };
  /* canteiro: piso de terra, pista com CBUQ, bordos, eixo tracejado e estacas */
  const fixo = new T.Group(); cena.add(fixo);
  const grupo = new T.Group(); cena.add(grupo);
  const montarCanteiro = (larg, prof) => {
    fixo.clear();
    cx(larg + 40, 0.2, prof + 40, 0x9C6B43, 0, -0.1, prof / 2 - 4, fixo);
    cx(larg + 40, 0.06, 8, GRAF, 0, 0.03, -8, fixo);
    cx(larg + 40, 0.07, 0.15, 0xF4F5F7, 0, 0.04, -11.6, fixo); cx(larg + 40, 0.07, 0.15, 0xF4F5F7, 0, 0.04, -4.4, fixo);
    for (let x = -(larg + 40) / 2 + 2; x < (larg + 40) / 2; x += 6) cx(3, 0.08, 0.18, 0xF2C200, x + 1.5, 0.05, -8, fixo);
    for (let x = -(larg + 40) / 2 + 4, k = 0; x < (larg + 40) / 2; x += 20, k++) {
      add(new T.CylinderGeometry(0.09, 0.09, 1.3, 6), 0xF4F5F7, x, 0.65, -3.2, fixo); add(new T.CylinderGeometry(0.1, 0.1, 0.25, 6), LAR, x, 1.4, -3.2, fixo);
    }
  };
  const alvo = new T.Vector3(); let raio = 60, teta = -1.15, fi = 0.9, rMin = 12, rMax = 320;
  const posCam = () => { cam.position.set(alvo.x + raio * Math.sin(fi) * Math.cos(teta), alvo.y + raio * Math.cos(fi), alvo.z + raio * Math.sin(fi) * Math.sin(teta)); cam.lookAt(alvo); };
  let pedido = false, vivo = true;
  const render = () => { pedido = false; if (!vivo) return; if (!document.body.contains(R.domElement)) { destruir(); return; } R.render(cena, cam); };
  const desenha = () => { if (!pedido && vivo) { pedido = true; requestAnimationFrame(render); } };
  const atualizar = lst => {
    grupo.children.slice().forEach(o => grupo.remove(o));
    const ord = lst.slice().sort((a, b) => String(a.tipo).localeCompare(String(b.tipo)) || String(a.prefixo).localeCompare(String(b.prefixo)));
    const asp = cam.aspect || 1.6, col = Math.max(2, Math.min(ord.length || 1, Math.round(Math.sqrt(ord.length * asp * 0.9)))), dx = 12, dz = 10;
    const larg = (col - 1) * dx, linhas = Math.ceil(ord.length / col), prof = Math.max(1, linhas) * dz;
    montarCanteiro(larg, prof);
    ord.forEach((e, i) => {
      const g = new T.Group(); g.userData.eid = e.equipamento_id;
      (MOD[modelo3d(e.tipo)] || MOD.generico)(g);
      const s = SIT_EQ[e.situacao] || SIT_EQ.ok;
      add(new T.CylinderGeometry(0.05, 0.05, 1.2, 6), GRAF, 0, 4.6, 0, g);
      const ind = add(new T.SphereGeometry(0.5, 16, 12), new T.Color(s.c).getHex(), 0, 5.4, 0, g);
      ind.material = new T.MeshBasicMaterial({ color: s.c });
      const rt = rotulo(e.prefixo); rt.position.set(0, 6.5, 0); g.add(rt);
      g.position.set(-larg / 2 + (i % col) * dx, 0, Math.floor(i / col) * dz + 2);
      g.rotation.y = -0.35;
      grupo.add(g);
    });
    enquadrar(); desenha();
  };
  /* enquadramento: esfera que envolve máquinas e pista; distância pelo menor ângulo de visão (vertical ou horizontal) */
  const enquadrar = () => {
    const bx = new T.Box3().setFromObject(grupo); if (bx.isEmpty()) bx.set(new T.Vector3(-10, 0, -10), new T.Vector3(10, 4, 10));
    bx.expandByPoint(new T.Vector3(bx.min.x, 0, -9));
    const esf = bx.getBoundingSphere(new T.Sphere()); alvo.copy(esf.center); alvo.y = 1.5;
    const vf = cam.fov * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * (cam.aspect || 1.6));
    raio = Math.min(rMax, Math.max(rMin, esf.radius / Math.sin(Math.min(vf, hf) / 2) * 0.74)); posCam();
  };
  const ajustar = () => { const w = box.clientWidth, hh = box.clientHeight; if (!w || !hh) return; R.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); desenha(); };
  const ro = new ResizeObserver(ajustar); ro.observe(box);
  /* órbita própria: arrastar gira, roda/pinça aproxima; clique sem arrasto abre a ficha */
  const ptrs = new Map(); let movido = 0, dist0 = 0;
  const cvs = R.domElement; cvs.style.touchAction = 'none';
  cvs.addEventListener('pointerdown', ev => { cvs.setPointerCapture(ev.pointerId); ptrs.set(ev.pointerId, { x: ev.clientX, y: ev.clientY }); movido = 0; if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; dist0 = Math.hypot(a.x - b.x, a.y - b.y); } });
  cvs.addEventListener('pointermove', ev => {
    const p = ptrs.get(ev.pointerId); if (!p) return;
    const ddx = ev.clientX - p.x, ddy = ev.clientY - p.y; p.x = ev.clientX; p.y = ev.clientY; movido += Math.abs(ddx) + Math.abs(ddy);
    if (ptrs.size === 1) { teta += ddx * 0.008; fi = Math.min(1.45, Math.max(0.25, fi - ddy * 0.006)); }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (dist0) raio = Math.min(rMax, Math.max(rMin, raio * dist0 / d)); dist0 = d; }
    posCam(); desenha();
  });
  const solta = ev => {
    const era = ptrs.size; ptrs.delete(ev.pointerId);
    if (ev.type === 'pointerup' && era === 1 && movido < 8) {
      const r = cvs.getBoundingClientRect(); const v = new T.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
      const rc = new T.Raycaster(); rc.setFromCamera(v, cam);
      const hit = rc.intersectObjects(grupo.children, true)[0];
      let o = hit && hit.object; while (o && !o.userData.eid) o = o.parent;
      if (o) aoClicar(o.userData.eid);
    }
  };
  cvs.addEventListener('pointerup', solta); cvs.addEventListener('pointercancel', solta);
  cvs.addEventListener('wheel', ev => { ev.preventDefault(); raio = Math.min(rMax, Math.max(rMin, raio * (ev.deltaY > 0 ? 1.1 : 0.9))); posCam(); desenha(); }, { passive: false });
  function destruir() {
    if (!vivo) return; vivo = false; ro.disconnect();
    geos.forEach(g => g.dispose()); Object.values(mats).forEach(m => m.dispose());
    grupo.traverse(o => { if (o.isSprite) { o.material.map.dispose(); o.material.dispose(); } if (o.isMesh && o.material.isMeshBasicMaterial) o.material.dispose(); });
    R.dispose(); R.forceContextLoss && R.forceContextLoss(); R.domElement.remove();
  }
  /* posição de tela de cada máquina (usada pelos testes automáticos de clique) */
  cvs._posicoes = () => grupo.children.map(g => { const v = g.position.clone().setY(1.5).project(cam); return [g.userData.eid, v.x, v.y]; });
  ajustar(); atualizar(lista);
  return { atualizar, destruir };
}

/* ---------- ficha do equipamento ---------- */
async function abrirFichaEquip(id) {
  const vc = pode('custos');
  const [sit, cons, alertas, abast, manut] = await Promise.all([
    q(sb.from('vw_equip_situacao').select('*').eq('equipamento_id', id).single()),
    q(sb.from('vw_equip_consumo_resumo').select('*').eq('equipamento_id', id)),
    q(sb.from('vw_equip_alertas').select('*').eq('equipamento_id', id).order('data', { ascending: false })),
    q(sb.from('abastecimentos').select('data,hora,litros,horimetro,odometro,preco_litro,valor,origem').eq('equipamento_id', id).order('data', { ascending: false }).limit(5)),
    q(sb.from('manutencoes').select('*').eq('equipamento_id', id).eq('status', 'aberta'))
  ]);
  if (!sit) { toast('Equipamento não encontrado.', 'erro'); return; }
  const c = (cons || [])[0] || {}, s = SIT_EQ[sit.situacao] || SIT_EQ.ok, un = c.unidade || '';
  const faixa = c.faixa_min != null && c.faixa_max != null ? `${nf(c.faixa_min, 1)} – ${nf(c.faixa_max, 1)} ${un}` : '[a preencher]';
  const fora = c.mm5 != null && c.faixa_min != null && (c.mm5 < c.faixa_min || c.mm5 > c.faixa_max);
  const grav = { critico: 0, atencao: 1, informativo: 2 };
  const al = (alertas || []).slice().sort((a, b) => grav[a.gravidade] - grav[b.gravidade] || String(b.data).localeCompare(String(a.data)));
  const ab = (abast || []).slice().sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 5);
  const corpo = `<div class="ficha">
    <p class="muted" style="margin-top:0">${h(sit.descricao || '')}${sit.tipo && sit.tipo !== sit.descricao ? ' · ' + h(sit.tipo) : ''} · ${h(L_PROP[sit.propriedade] || sit.propriedade || '')} · <span class="badge ${s.b}">${s.t}</span></p>
    <div class="kpis mini">
      <div class="kpi"><span>${sit.horimetro != null ? 'Horímetro' : 'Odômetro'}</span><b>${sit.horimetro != null ? nf(sit.horimetro, 1) + ' h' : sit.odometro != null ? nf(sit.odometro, 0) + ' km' : '[a preencher]'}</b><small>${sit.ultimo_abastecimento ? 'Último abast. ' + dt(sit.ultimo_abastecimento) : 'Sem abastecimento'}</small></div>
      <div class="kpi ${fora ? 'alerta' : ''}"><span>Consumo – média móvel (5)</span><b>${c.mm5 != null ? nf(c.mm5, 2) + ' ' + un : '[sem intervalos]'}</b><small>Faixa ${faixa}</small></div>
      <div class="kpi"><span>Média desde a mobilização</span><b>${c.media_total != null ? nf(c.media_total, 2) + ' ' + un : '–'}</b><small>Mês: ${c.media_mes != null ? nf(c.media_mes, 2) + ' ' + un : '–'} · ${c.n_intervalos || 0} intervalo(s)</small></div>
    </div>
    <h3>Alertas (${al.length})</h3>
    ${al.length ? `<ul class="alist">${al.map(a => `<li><span class="badge ${(GRAV[a.gravidade] || [])[1] || ''}">${(GRAV[a.gravidade] || [a.gravidade])[0]}</span> <span>${dt(a.data)} – ${h(decBr(a.detalhe))}</span> <button class="lk al-ir" data-tela="${h(a.tela)}">Resolver</button></li>`).join('')}</ul>` : '<p class="muted">Nenhum alerta.</p>'}
    <h3>Manutenções abertas (${(manut || []).length})</h3>
    ${(manut || []).length ? `<ul class="alist">${manut.map(m => `<li>${dt(m.data)} – ${h(L.manut[m.tipo] || m.tipo)}: ${h(m.descricao || '')}</li>`).join('')}</ul>` : '<p class="muted">Nenhuma.</p>'}
    <h3>Últimos abastecimentos</h3>
    ${ab.length ? `<div class="tw"><table class="grid"><thead><tr><th>Data</th><th class="n">Litros</th><th class="n">Horím.</th><th class="n">Odôm.</th>${vc ? '<th class="n">R$</th>' : ''}</tr></thead><tbody>${ab.map(a => `<tr><td>${dt(a.data)}</td><td class="n">${nf(a.litros, 0)}</td><td class="n">${a.horimetro != null ? nf(a.horimetro, 1) : '–'}</td><td class="n">${a.odometro != null ? nf(a.odometro, 0) : '–'}</td>${vc ? `<td class="n">${brl(a.valor)}</td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum abastecimento lançado.</p>'}
  </div>`;
  const o = modal(sit.prefixo, corpo);
  $$('.al-ir', o).forEach(a => a.addEventListener('click', () => { const f = $$('.acts button', o).pop(); if (f) f.click(); irTela(a.dataset.tela); }));
}

/* ================= CONSUMO E CENTRAL DE ALERTAS ================= */
const REGRA = {
  consumo_faixa: 'Consumo fora da faixa', consumo_desvio: 'Desvio da média móvel', leitura_inconsistente: 'Horímetro / odômetro inconsistente',
  preventiva: 'Preventiva próxima', preventiva_sem_cadastro: 'Preventiva sem cadastro', sem_abastecimento: 'Sem abastecimento',
  sem_rdo: 'Sem lançamento no RDO', diesel_rdo_ficha: 'Diesel RDO × ficha', melosa_capacidade: 'Melosa acima da capacidade', melosa_sem_capacidade: 'Capacidade da melosa'
};
const TELA_ABA = { consumo: 'Consumo', historico: 'Histórico de abastecimentos', frota: 'Frota', abastecimento: 'Abastecimento diário', melosa: 'Alertas' };
/* abre Equipamentos numa aba (ou o RDO) a partir de um alerta */
function irTela(tela) {
  if (tela === 'rdo') { location.hash = '#rdo'; return; }
  S.equipAba = TELA_ABA[tela] || 'Frota';
  if ((location.hash || '').slice(1).split('-')[0] === 'equipamentos') rotear(); else location.hash = '#equipamentos';
}
const situFaixa = (v, mn, mx) => v == null ? ['Sem intervalo', ''] : mn == null || mx == null ? ['Faixa [a preencher]', ''] : v < mn ? ['Abaixo da faixa', 'b-av'] : v > mx ? ['Acima da faixa', 'b-er'] : ['Dentro da faixa', 'b-ok'];

async function consumoEquip(c) {
  const tok = S.nav, gestor = pode('aprovar');
  const [res, eqs] = await Promise.all([q(sb.from('vw_equip_consumo_resumo').select('*').eq('obra_id', S.obra.id)), q(sb.from('equipamentos').select('id,prefixo,tipo,status').eq('obra_id', S.obra.id))]);
  if (tok !== S.nav) return;
  const linhas = res.slice().sort((a, b) => String(a.tipo).localeCompare(String(b.tipo)) || String(a.prefixo).localeCompare(String(b.prefixo)));
  c.innerHTML = `<p class="muted">Consumo por intervalo entre abastecimentos: litros desde a leitura anterior ÷ (horímetro atual − anterior) para máquinas, km rodados ÷ litros para caminhões. Média do mês e desde a mobilização ponderadas pelos litros. Faixa editável pelo gestor.</p>
    <div class="bar"><label class="chk"><input type="checkbox" id="cD"> Mostrar desmobilizados</label><label class="chk"><input type="checkbox" id="cS"> Só com consumo calculado</label><span class="sp"></span>${gestor ? '<button id="cF">Faixas por tipo</button>' : ''}<button id="cX">Excel</button></div>
    <div id="cT"></div>
    <div class="card" id="cI"><div class="bar"><h3 style="margin:0">Intervalos do equipamento</h3><span class="sp"></span><label>Prefixo <select id="cP"><option value="">Escolha…</option>${linhas.filter(x => x.n_intervalos > 0 || x.status !== 'desmobilizado').map(x => `<option value="${x.equipamento_id}">${h(x.prefixo)}</option>`).join('')}</select></label></div><div id="cIT"><p class="muted">Escolha um prefixo para ver cada intervalo, a média móvel e as ocorrências de leitura.</p></div></div>`;
  const head = ['Prefixo', 'Tipo', 'Un.', 'Último', 'Média móvel (5)', 'Média do mês', 'Desde a mobilização', 'Intervalos', 'Faixa', 'Situação'];
  const vis = () => linhas.filter(x => ($('#cD').checked || x.status !== 'desmobilizado') && (!$('#cS').checked || x.n_intervalos > 0));
  const fx = x => x.faixa_min != null && x.faixa_max != null ? `${nf(x.faixa_min, 1)} – ${nf(x.faixa_max, 1)}` : '[a preencher]';
  const tab = () => {
    const L2 = vis();
    $('#cT').innerHTML = `<div class="tw"><table class="grid"><thead><tr>${head.map((x, i) => `<th class="${i > 2 && i < 8 ? 'n' : ''}">${x}</th>`).join('')}</tr></thead><tbody>${L2.map(x => {
      const sf = situFaixa(x.mm5, x.faixa_min, x.faixa_max);
      return `<tr class="clk" data-eq="${x.equipamento_id}" tabindex="0"><td><b>${h(x.prefixo)}</b></td><td>${h(x.tipo)}</td><td>${h(x.unidade || '')}</td><td class="n">${x.ultimo != null ? nf(x.ultimo, 2) : '–'}</td><td class="n"><b>${x.mm5 != null ? nf(x.mm5, 2) : '–'}</b></td><td class="n">${x.media_mes != null ? nf(x.media_mes, 2) : '–'}</td><td class="n">${x.media_total != null ? nf(x.media_total, 2) : '–'}</td><td class="n">${x.n_intervalos || 0}</td><td>${fx(x)}</td><td>${sf[1] ? `<span class="badge ${sf[1]}">${sf[0]}</span>` : `<span class="muted">${sf[0]}</span>`}</td></tr>`;
    }).join('') || `<tr><td colspan="${head.length}" class="muted">Nenhum equipamento.</td></tr>`}</tbody></table></div>`;
  };
  $('#cT').onclick = ev => { const r = ev.target.closest('tr[data-eq]'); if (r) abrirFichaEquip(r.dataset.eq).catch(erro); };
  $('#cT').onkeydown = ev => { if (ev.key === 'Enter') { const r = ev.target.closest('tr[data-eq]'); if (r) abrirFichaEquip(r.dataset.eq).catch(erro); } };
  $('#cD').onchange = tab; $('#cS').onchange = tab; tab();
  $('#cX').onclick = () => xlsxExport('CONSUMO_EQUIP', 'Consumo dos equipamentos', head, vis().map(x => [x.prefixo, x.tipo, x.unidade || '', x.ultimo, x.mm5, x.media_mes, x.media_total, x.n_intervalos || 0, fx(x), situFaixa(x.mm5, x.faixa_min, x.faixa_max)[0]]), { sub: [`Emitido em ${dt(hoje())}`] });
  if (gestor) $('#cF').onclick = () => editarFaixas(eqs).then(ok => ok && consumoEquip(c)).catch(erro);
  $('#cP').onchange = async () => {
    const id = $('#cP').value; if (!id) return;
    const rows = (await q(sb.from('vw_equip_consumo').select('*').eq('equipamento_id', id))).slice().sort((a, b) => String(b.data).localeCompare(String(a.data)) || String(b.hora || '').localeCompare(String(a.hora || '')));
    const oc = r => [r.hor_volta && 'horímetro voltou', r.hor_salto && 'salto de horímetro', r.odo_volta && 'odômetro voltou', r.odo_suspeito && 'odômetro suspeito', r.sem_horimetro && 'sem horímetro', r.sem_odometro && 'sem odômetro'].filter(Boolean).join(', ');
    const hI = ['Data', 'Litros', 'Leitura anterior', 'Leitura atual', 'Δ (h ou km)', 'Litros do intervalo', 'Consumo', 'Média móvel (5)', 'Ocorrência'];
    $('#cIT').innerHTML = rows.length ? `<div class="tw"><table class="grid"><thead><tr>${hI.map((x, i) => `<th class="${i > 0 && i < 8 ? 'n' : ''}">${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => {
      const hor = r.horimetro != null || r.hant != null; const ant = hor ? r.hant : r.oant, at = hor ? r.horimetro : r.odometro;
      const fora = r.consumo != null && r.faixa_min != null && (r.consumo < r.faixa_min || r.consumo > r.faixa_max);
      return `<tr><td>${dt(r.data)}</td><td class="n">${nf(r.litros, 0)}</td><td class="n">${ant != null ? nf(ant, hor ? 1 : 0) : '–'}</td><td class="n">${at != null ? nf(at, hor ? 1 : 0) : '–'}</td><td class="n">${r.dh != null ? nf(r.dh, 1) + ' h' : r.dkm != null ? nf(r.dkm, 0) + ' km' : '–'}</td><td class="n">${r.litros_h ?? r.litros_o ?? '–'}</td><td class="n" ${fora ? 'style="color:var(--er);font-weight:600"' : ''}>${r.consumo != null ? nf(r.consumo, 2) + ' ' + r.unidade : '–'}</td><td class="n">${r.mm5 != null ? nf(r.mm5, 2) : '–'}</td><td>${oc(r) ? `<span class="badge ${r.hor_volta || r.odo_volta ? 'b-er' : 'b-av'}">${oc(r)}</span>` : ''}</td></tr>`;
    }).join('')}</tbody></table></div>` : '<p class="muted">Sem abastecimentos lançados.</p>';
  };
}

async function editarFaixas(eqs) {
  const fx = await q(sb.from('equip_faixa_consumo').select('*').eq('obra_id', S.obra.id));
  const fm = Object.fromEntries(fx.map(f => [f.tipo, f]));
  const tipos = [...new Set([...eqs.filter(e => e.status !== 'desmobilizado').map(e => e.tipo), ...fx.map(f => f.tipo)])].filter(Boolean).sort();
  const caminhao = t => /caminh|melosa|pipa|carreta|comboio/i.test(semAc(t));
  const corpo = `<p class="muted" style="margin-top:0">Deixe em branco o que não tiver referência. Valores vazios não geram alerta de faixa (o desvio de ±20% da média do próprio equipamento continua valendo).</p>
    <div class="tw"><table class="grid"><thead><tr><th>Tipo</th><th>Unidade</th><th class="n">Mínimo</th><th class="n">Máximo</th><th>Origem</th></tr></thead><tbody>${tipos.map((t, i) => {
      const f = fm[t] || {}; const un = f.unidade || (caminhao(t) ? 'km/l' : 'l/h');
      return `<tr data-t="${h(t)}"><td>${h(t)}</td><td><select aria-label="Unidade ${h(t)}"><option ${un === 'l/h' ? 'selected' : ''}>l/h</option><option ${un === 'km/l' ? 'selected' : ''}>km/l</option></select></td>
        <td class="n"><input inputmode="decimal" aria-label="Mínimo ${h(t)}" value="${f.minimo != null ? nf(f.minimo, 1) : ''}" style="width:80px"></td><td class="n"><input inputmode="decimal" aria-label="Máximo ${h(t)}" value="${f.maximo != null ? nf(f.maximo, 1) : ''}" style="width:80px"></td>
        <td><input aria-label="Origem ${h(t)}" value="${h(f.origem || '')}" placeholder="ex.: catálogo, média da obra"></td></tr>`;
    }).join('')}</tbody></table></div>`;
  let salvou = false;
  await new Promise(fim => {
    const o = modal('Faixa de consumo por tipo', corpo, [{ t: 'Salvar', c: 'pri', f: async ov => {
      const lin = $$('tr[data-t]', ov).map(tr => { const [un, mn, mx, org] = $$('select,input', tr).map(x => x.value.trim()); return { obra_id: S.obra.id, tipo: tr.dataset.t, unidade: un, minimo: numBr(mn), maximo: numBr(mx), origem: org || null, atualizado_em: new Date().toISOString() }; });
      const ruim = lin.find(l => l.minimo != null && l.maximo != null && l.minimo > l.maximo); if (ruim) { toast(`${ruim.tipo}: mínimo maior que o máximo.`, 'erro'); return false; }
      await q(sb.from('equip_faixa_consumo').upsert(lin, { onConflict: 'obra_id,tipo' })); salvou = true; toast('Faixas salvas.');
    } }]);
    new MutationObserver((m, ob) => { if (!document.body.contains(o)) { ob.disconnect(); fim(); } }).observe(document.body, { childList: true });
  });
  return salvou;
}

async function alertasEquip(c) {
  const tok = S.nav;
  const al = await q(sb.from('vw_equip_alertas').select('*').eq('obra_id', S.obra.id));
  if (tok !== S.nav) return;
  const ordG = { critico: 0, atencao: 1, informativo: 2 };
  const base = al.slice().sort((a, b) => ordG[a.gravidade] - ordG[b.gravidade] || String(b.data).localeCompare(String(a.data)) || String(a.prefixo).localeCompare(String(b.prefixo)));
  const regras = [...new Set(base.map(a => a.regra))];
  const prefs = [...new Set(base.map(a => a.prefixo).filter(Boolean))].sort();
  const n = g => base.filter(a => a.gravidade === g).length;
  c.innerHTML = `<div class="kpis mini">
      <button class="kpi kpi-bt ${n('critico') ? 'alerta' : ''}" data-g="critico"><span>Críticos</span><b>${n('critico')}</b><small>resolver hoje</small></button>
      <button class="kpi kpi-bt" data-g="atencao"><span>Em atenção</span><b>${n('atencao')}</b><small>conferir na semana</small></button>
      <button class="kpi kpi-bt" data-g="informativo"><span>Informativos</span><b>${n('informativo')}</b><small>cadastro e conferência</small></button>
    </div>
    <div class="bar"><label>Gravidade <select id="aG"><option value="">Todas</option>${Object.entries(GRAV).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select></label>
      <label>Regra <select id="aR"><option value="">Todas</option>${regras.map(r => `<option value="${r}">${h(REGRA[r] || r)}</option>`).join('')}</select></label>
      <label>Prefixo <select id="aP"><option value="">Todos</option>${prefs.map(p => `<option>${h(p)}</option>`).join('')}</select></label>
      <span class="sp"></span><button id="aX">Excel</button></div>
    <p class="muted" id="aL"></p>
    <div id="aT"></div>`;
  const cfg = await q(sb.from('equip_config').select('*').eq('obra_id', S.obra.id));
  const k = cfg[0] || {};
  $('#aL').textContent = `Limites da obra: consumo fora da faixa ou ±${k.desvio_media_pct ?? 20}% da média móvel; horímetro que volta ou salta mais de ${k.salto_horimetro_h_dia ?? 24} h/dia; km/l acima de ${k.km_l_max_plausivel ?? 10} = odômetro suspeito; preventiva a ${k.margem_preventiva_h ?? 50} h; sem abastecimento há mais de ${k.dias_sem_abastecimento ?? 3} dias; diesel RDO × ficha acima de ${k.dif_diesel_rdo_pct ?? 5}%; melosa com ${k.melosa_capacidade_l ? nf(k.melosa_capacidade_l, 0) + ' l' : 'capacidade [a preencher]'}. Consumo e leituras: últimos 30 dias.`;
  const vis = () => base.filter(a => (!$('#aG').value || a.gravidade === $('#aG').value) && (!$('#aR').value || a.regra === $('#aR').value) && (!$('#aP').value || a.prefixo === $('#aP').value));
  const head = ['Gravidade', 'Prefixo', 'Data', 'Regra', 'Detalhe', ''];
  const tab = () => {
    const L2 = vis();
    $('#aT').innerHTML = `<div class="tw"><table class="grid"><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${L2.map((a, i) => `<tr><td><span class="badge ${(GRAV[a.gravidade] || [])[1] || ''}">${(GRAV[a.gravidade] || [a.gravidade])[0]}</span></td>
      <td>${a.equipamento_id && a.prefixo ? `<button class="lk" data-eq="${a.equipamento_id}">${h(a.prefixo)}</button>` : '<span class="muted">Obra</span>'}</td><td>${dt(a.data)}</td><td>${h(REGRA[a.regra] || a.regra)}</td><td>${h(decBr(a.detalhe))}</td>
      <td><button class="lk" data-tela="${h(a.tela)}">Resolver</button></td></tr>`).join('') || `<tr><td colspan="6" class="muted">Nenhum alerta com esses filtros.</td></tr>`}</tbody></table></div>`;
  };
  $('#aT').onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.eq) abrirFichaEquip(b.dataset.eq).catch(erro); else if (b.dataset.tela) irTela(b.dataset.tela); };
  $$('.kpi-bt', c).forEach(b => b.onclick = () => { $('#aG').value = $('#aG').value === b.dataset.g ? '' : b.dataset.g; tab(); });
  ['#aG', '#aR', '#aP'].forEach(s => $(s).onchange = tab); tab();
  $('#aX').onclick = () => xlsxExport('ALERTAS_EQUIP', 'Alertas de equipamentos', head.slice(0, 5), vis().map(a => [(GRAV[a.gravidade] || [a.gravidade])[0], a.prefixo || 'Obra', dt(a.data), REGRA[a.regra] || a.regra, decBr(a.detalhe)]), { sub: [`Emitido em ${dt(hoje())}`] });
}
