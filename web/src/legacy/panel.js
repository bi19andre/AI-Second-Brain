(function(){
'use strict';
/* carga embutida: {modo:'retrato'|'ao-vivo', grafo_estado, status:{…}, grafo:{…}|null}; no modo ao vivo
   D e GR são trocados quando o servidor avisa (SSE) — por isso "let" e índices recalculáveis */
const BOOT = JSON.parse(document.getElementById('dados').textContent);
/* a aba Grafo é o universo (o vault inteiro do Obsidian, em 3D) + a coluna das specs abertas — o que era a página
   única "/" antes de o painel completo virar a página só ("/", "/foco" e "/completo" servem a mesma). FOCO segue
   como constante porque o motor do grafo pergunta por ela */
const FOCO = true;
const PANEL = document.getElementById('panel');     // quem rola é o painel (moldura do bi19), não a janela
let D = BOOT.status;
let HOJE = D.hoje;
const HAS_D3 = typeof window.d3 !== 'undefined';
const NS = 'http://www.w3.org/2000/svg';

/* ── DOM: todo texto entra por textContent/createTextNode (nunca innerHTML) ── */
function h(tag, attrs){
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs){
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.slice(0,2) === 'on') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
  return el;
}
function add(el, c){
  if (c == null || c === false) return;
  if (Array.isArray(c)) { c.forEach(x => add(el, x)); return; }
  el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
}
function sv(tag, attrs){
  const el = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) if (attrs[k] != null) el.setAttribute(k, attrs[k]);
  return el;
}
/* ── ícones: Lucide (os mesmos do react-icons/lu do app do bi19; ISC), traço 1,75, tamanho 1em ── */
const LU = {"list-checks":[["path",{"d":"m3 17 2 2 4-4"}],["path",{"d":"m3 7 2 2 4-4"}],["path",{"d":"M13 6h8"}],["path",{"d":"M13 12h8"}],["path",{"d":"M13 18h8"}]],"chart-gantt":[["path",{"d":"M10 6h8"}],["path",{"d":"M12 16h6"}],["path",{"d":"M3 3v16a2 2 0 0 0 2 2h16"}],["path",{"d":"M8 11h7"}]],"scroll-text":[["path",{"d":"M15 12h-5"}],["path",{"d":"M15 8h-5"}],["path",{"d":"M19 17V5a2 2 0 0 0-2-2H4"}],["path",{"d":"M8 21h12a2 2 0 0 0 2-2v-1a1 1 0 0 0-1-1H11a1 1 0 0 0-1 1v1a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v2a1 1 0 0 0 1 1h3"}]],"notebook-pen":[["path",{"d":"M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"}],["path",{"d":"M2 6h4"}],["path",{"d":"M2 10h4"}],["path",{"d":"M2 14h4"}],["path",{"d":"M2 18h4"}],["path",{"d":"M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"}]],"orbit":[["circle",{"cx":"12","cy":"12","r":"3"}],["circle",{"cx":"19","cy":"5","r":"2"}],["circle",{"cx":"5","cy":"19","r":"2"}],["path",{"d":"M10.4 21.9a10 10 0 0 0 9.941-15.416"}],["path",{"d":"M13.5 2.1a10 10 0 0 0-9.841 15.416"}]],"x":[["path",{"d":"M18 6 6 18"}],["path",{"d":"m6 6 12 12"}]],"arrow-up-right":[["path",{"d":"M7 7h10v10"}],["path",{"d":"M7 17 17 7"}]],"plus":[["path",{"d":"M5 12h14"}],["path",{"d":"M12 5v14"}]],"minus":[["path",{"d":"M5 12h14"}]],"scan":[["path",{"d":"M3 7V5a2 2 0 0 1 2-2h2"}],["path",{"d":"M17 3h2a2 2 0 0 1 2 2v2"}],["path",{"d":"M21 17v2a2 2 0 0 1-2 2h-2"}],["path",{"d":"M7 21H5a2 2 0 0 1-2-2v-2"}]],"shuffle":[["path",{"d":"m18 14 4 4-4 4"}],["path",{"d":"m18 2 4 4-4 4"}],["path",{"d":"M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22"}],["path",{"d":"M2 6h1.972a4 4 0 0 1 3.6 2.2"}],["path",{"d":"M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45"}]],"triangle-alert":[["path",{"d":"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"}],["path",{"d":"M12 9v4"}],["path",{"d":"M12 17h.01"}]],"external-link":[["path",{"d":"M15 3h6v6"}],["path",{"d":"M10 14 21 3"}],["path",{"d":"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"}]],"search":[["circle",{"cx":"11","cy":"11","r":"8"}],["path",{"d":"m21 21-4.3-4.3"}]],"palette":[["circle",{"cx":"13.5","cy":"6.5","r":".5","fill":"currentColor"}],["circle",{"cx":"17.5","cy":"10.5","r":".5","fill":"currentColor"}],["circle",{"cx":"8.5","cy":"7.5","r":".5","fill":"currentColor"}],["circle",{"cx":"6.5","cy":"12.5","r":".5","fill":"currentColor"}],["path",{"d":"M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"}]],"arrow-up":[["path",{"d":"m5 12 7-7 7 7"}],["path",{"d":"M12 19V5"}]],"arrow-down":[["path",{"d":"M12 5v14"}],["path",{"d":"m19 12-7 7-7-7"}]],"trash2":[["path",{"d":"M3 6h18"}],["path",{"d":"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"}],["path",{"d":"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"}],["line",{"x1":"10","x2":"10","y1":"11","y2":"17"}],["line",{"x1":"14","x2":"14","y1":"11","y2":"17"}]],"rotate-ccw":[["path",{"d":"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"}],["path",{"d":"M3 3v5h5"}]],"eye":[["path",{"d":"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"}],["circle",{"cx":"12","cy":"12","r":"3"}]],"eye-off":[["path",{"d":"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"}],["path",{"d":"M14.084 14.158a3 3 0 0 1-4.242-4.242"}],["path",{"d":"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"}],["path",{"d":"m2 2 20 20"}]],"square-kanban":[["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2"}],["path",{"d":"M8 7v7"}],["path",{"d":"M12 7v4"}],["path",{"d":"M16 7v9"}]],"table":[["path",{"d":"M12 3v18"}],["rect",{"width":"18","height":"18","x":"3","y":"3","rx":"2"}],["path",{"d":"M3 9h18"}],["path",{"d":"M3 15h18"}]],"chart-column":[["path",{"d":"M3 3v16a2 2 0 0 0 2 2h16"}],["path",{"d":"M18 17V9"}],["path",{"d":"M13 17V5"}],["path",{"d":"M8 17v-3"}]],"chart-line":[["path",{"d":"M3 3v16a2 2 0 0 0 2 2h16"}],["path",{"d":"m19 9-5 5-4-4-3 3"}]],"calendar-days":[["path",{"d":"M8 2v4"}],["path",{"d":"M16 2v4"}],["rect",{"width":"18","height":"18","x":"3","y":"4","rx":"2"}],["path",{"d":"M3 10h18"}],["path",{"d":"M8 14h.01"}],["path",{"d":"M12 14h.01"}],["path",{"d":"M16 14h.01"}],["path",{"d":"M8 18h.01"}],["path",{"d":"M12 18h.01"}],["path",{"d":"M16 18h.01"}]],"sliders-horizontal":[["line",{"x1":"21","x2":"14","y1":"4","y2":"4"}],["line",{"x1":"10","x2":"3","y1":"4","y2":"4"}],["line",{"x1":"21","x2":"12","y1":"12","y2":"12"}],["line",{"x1":"8","x2":"3","y1":"12","y2":"12"}],["line",{"x1":"21","x2":"16","y1":"20","y2":"20"}],["line",{"x1":"12","x2":"3","y1":"20","y2":"20"}],["line",{"x1":"14","x2":"14","y1":"2","y2":"6"}],["line",{"x1":"8","x2":"8","y1":"10","y2":"14"}],["line",{"x1":"16","x2":"16","y1":"18","y2":"22"}]]};
LU['arrow-left'] = [['path', {d:'m12 19-7-7 7-7'}], ['path', {d:'M19 12H5'}]];
LU['chevron-down'] = [['path', {d:'m6 9 6 6 6-6'}]];
LU['focus'] = [['circle', {cx:'12', cy:'12', r:'3'}], ['path', {d:'M3 7V5a2 2 0 0 1 2-2h2'}], ['path', {d:'M17 3h2a2 2 0 0 1 2 2v2'}],
  ['path', {d:'M21 17v2a2 2 0 0 1-2 2h-2'}], ['path', {d:'M7 21H5a2 2 0 0 1-2-2v-2'}]];
LU['panel-left-close'] = [['rect', {x:'3', y:'3', width:'18', height:'18', rx:'2'}], ['path', {d:'M9 3v18'}], ['path', {d:'m16 15-3-3 3-3'}]];
LU['panel-left-open'] = [['rect', {x:'3', y:'3', width:'18', height:'18', rx:'2'}], ['path', {d:'M9 3v18'}], ['path', {d:'m14 9 3 3-3 3'}]];
LU['maximize'] = [['path', {d:'M8 3H5a2 2 0 0 0-2 2v3'}], ['path', {d:'M21 8V5a2 2 0 0 0-2-2h-3'}], ['path', {d:'M3 16v3a2 2 0 0 0 2 2h3'}], ['path', {d:'M16 21h3a2 2 0 0 0 2-2v-3'}]];
LU['minimize'] = [['path', {d:'M8 3v3a2 2 0 0 1-2 2H3'}], ['path', {d:'M21 8h-3a2 2 0 0 1-2-2V3'}], ['path', {d:'M3 16h3a2 2 0 0 1 2 2v3'}], ['path', {d:'M16 21v-3a2 2 0 0 1 2-2h3'}]];
LU['palette'] = [['circle', {cx:'13.5', cy:'6.5', r:'.5', fill:'currentColor'}], ['circle', {cx:'17.5', cy:'10.5', r:'.5', fill:'currentColor'}], ['circle', {cx:'8.5', cy:'7.5', r:'.5', fill:'currentColor'}], ['circle', {cx:'6.5', cy:'12.5', r:'.5', fill:'currentColor'}], ['path', {d:'M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z'}]];
function ico(name, label){
  const s = sv('svg', {viewBox:'0 0 24 24', fill:'none', stroke:'currentColor', 'stroke-width':'1.75',
    'stroke-linecap':'round', 'stroke-linejoin':'round', class:'ico'});
  if (label){ s.setAttribute('role', 'img'); s.setAttribute('aria-label', label); } else s.setAttribute('aria-hidden', 'true');
  (LU[name] || []).forEach(c => s.appendChild(sv(c[0], c[1])));
  return s;
}
function fold(s){ return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
function debounce(fn, ms){ let t; return function(){ clearTimeout(t); const a = arguments; t = setTimeout(() => fn.apply(null, a), ms); }; }

/* ── datas (tudo em UTC sobre datas-calendário já locais de São Paulo) ── */
function pd(s){ const a = s.split('-'); return new Date(Date.UTC(+a[0], +a[1]-1, +a[2])); }
function ds(d){ return d.toISOString().slice(0,10); }
function addD(d, n){ return new Date(d.getTime() + n*86400000); }
function segunda(s){ const d = pd(s); return ds(addD(d, -((d.getUTCDay()+6)%7))); }
function br(s){ return s ? s.slice(8,10)+'/'+s.slice(5,7)+'/'+s.slice(0,4) : '—'; }
function brc(s){ return s ? s.slice(8,10)+'/'+s.slice(5,7) : '—'; }
function dias(a, b){ return Math.round((pd(b) - pd(a)) / 86400000); }
const MESES = ['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
const NF = new Intl.NumberFormat('pt-BR');
function nfmt(v){ return NF.format(v); }

/* ── status das specs: ciclo de vida = rampa ordinal de uma cor (claro → escuro) ── */
const ST = {
  'rascunho':          {l:'Rascunho',           c:'var(--st-rascunho)'},
  'aprovada':          {l:'Aprovada',           c:'var(--st-aprovada)'},
  'em-desenvolvimento':{l:'Em desenvolvimento', c:'var(--st-dev)'},
  'implementada':      {l:'Implementada',       c:'var(--st-impl)'},
  'estudo':            {l:'Estudo',             c:'var(--st-estudo)'},
  'guia':              {l:'Guia / doc viva',    c:'var(--st-guia)'},
  'desconhecido':      {l:'Sem status',         c:'var(--st-desconhecido)'},
  'arquivada':         {l:'Arquivada',          c:'var(--st-arquivada)'},
  'sem-historico':     {l:'Antes do histórico', c:'url(#hatch)'}
};
const ST_LEGEND = ['rascunho','aprovada','em-desenvolvimento','implementada','estudo','guia','desconhecido','arquivada','sem-historico'];
const GROUPS = [
  {k:'em-desenvolvimento', l:'Em desenvolvimento', st:['em-desenvolvimento']},
  {k:'aprovada',           l:'Aprovadas',          st:['aprovada']},
  {k:'rascunho',           l:'Rascunhos',          st:['rascunho']},
  {k:'implementada',       l:'Implementadas',      st:['implementada']},
  {k:'estudo-guia',        l:'Estudos e guias',    st:['estudo','guia']},
  {k:'desconhecido',       l:'Sem status declarado', st:['desconhecido']},
  {k:'arquivada',          l:'Arquivadas',         st:['arquivada']}
];
function stm(k){ return ST[k] || ST.desconhecido; }
function swatch(k, cls){
  if (k === 'sem-historico') return h('span', {class:(cls||'dot')+' hatch'});
  if (k === 'desconhecido') return h('span', {class:(cls||'dot')+' outline'});   // contorno tracejado
  return h('span', {class:cls||'dot', style:'background:'+stm(k).c});
}
function badge(k){ return h('span', {class:'badge', title:stm(k).l}, swatch(k), h('span', {class:'bl'}, stm(k).l)); }
function plural(n, um, varios){ return nfmt(n) + ' ' + (n === 1 ? um : varios); }
function warnIcon(){ const s = ico('triangle-alert'); s.classList.add('warnicon'); return s; }
function cleanMd(t){
  return String(t || '').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/<br\s*\/?>/gi, ' ').replace(/[`*]/g, '').trim();
}
function shortTitle(t){
  return cleanMd(t).replace(/^\s*spec\s*[:—–-]\s*/i, '').replace(/\s*[—–-]\s*spec\s*$/i, '').trim();
}
/* ── "Abrir no Obsidian": obsidian://open?path=<caminho absoluto como o Obsidian o vê> (o servidor manda a base:
   Windows, Linux e Mac o próprio caminho; WSL o caminho do Windows) ── */
function obsHref(rel){
  if (!rel || rel.slice(0, 8) === 'memoria/') return null;
  const uni = GR && GR.universo && GR.obsidian_raiz &&
    (rel.indexOf('/') < 0 || (GR.projetos || []).indexOf(rel.split('/')[0]) >= 0);
  const b = uni ? GR.obsidian_raiz : (D.fontes && D.fontes.obsidian_base);
  if (!b) return null;
  const sep = b.indexOf('\\') >= 0 ? '\\' : '/';   // base do Windows usa "\\"; Linux e Mac, "/"
  return 'obsidian://open?path=' + encodeURIComponent(b + sep + rel.split('/').join(sep));
}
function obsIcon(){ return ico('external-link'); }
function obsLink(rel, what, withText){
  const href = obsHref(rel);
  if (!href) return null;
  return h('a', {class:'obs' + (withText ? ' txt' : ''), href, title:'Abrir no Obsidian',
    'aria-label': withText ? null : 'Abrir ' + (what || rel) + ' no Obsidian'}, obsIcon(), withText ? 'Abrir no Obsidian' : null);
}
/* nota de sessão já consolidada saiu do inbox: o arquivo não existe mais no vault */
function notaRel(n){ return n.tipo === 'sessao' && n.consolidada ? null : n.arquivo; }

let ADR, NOTA, SPEC;             /* índices de D — recalculados em indexData() a cada versão nova */

/* ── tooltip único (valor primeiro, rótulo depois; chave de linha, não caixa) ── */
const tip = document.getElementById('tip');
let tipOwner = null, tipOff = null;
function showTip(ev, title, rows, total, off){
  if (tipOff && tipOff !== off) tipOff();
  tipOwner = ev.currentTarget || ev.target; tipOff = off || null;
  tip.replaceChildren();
  if (title) tip.appendChild(h('div', {class:'t'}, title));
  for (const r of rows){
    tip.appendChild(h('div', {class:'r'},
      r.c ? h('span', {class:'k', style:'background:'+r.c}) : null,
      r.v != null ? h('b', null, typeof r.v === 'number' ? nfmt(r.v) : r.v) : null,
      h('span', null, r.l)));
  }
  if (total != null) tip.appendChild(h('div', {class:'tot'}, 'Total: ' + nfmt(total)));
  tip.hidden = false;
  moveTip(ev);
}
function moveTip(ev){
  const pad = 14, r = tip.getBoundingClientRect();
  let x = ev.clientX + pad, y = ev.clientY + pad;
  if (ev.pointerType === 'touch'){          // acima do dedo, centrado
    x = ev.clientX - r.width / 2; y = ev.clientY - r.height - 24;
    if (y < 8) y = ev.clientY + 28;
  }
  if (x + r.width > innerWidth - 8) x = ev.pointerType === 'touch' ? innerWidth - 8 - r.width : ev.clientX - r.width - pad;
  if (y + r.height > innerHeight - 8) y = ev.clientY - r.height - pad;
  tip.style.left = Math.max(8, x) + 'px'; tip.style.top = Math.max(8, y) + 'px';
}
function hideTip(){
  tip.hidden = true; tipOwner = null;
  if (tipOff){ const f = tipOff; tipOff = null; f(); }
}
/* no toque o pointerleave vem logo após o pointerup: ali o tooltip fica até tocar fora ou rolar */
function leaveTip(ev){ if (!ev || ev.pointerType !== 'touch') hideTip(); }
document.addEventListener('pointerdown', ev => { if (!tip.hidden && ev.target !== tipOwner) hideTip(); }, true);
addEventListener('scroll', () => { if (!tip.hidden) hideTip(); }, {passive:true, capture:true});
function noD3(ctx){
  return h('p', {class:'empty'}, 'Gráfico indisponível: a biblioteca d3 (cdnjs) não carregou. ' +
    (ctx || 'Use "Ver como tabela" e a lista abaixo.'));
}

/* ── controles ── */
function seg(label, opts, cur, onpick){
  const g = h('div', {class:'fgroup'}, h('span', {class:'flabel'}, label));
  const box = h('div', {class:'seg', role:'group', 'aria-label':label});
  opts.forEach(o => {
    const b = h('button', {type:'button', 'aria-pressed': String(o.v === cur)}, o.i ? ico(o.i) : null, o.l);
    b.addEventListener('click', () => {
      box.querySelectorAll('button').forEach(bb => bb.setAttribute('aria-pressed', String(bb === b)));
      onpick(o.v);
    });
    box.appendChild(b);
  });
  g.appendChild(box);
  return g;
}
function selectEl(label, opts, cur, onchange){
  const s = h('select', {'aria-label':label, onchange: e => onchange(e.target.value)});
  for (const o of opts){ const op = h('option', {value:o.v}, o.l); if (o.v === cur) op.selected = true; s.appendChild(op); }
  return s;
}
function searchEl(ph, cur, oninput){
  const i = h('input', {type:'search', placeholder:ph, 'aria-label':ph, value:cur});
  i.addEventListener('input', debounce(() => oninput(i.value), 140));
  return i;
}

/* ════════════════ aba 1 — andamento das specs ════════════════ */
const S = {q:'', st:'', arq:false};
let specListHost, specCount, kpiBox;
function specPassa(s){
  if (!S.arq && s.arquivada) return false;
  if (S.st === 'parada'){ if (!s.parada) return false; }
  else if (S.st){ const g = GROUPS.find(g => g.k === S.st); if (g && !g.st.includes(s.status)) return false; }
  if (S.q){
    const hay = fold([s.slug, s.titulo, s.index ? s.index.tag : '', s.status_texto].join(' '));
    if (!fold(S.q).split(/\s+/).every(w => hay.includes(w))) return false;
  }
  return true;
}
let specsStale = false;   /* dados novos chegaram com a aba montada: redesenha ao mostrar */
/* página Specs: o mesmo recurso em duas visualizações (kanban das etapas | tabela de andamento), escolhida na barra */
const SV = {v: (() => { try { return localStorage.getItem('vault-panel:specs-vista') === 'tabela' ? 'tabela' : 'kanban'; } catch (e) { return 'kanban'; } })()};
let svUI = null;
function renderSpecsPage(){
  const host = document.getElementById('p-specs');
  if (!svUI){
    svUI = {kan: h('div', {id:'v-kanban'}), tab: h('div', {id:'v-tabela'})};
    host.replaceChildren(h('div', {class:'vbar'}, seg('Visualização', [{v:'kanban', l:'Kanban', i:'square-kanban'}, {v:'tabela', l:'Tabela', i:'table'}], SV.v,
      v => { SV.v = v; try { localStorage.setItem('vault-panel:specs-vista', v); } catch (e) {} renderSpecsPage(); })), svUI.kan, svUI.tab);
  }
  svUI.kan.hidden = SV.v !== 'kanban'; svUI.tab.hidden = SV.v !== 'tabela';
  if (SV.v === 'kanban') renderAbertas(); else renderSpecs();
}
function renderSpecs(){
  const host = document.getElementById('v-tabela');
  if (host.dataset.ok){
    if (specsStale){ specsStale = false; fillKpis(); drawSpecList(); }
    return;
  }
  host.dataset.ok = '1'; specsStale = false;
  kpiBox = h('div', {class:'kpis', role:'group', 'aria-label':'Specs abertas por status (clique para filtrar)'});
  fillKpis();
  host.appendChild(kpiBox);
  host.appendChild(h('details', {class:'method'},
    h('summary', null, 'Andamento = "~NN%" do _INDEX ou critérios marcados; parada = sem atividade há mais de ' + D.regras.parada_dias + ' dias. Como é calculado'),
    h('ul', null,
      h('li', null, 'Andamento: estimativa "~NN%" da tag do _INDEX (varredura mais recente) quando existe; "não iniciada" no _INDEX conta 0%; sem isso, critérios marcados ÷ total ',
        '(caixas "- [x]" nas seções cujo título começa por Critérios ou Fase; se a spec não tem essas seções, no arquivo todo). Spec no ar sem nenhuma caixa marcada fica sem medida.'),
      h('li', null, 'Última atividade: a mais recente entre a mudança da spec, o ADR ligado e a nota ligada. Não contam a edição mecânica em lote (a mesma linha em ',
        D.regras.linha_em_massa + ' ou mais specs no mesmo commit) nem a nota ou o ADR que cita ' + D.regras.ligacao_ampla + ' ou mais specs (auditoria, índice).'),
      h('li', null, 'Parada: só para rascunho, aprovada e em desenvolvimento. Estudo, guia e implementada não andam por natureza e aparecem em cinza.'))));
  const filt = h('div', {class:'filters'});
  filt.appendChild(searchEl('Buscar spec, tag ou status…', S.q, v => { S.q = v; drawSpecList(); }));
  const opts = [{v:'', l:'Todos os status'}].concat(GROUPS.map(g => ({v:g.k, l:g.l})), [{v:'parada', l:'Paradas há mais de 30 dias'}]);
  const sel = selectEl('Filtrar por status', opts, S.st, v => { S.st = v; if (v === 'arquivada') { S.arq = true; arqBox.checked = true; } drawSpecList(); });
  sel.id = 'spec-st';
  filt.appendChild(sel);
  const arqBox = h('input', {type:'checkbox', onchange: e => { S.arq = e.target.checked; drawSpecList(); }});
  filt.appendChild(h('label', {class:'chk'}, arqBox, 'Incluir arquivadas'));
  specCount = h('span', {class:'count', 'aria-live':'polite'});
  filt.appendChild(specCount);
  host.appendChild(filt);
  specListHost = h('div', {class:'card lst-wrap', style:'padding:var(--spacing-xs) var(--spacing-sm)'});
  host.appendChild(specListHost);
  drawSpecList();
}
function fillKpis(){
  const foco = kpiBox.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  const abertas = D.specs.filter(s => !s.arquivada);
  kpiBox.replaceChildren();
  for (const g of GROUPS){
    if (g.k === 'arquivada') continue;
    const c = abertas.filter(s => g.st.includes(s.status)).length;
    if (!c && (g.k === 'desconhecido')) continue;
    kpiBox.appendChild(kpiTile(g.k, g.l, c, g.st.map(k => swatch(k, 'sw'))));
  }
  const par = D.specs.filter(s => s.parada).length;
  kpiBox.appendChild(kpiTile('parada', 'Paradas há mais de ' + D.regras.parada_dias + ' dias', par, [warnIcon()]));
  if (foco){ const b = kpiBox.querySelector('[data-k="' + foco + '"]'); if (b) b.focus({preventScroll:true}); }
}
function kpiTile(k, label, val, marks){
  return h('button', {type:'button', class:'kpi', 'data-k':k, 'aria-pressed':String(S.st === k),
      onclick: () => { S.st = S.st === k ? '' : k; const sel = document.getElementById('spec-st'); if (sel) sel.value = S.st; drawSpecList(); }},
    h('span', {class:'lbl'}, marks, label),
    h('span', {class:'val'}, nfmt(val)));
}
function pctOf(s){ return s.andamento_pct == null ? -1 : s.andamento_pct; }
function drawSpecList(){
  kpiBox.querySelectorAll('.kpi').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === S.st)));
  const list = D.specs.filter(specPassa);
  specCount.textContent = nfmt(list.length) + (list.length === 1 ? ' spec' : ' specs');
  specListHost.replaceChildren();
  if (!list.length){ specListHost.appendChild(h('p', {class:'empty'}, 'Nenhuma spec com esses filtros.')); return; }
  const t = h('table', {class:'list'});
  const cols = ['Spec','Status','Andamento','Critérios','Criada em','Última atividade','Parada','Caixas no tempo'];
  const ccls = [null, 'c-st', null, 'num', 'c-opt', null, 'num', null];
  t.appendChild(h('thead', null, h('tr', null, cols.map((c, i) => h('th', {class: ccls[i], scope:'col'}, c)))));
  for (const g of GROUPS){
    const rows = list.filter(s => g.st.includes(s.status));
    if (!rows.length) continue;
    rows.sort((a, b) => pctOf(b) - pctOf(a) || fold(a.titulo).localeCompare(fold(b.titulo)));
    const tb = h('tbody');
    tb.appendChild(h('tr', {class:'grp'}, h('th', {colspan:'8', scope:'rowgroup'}, g.l, ' ', h('span', {class:'gc'}, '· ' + rows.length))));
    for (const s of rows) tb.appendChild(specRow(s));
    t.appendChild(tb);
  }
  specListHost.appendChild(t);
}
function specRow(s){
  const nm = h('td', {class:'main', 'data-label':'Spec'},
    h('button', {type:'button', class:'link', onclick: e => openSpec(s.slug, e.currentTarget)}, shortTitle(s.titulo)),
    h('div', {class:'slug'}, s.slug, ' ', obsLink(s.arquivo, s.slug)));
  if (s.status_divergente && s.index)
    nm.appendChild(h('div', {class:'note'}, 'No _INDEX: ', stm(s.index.status).l.toLowerCase(), ' (o arquivo diz ', stm(s.status).l.toLowerCase(), ')'));
  if (s.arquivada && s.arquivado_em) nm.appendChild(h('div', {class:'note'}, 'Arquivada em ' + br(s.arquivado_em)));
  const tr = h('tr', {class:'row'}, nm, h('td', {class:'c-st', 'data-label':'Status'}, badge(s.status)));
  tr.appendChild(h('td', {'data-label':'Andamento'}, meter(s)));
  const c = s.criterios;
  tr.appendChild(h('td', {class:'num', 'data-label':'Critérios'},
    h('span', {class:'cellv'}, c.total ? c.feitos + '/' + c.total : '—',
      c.total && c.base === 'arquivo' ? h('span', {class:'src'}, 'no arquivo') : null)));
  tr.appendChild(h('td', {class:'c-opt', 'data-label':'Criada em', title: 'Fonte: ' + (s.criada_fonte || '—') + (s.criada_aproximada ? ' (dia aproximado)' : '')},
    br(s.criada_em) + (s.criada_aproximada ? ' ≈' : '')));
  const fonte = s.ultima_atividade_fonte === 'spec' ? 'na spec' : s.ultima_atividade_fonte === 'nota' ? 'nota ligada' : (s.ultima_atividade_fonte || '');
  tr.appendChild(h('td', {'data-label':'Última atividade'}, h('span', {class:'cellv'}, br(s.ultima_atividade), fonte ? h('span', {class:'src'}, fonte) : null)));
  const dp = s.dias_parada;
  let pc;
  if (dp == null) pc = '—';
  else if (s.parada) pc = h('span', {class:'stale', title:'Sem atividade há ' + dp + ' dias (acima de ' + D.regras.parada_dias + ')'}, warnIcon(), dp + ' d');
  else pc = h('span', {class: s.conta_parada ? null : 'dim', title: s.conta_parada ? null : 'Estudo, guia, implementada e arquivada não contam como paradas'}, dp + ' d');
  tr.appendChild(h('td', {class:'num', 'data-label':'Parada'}, pc));
  tr.appendChild(h('td', {'data-label':'Caixas no tempo'}, sparkline(s)));
  return tr;
}
function meter(s){
  if (s.andamento_pct == null){
    return h('span', {class:'dim cellv'}, '—', h('span', {class:'src'}, s.arquivada ? 'arquivada' : (s.andamento_fonte || 'sem medida')));
  }
  const p = Math.max(0, Math.min(100, s.andamento_pct));
  const approx = s.andamento_fonte === '_INDEX';
  const src = s.andamento_fonte === '_INDEX' ? '_INDEX' : s.andamento_fonte === 'critérios' ? 'critérios' : '_INDEX: não iniciada';
  return h('div', null,
    h('div', {class:'meter', role:'img', 'aria-label': (approx ? 'cerca de ' : '') + p + '% (' + src + ')'},
      h('div', {class:'track'}, h('div', {class:'fill', style:'width:' + p + '%'})),
      h('span', {class:'pct'}, (approx ? '~' : '') + p + '%')),
    h('span', {class:'src'}, src));
}
let BURN_BASE = 'arquivo';  /* 'arquivo' = todas as caixas (fases/tarefas) · 'secoes' = só critérios de aceite/fases */
function critSeries(s, base){
  const b = (base || 'arquivo') === 'secoes';
  return s.historico.map(p => ({d:p.data, f: b ? p.crit_feitos : p.feitos, t: b ? p.crit_total : p.total}));
}
function sparkline(s){
  const pts = critSeries(s).filter(p => p.t > 0);
  if (!pts.length) return h('span', {class:'dim'}, '—');
  const W = 92, H = 24, pad = 3;
  const a = pd(s.criada_em && s.criada_em < pts[0].d ? s.criada_em : pts[0].d).getTime(), b = pd(HOJE).getTime();
  const X = d => pad + (b > a ? (pd(d).getTime() - a) / (b - a) : 1) * (W - 2*pad);
  const Y = v => H - pad - v * (H - 2*pad);
  let dstr = '';
  pts.forEach((p, i) => {
    const x = X(p.d), y = Y(p.f / p.t);
    if (i === 0) dstr += 'M' + x.toFixed(1) + ',' + y.toFixed(1);
    else dstr += 'H' + x.toFixed(1) + 'V' + y.toFixed(1);
  });
  const last = pts[pts.length - 1];
  dstr += 'H' + (W - pad);
  const first = pts[0];
  const svg = sv('svg', {width:W, height:H, class:'spark', role:'img',
    'aria-label': 'Caixas marcadas no arquivo: de ' + Math.round(100*first.f/first.t) + '% em ' + br(first.d) + ' a ' + Math.round(100*last.f/last.t) + '% hoje'});
  svg.appendChild(sv('line', {x1:pad, x2:W-pad, y1:H-pad+0.5, y2:H-pad+0.5, style:'stroke:var(--grid);stroke-width:1'}));
  svg.appendChild(sv('path', {d:dstr, style:'fill:none;stroke:var(--muted);stroke-width:1.5;stroke-linejoin:round;stroke-linecap:round'}));
  svg.appendChild(sv('circle', {cx:W-pad, cy:Y(last.f/last.t), r:3, style:'fill:var(--accent);stroke:var(--surface);stroke-width:1.5'}));
  const t = sv('title'); t.textContent = svg.getAttribute('aria-label'); svg.appendChild(t);
  return svg;
}

/* ── gaveta de detalhe da spec ── */
let drawerEls = null, drawerOpener = null, drawerSlug = null, drLiveEl = null;
function closeDrawer(silent){
  if (!drawerEls) return;
  hideTip();
  drawerEls.forEach(e => e.remove()); drawerEls = null; drawerSlug = null; drLiveEl = null;
  document.removeEventListener('keydown', drawerKey);
  document.documentElement.classList.remove('noscroll');
  if (!silent && drawerOpener){
    let o = drawerOpener;      // quem abriu foi redesenhado (legenda do universo): acha o equivalente pelo data-k
    if (!document.contains(o) && o.dataset && o.dataset.k) o = document.querySelector('[data-k="' + o.dataset.k + '"]');
    if (o && document.contains(o)) o.focus();
  }
}
/* Esc fecha; Tab e Shift+Tab ficam presos dentro da gaveta (aria-modal) */
function drawerKey(e){
  if (!drawerEls) return;
  if (e.key === 'Escape'){ closeDrawer(); return; }
  if (e.key !== 'Tab') return;
  const dr = drawerEls[1];
  const f = drFocusables(dr);
  if (!f.length){ e.preventDefault(); return; }
  const first = f[0], last = f[f.length - 1], cur = document.activeElement;
  if (e.shiftKey && (cur === first || !dr.contains(cur))){ e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && (cur === last || !dr.contains(cur))){ e.preventDefault(); first.focus(); }
}
function drFocusables(dr){
  return [...dr.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter(x => !x.disabled && x.getClientRects().length);
}
/* identidade do elemento focado na gaveta, para devolver o foco a ELE depois de um redesenho */
function drFocusKey(){
  if (!drawerEls || !drawerEls[1].contains(document.activeElement)) return null;
  const el = document.activeElement, f = drFocusables(drawerEls[1]);
  return {i: f.indexOf(el), t: (el.textContent || '').trim(), href: el.getAttribute('href')};
}
function drFocusRestore(dr, k, fallback){
  const f = drFocusables(dr), txt = x => (x.textContent || '').trim();
  let el = k.href ? f.find(x => x.getAttribute('href') === k.href) : null;
  if (!el && k.i >= 0 && f[k.i] && txt(f[k.i]) === k.t) el = f[k.i];
  if (!el && k.t) el = f.find(x => txt(x) === k.t);
  (el || fallback).focus({preventScroll:true});
}
/* keep = {scroll, focus}: redesenho por dados novos (modo ao vivo) — mantém a rolagem e o foco no MESMO
   elemento (link de ADR, botão "Só critérios…"), e não rouba o foco se ele estava fora da gaveta */
function openSpec(slug, opener, keep){
  closeDrawer(!!keep);
  const s = SPEC.get(slug); if (!s) return;
  drawerOpener = opener || null; drawerSlug = slug;
  const scrim = h('div', {class:'scrim', onclick: closeDrawer});
  const dr = h('aside', {class:'drawer', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'dr-title'});
  const closeBtn = h('button', {type:'button', class:'btn close', onclick: closeDrawer}, ico('x'), 'Fechar');
  /* o cabeçalho da página fica sob o scrim e atrás da gaveta: o indicador ao vivo vai junto no topo dela */
  drLiveEl = LIVE ? h('span', {class:'live', 'aria-live':'off'}) : null;
  dr.appendChild(h('div', {class:'drhead'}, drLiveEl, closeBtn));
  dr.appendChild(h('h2', {id:'dr-title'}, shortTitle(s.titulo)));
  dr.appendChild(h('div', {class:'slug'}, s.arquivo));
  const gid = specGid(s.slug);
  const acts = h('div', {class:'acts'}, obsLink(s.arquivo, 'a spec', true),
    G && G.byId.has(gid) ? h('button', {type:'button', class:'btn', onclick: () => { closeDrawer(true); show('grafo'); gSelect(gid, {center:true}); }}, 'Ver no grafo') : null);
  if (acts.childNodes.length) dr.appendChild(acts);
  if (s.renomeada_de && s.renomeada_de.length)
    dr.appendChild(h('div', {class:'slug'}, 'Renomeada — antes: ' + s.renomeada_de.join(', ') + ' (histórico e ligações somados)'));
  // arquivada: a linha "Status" do corpo é a de antes do arquivamento — rotular para não parecer o status atual
  dr.appendChild(h('div', {class:'stline'}, badge(s.status),
    s.status_texto ? h('span', {class:'stx'}, s.arquivada ? 'Status no corpo, antes do arquivamento: ' : null, cleanMd(s.status_texto)) : null));
  if (s.index) dr.appendChild(h('div', {class:'tagline'}, h('b', null, 'Tag no _INDEX: '), '[' + s.index.tag + ']'));
  const c = s.criterios, cb = s.checkboxes;
  const fonteSt = s.status_fonte === 'frontmatter' ? 'frontmatter' : s.status_fonte === 'corpo' ? 'linha "Status" do corpo' : s.status_fonte === '_INDEX' ? 'tag do _INDEX' : '—';
  const facts = [
    ['Andamento', s.andamento_pct == null ? '—' : ((s.andamento_fonte === '_INDEX' ? '~' : '') + s.andamento_pct + '% · ' + s.andamento_fonte)],
    ['Critérios', c.total ? c.feitos + ' de ' + c.total + (c.base === 'secoes' ? ' (seções de critérios/fases)' : ' (arquivo todo)') : '—'],
    ['Caixas no arquivo', cb.total ? cb.feitos + ' de ' + cb.total : 'nenhuma'],
    ['Status declarado em', fonteSt + (s.status_bruto ? ' · "' + cleanMd(s.status_bruto) + '"' : '')],
    ['Criada em', br(s.criada_em) + (s.criada_aproximada ? ' (aprox.)' : '') + ' · ' + (s.criada_fonte || '—')],
    ['Última mudança da spec', br(s.ultima_mudanca)],
    ['Última atividade', br(s.ultima_atividade) + (s.ultima_atividade_fonte ? ' · ' + (s.ultima_atividade_fonte === 'spec' ? 'na spec' : s.ultima_atividade_fonte) : '')],
    ['Dias parada', s.dias_parada == null ? '—' : s.dias_parada + (s.parada ? ' — acima de ' + D.regras.parada_dias :
      (!s.conta_parada && !s.arquivada ? ' (' + stm(s.status).l.toLowerCase() + ': não conta como parada)' : ''))]
  ];
  dr.appendChild(h('div', {class:'facts'}, facts.map(f => h('div', null, h('span', null, f[0]), f[1]))));
  if (c.base === 'secoes' && c.secoes && c.secoes.length)
    dr.appendChild(h('div', {class:'seq'}, 'Seções contadas como critérios: ' +
      c.secoes.map(x => '"' + cleanMd(x.titulo) + '" (' + x.feitos + '/' + x.total + ')').join(' · ')));
  if (s.arquivada){
    dr.appendChild(h('div', {class:'arch'},
      h('div', null, h('b', null, 'Arquivada em: '), br(s.arquivado_em)),
      s.motivo ? h('div', null, h('b', null, 'Motivo: '), cleanMd(s.motivo)) : h('div', {class:'dim'}, 'Sem motivo registrado no frontmatter.'),
      s.substituido_por ? h('div', null, h('b', null, 'Substituída por: '), cleanMd(s.substituido_por)) : null));
  }
  dr.appendChild(h('h3', null, 'Linha do tempo de status'));
  const laneHost = h('div', {class:'chart', id:'dr-lane'});
  dr.appendChild(laneHost);
  const seqTxt = laneSegs(s).segs.map(g => brc(g.a) + ' ' + stm(g.st).l.toLowerCase()).join(' → ');
  dr.appendChild(h('div', {class:'seq'}, seqTxt + (s.arquivada ? ' · arquivada em ' + br(s.arquivado_em) : ' · hoje')));
  dr.appendChild(h('h3', null, 'Andamento no tempo: caixas marcadas × total'));
  if (s.criterios.base === 'secoes'){
    dr.appendChild(seg('Contar', [{v:'arquivo', l:'Todas as caixas'}, {v:'secoes', l:'Só critérios de aceite/fases'}], BURN_BASE, v => {
      BURN_BASE = v; const bh = document.getElementById('dr-burn'); if (bh) burnup(bh, s);
    }));
  }
  const buHost = h('div', {class:'chart', id:'dr-burn'});
  dr.appendChild(buHost);
  dr.appendChild(h('h3', null, 'ADRs ligados (' + s.adrs.length + ')'));
  if (!s.adrs.length) dr.appendChild(h('p', {class:'empty'}, 'Nenhum ADR cita esta spec, e ela não cita ADRs.'));
  else {
    const ul = h('ul', {class:'mini'});
    for (const l of s.adrs){
      const a = ADR.get(l.id); if (!a) continue;
      const via = l.via === 'spec' ? 'citado pela spec' : l.via === 'adr' ? 'cita a spec' : 'cita a spec e é citado por ela';
      const amplo = l.via === 'adr' && a.ampla ? ' · cita ' + a.specs.length + ' specs: não conta como atividade' : '';
      ul.appendChild(h('li', null, h('span', {class:'d'}, br(a.data) + (a.data_aproximada ? ' ≈' : '')),
        h('span', null, a.titulo, ' ', obsLink('02_Memory/' + a.arquivo, a.id), h('span', {class:'via'}, via + ' · ' + a.status + (a.arquivado && a.status !== 'arquivado' ? ' (arquivado)' : '') + (a.modulo ? ' · ' + a.modulo : '') + amplo))));
    }
    dr.appendChild(ul);
  }
  dr.appendChild(h('h3', null, 'Notas ligadas (' + s.notas.length + ')'));
  if (!s.notas.length) dr.appendChild(h('p', {class:'empty'}, 'Nenhuma nota de sessão ou anotação cita esta spec.'));
  else {
    const ul = h('ul', {class:'mini'});
    for (const id of s.notas){
      const n = NOTA.get(id); if (!n) continue;
      ul.appendChild(h('li', null, h('span', {class:'d'}, br(n.data)),
        h('span', null, n.titulo, ' ', obsLink(notaRel(n), n.titulo), h('span', {class:'via'}, (n.tipo === 'sessao' ? 'nota de sessão' : 'anotação') + (n.consolidada ? ' · consolidada' : n.tipo === 'sessao' ? ' · no inbox' : '') +
          (n.pendencias ? ' · marcador de pendências, não conta como atividade' : '') +
          (n.ampla ? ' · cita ' + n.specs.length + ' specs: referência ampla, não conta como atividade' : '')))));
    }
    dr.appendChild(ul);
  }
  document.body.appendChild(scrim); document.body.appendChild(dr);
  drawerEls = [scrim, dr];
  document.documentElement.classList.add('noscroll');
  document.addEventListener('keydown', drawerKey);
  drawDrawerCharts();
  if (drLiveEl) liveRender();
  if (keep){ dr.scrollTop = keep.scroll || 0; if (keep.focus) drFocusRestore(dr, keep.focus, closeBtn); }
  else closeBtn.focus();
}
/* ── gaveta "Método": como as leituras do grafo são calculadas (mesma gaveta das specs: Esc, foco preso) ── */
function metodoConteudo(){
  const M = (GR && GR.metricas) || {}, C = M.comunidades || [], PT = M.pontes || [];
  const nome = id => { const n = G && G.byId.get(id); return n ? n.lab : id; };
  const li = (...x) => h('li', null, ...x), ul = (...x) => h('ul', null, ...x), p = (...x) => h('p', null, ...x);
  const maiores = C.slice(0, 5).map(c => comNome(c.id) + ' (' + nfmt(c.n) + ')').join(', ');
  const p0 = PT[0];
  return [
    p('Estas leituras saem só da estrutura de ligações do vault. Os números em destaque são deste vault, no grafo de ' + hhmm(GR && GR.gerado_em) + '.'),
    h('h3', {id:'m-comunidades'}, 'Comunidade'),
    p('Comunidade é um grupo de docs que se ligam muito entre si e pouco com o resto do vault. Ninguém define os grupos: o algoritmo descobre olhando só as ligações.'),
    C.length ? h('p', {class:'dado'}, 'Neste vault: ' + plural(C.length, 'comunidade', 'comunidades') + ' com 2 ou mais docs. As maiores: ' + maiores + '.') : null,
    h('h4', null, 'Como é calculada'),
    ul(li('O grafo considera todas as ligações entre docs, sem direção: wikilinks, links markdown e também as citações (ADR-NNN no texto, caminhos entre crases), mesmo com o interruptor Citações desligado no mapa.'),
       li('O algoritmo de Louvain testa divisões do vault em grupos e fica com a que concentra mais ligações dentro dos grupos do que se esperaria por acaso (a modularidade).'),
       li('Pasta, projeto, tipo de doc e texto não entram. Dois docs caem juntos porque citam e são citados pelos mesmos vizinhos.'),
       li('A divisão é reprodutível: semente fixa e grafo em ordem canônica. O mesmo vault dá sempre as mesmas comunidades, com a mesma numeração.')),
    h('h4', null, 'Como ler no painel'),
    ul(li('Nome: cada comunidade leva o nome do seu doc mais central (maior PageRank).'),
       li('Cor: em "Cor por: Comunidade", as 8 maiores ganham as cores da paleta e as demais ficam em cinza neutro, porque não há uma 9ª cor que se distinga bem.'),
       li('Clique numa comunidade da lista para ver só ela no mapa; "Mapa inteiro" volta.'),
       li('No painel do doc, o selo "comunidade" diz em qual ela caiu; clicar nele mostra só a comunidade.')),
    h('h4', null, 'Para que serve'),
    ul(li('Ver os assuntos reais do vault, que podem não coincidir com as pastas.'),
       li('Achar doc fora do lugar: um ADR de um assunto que caiu na comunidade de outro trata dos dois, ou foi linkado de um jeito estranho.')),
    h('h4', null, 'Limites'),
    ul(li('Só vê ligações, não significado: docs do mesmo tema que não se linkam podem ficar em comunidades diferentes.'),
       li('Docs genéricos que ligam tudo (_INDEX, CLAUDE.md) atraem vizinhos de assuntos variados.'),
       li('Muda com o vault: links novos podem mover docs de grupo, e a cor das 8 maiores muda se a ordem de tamanho mudar.'),
       li('Doc sem ligação não forma comunidade: fica no anel dos órfãos.')),
    h('h3', {id:'m-pontes'}, 'Ponte'),
    p('Ponte é o doc cujas ligações se espalham por várias comunidades: ele costura assuntos.'),
    p0 ? h('p', {class:'dado'}, 'Neste vault, a ponte mais forte: ' + nome(p0.id) + ' (coeficiente ' + String(p0.pc).replace('.', ',') +
      ', vizinhos em ' + plural(p0.comunidades, 'comunidade', 'comunidades') + ').') : null,
    h('h4', null, 'Como é calculada'),
    ul(li('Coeficiente de participação de cada doc: 1 − Σ (ligações do doc com a comunidade c ÷ total de ligações do doc)². Vai de 0 (todas as ligações dentro da própria comunidade) a perto de 1 (espalhadas por muitas).'),
       li('A lista Pontes traz os docs com 8 ou mais ligações e maior coeficiente. O número ao lado de cada um é quantas comunidades diferentes os vizinhos têm.'),
       li('O selo "ponte" no painel do doc aparece com coeficiente de 0,6 ou mais e 8 ou mais ligações.')),
    h('h4', null, 'Para que serve'),
    ul(li('São bons candidatos a índice ou hub. Se um deles some ou fica desatualizado, os assuntos perdem a conexão entre si.')),
    h('h3', {id:'m-centralidade'}, 'Centralidade (PageRank)'),
    ul(li('Mede o quanto um doc é apontado por docs que também são apontados. Dá o nome de cada comunidade, a ordem da busca e os rótulos "Principais".'),
       li('Calculado pelo networkx (fator de amortecimento 0,85) sobre as ligações com direção.'))];
}
function abrirMetodo(secao, opener){
  closeDrawer(true);
  drawerOpener = opener || null;
  const scrim = h('div', {class:'scrim', onclick: closeDrawer});
  const dr = h('aside', {class:'drawer metodo', role:'dialog', 'aria-modal':'true', 'aria-labelledby':'mt-title'});
  const closeBtn = h('button', {type:'button', class:'btn close', onclick: closeDrawer}, ico('x'), 'Fechar');
  dr.append(h('div', {class:'drhead'}, closeBtn), h('h2', {id:'mt-title'}, 'Método: comunidades, pontes e centralidade'), ...metodoConteudo().filter(Boolean));
  document.body.appendChild(scrim); document.body.appendChild(dr);
  drawerEls = [scrim, dr];
  document.documentElement.classList.add('noscroll');
  document.addEventListener('keydown', drawerKey);
  closeBtn.focus();
  const alvo = secao && dr.querySelector('#m-' + secao);
  if (alvo) alvo.scrollIntoView({block:'start'});
}
function metodoLink(secao){
  return h('button', {type:'button', class:'link', 'data-k':'metodo-' + secao, onclick: e => abrirMetodo(secao, e.currentTarget)}, 'Como é calculado');
}
function drawDrawerCharts(){
  if (!drawerSlug) return;
  const s = SPEC.get(drawerSlug);
  const lane = document.getElementById('dr-lane'), bu = document.getElementById('dr-burn');
  if (lane) laneChart(lane, s);
  if (bu) burnup(bu, s);
}

/* ── segmentos de status de uma spec (criação → hoje ou arquivamento) ── */
function laneSegs(s){
  const fim = s.arquivada && s.arquivado_em ? s.arquivado_em : HOJE;
  const pts = s.historico.filter(p => p.data <= fim);
  let ini = s.criada_em || (pts[0] ? pts[0].data : HOJE);
  if (pts.length && pts[0].data < ini) ini = pts[0].data;
  const endX = ds(addD(pd(fim), 1));
  const segs = [];
  if (!pts.length){ segs.push({a:ini, b:endX, st:s.status}); return {ini, fim, endX, segs}; }
  if (pts[0].data > ini) segs.push({a:ini, b:pts[0].data, st:'sem-historico'});
  for (let i = 0; i < pts.length; i++){
    const a = pts[i].data, b = i + 1 < pts.length ? pts[i+1].data : endX, st = pts[i].status;
    const last = segs[segs.length - 1];
    if (last && last.st === st){ last.b = b; continue; }
    if (b > a) segs.push({a, b, st});
  }
  return {ini, fim, endX, segs};
}
function segTip(ev, s, g){
  const n = dias(g.a, g.b);
  showTip(ev, shortTitle(s.titulo), [
    {c: g.st === 'sem-historico' ? 'var(--axis)' : stm(g.st).c, v: stm(g.st).l, l: ''},
    {l: 'de ' + br(g.a) + ' a ' + br(ds(addD(pd(g.b), -1))) + ' · ' + n + (n === 1 ? ' dia' : ' dias')}
  ]);
}
function drawLaneSegs(svg, s, x, y, hgt, segs){
  segs.forEach((g, i) => {
    const x0 = x(pd(g.a)), x1 = x(pd(g.b));
    const w = Math.max(1.5, x1 - x0 - (i < segs.length - 1 ? 2 : 0));
    // "Sem status" = contorno tracejado: um cinza chapado some no fundo e se confunde com "Arquivada"
    const r = g.st === 'desconhecido'
      ? sv('rect', {x:x0 + 0.75, y:y + 0.75, width:Math.max(0.5, w - 1.5), height:hgt - 1.5, rx:2,
          style:'fill:var(--surface);stroke:var(--st-desconhecido);stroke-width:1.5;stroke-dasharray:3 2'})
      : sv('rect', {x:x0, y:y, width:w, height:hgt, rx:2, style:'fill:' + stm(g.st).c});
    r.addEventListener('pointerenter', ev => segTip(ev, s, g));
    r.addEventListener('pointerdown', ev => segTip(ev, s, g));
    r.addEventListener('pointermove', moveTip);
    r.addEventListener('pointerleave', leaveTip);
    svg.appendChild(r);
  });
}
function laneChart(host, s){
  hideTip();
  host.replaceChildren();
  if (!HAS_D3){ host.appendChild(noD3('A sequência de status logo abaixo continua válida.')); return; }
  const L = laneSegs(s);
  const W = Math.max(260, host.clientWidth), H = 50;
  const x = d3.scaleUtc().domain([pd(L.ini), pd(L.endX)]).range([1, W - 1]);
  const svg = sv('svg', {width:W, height:H, role:'img', 'aria-label':'Linha do tempo de status da spec'});
  drawLaneSegs(svg, s, x, 4, 22, L.segs);
  const nT = Math.max(2, Math.min(6, Math.floor(W / 90)));
  x.ticks(nT).forEach(t => {
    const xx = x(t);
    svg.appendChild(sv('line', {x1:xx, x2:xx, y1:28, y2:32, style:'stroke:var(--axis);stroke-width:1'}));
    const anchor = xx < 18 ? 'start' : xx > W - 18 ? 'end' : 'middle';
    const tx = sv('text', {x:xx, y:45, 'text-anchor':anchor, class:'tick'}); tx.textContent = brc(ds(t)); svg.appendChild(tx);
  });
  host.appendChild(svg);
  const lg = h('div', {class:'legend'});
  const seen = [...new Set(L.segs.map(g => g.st))];
  ST_LEGEND.filter(k => seen.includes(k)).forEach(k => lg.appendChild(h('span', null, swatch(k, 'sw'), stm(k).l)));
  host.appendChild(lg);
}

/* ── burn-up: critérios feitos × total ── */
function burnup(host, s){
  hideTip();
  host.replaceChildren();
  const base = s.criterios.base === 'secoes' ? BURN_BASE : 'arquivo';
  const pts = critSeries(s, base);
  if (!pts.some(p => p.t > 0)){ host.appendChild(h('p', {class:'empty'}, 'Esta spec não tem caixas de critério ("- [ ]" / "- [x]") em nenhuma versão do histórico.')); return; }
  if (!HAS_D3){ host.appendChild(noD3('Os números de critérios acima continuam válidos.')); return; }
  host.appendChild(h('div', {class:'legend'},
    h('span', null, h('span', {class:'lkey', style:'background:var(--accent)'}), 'Feitos'),
    h('span', null, h('span', {class:'lkey', style:'background:var(--muted)'}), 'Total'),
    h('span', {class:'dim'}, base === 'secoes' ? '(só as seções de critérios de aceite/fases)' : '(todas as caixas do arquivo: fases, tarefas e critérios)')));
  const W = Math.max(260, host.clientWidth), H = 200, m = {t:12, r:96, b:26, l:34};
  let ini = s.criada_em && s.criada_em < pts[0].d ? s.criada_em : pts[0].d;
  if (ini >= HOJE) ini = ds(addD(pd(HOJE), -1));
  const x = d3.scaleUtc().domain([pd(ini), pd(HOJE)]).range([m.l, W - m.r]);
  const maxT = d3.max(pts, p => p.t) || 1;
  const y = d3.scaleLinear().domain([0, maxT]).nice().range([H - m.b, m.t]);
  const svg = d3.select(host).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'Critérios feitos e total ao longo do tempo');
  const yt = y.ticks(Math.min(5, y.domain()[1])).filter(Number.isInteger);
  svg.append('g').selectAll('line').data(yt).join('line').attr('x1', m.l).attr('x2', W - m.r)
    .attr('y1', t => Math.round(y(t)) + .5).attr('y2', t => Math.round(y(t)) + .5)
    .style('stroke', t => t === 0 ? 'var(--axis)' : 'var(--grid)').style('stroke-width', 1);
  svg.append('g').selectAll('text').data(yt).join('text').attr('class', 'tick').attr('x', m.l - 7).attr('y', t => y(t))
    .attr('dy', '0.32em').attr('text-anchor', 'end').text(t => nfmt(t));
  const xt = x.ticks(Math.max(2, Math.min(6, Math.floor((W - m.l - m.r) / 80))));
  svg.append('g').selectAll('text').data(xt).join('text').attr('class', 'tick').attr('x', t => x(t)).attr('y', H - m.b + 17)
    .attr('text-anchor', 'middle').text(t => brc(ds(t)));
  const P = pts.map(p => ({d:p.d, x:x(pd(p.d)), f:p.f, t:p.t}));
  const lastP = P[P.length - 1];
  const ext = P.concat([{d:HOJE, x:x(pd(HOJE)), f:lastP.f, t:lastP.t}]);
  const area = d3.area().x(p => p.x).y0(y(0)).y1(p => y(p.f)).curve(d3.curveStepAfter);
  const line = k => d3.line().x(p => p.x).y(p => y(p[k])).curve(d3.curveStepAfter);
  svg.append('path').attr('d', area(ext)).style('fill', 'var(--accent)').style('opacity', 0.10);
  svg.append('path').attr('d', line('t')(ext)).style('fill', 'none').style('stroke', 'var(--muted)').style('stroke-width', 2).style('stroke-linejoin', 'round');
  svg.append('path').attr('d', line('f')(ext)).style('fill', 'none').style('stroke', 'var(--accent)').style('stroke-width', 2).style('stroke-linejoin', 'round');
  const xe = x(pd(HOJE));
  [['t', 'var(--muted)'], ['f', 'var(--accent)']].forEach(([k, c]) => svg.append('circle').attr('cx', xe).attr('cy', y(lastP[k])).attr('r', 4)
    .style('fill', c).style('stroke', 'var(--surface)').style('stroke-width', 2));
  let yT = y(lastP.t), yF = y(lastP.f);
  const lbl = (yy, name, v) => { const t = svg.append('text').attr('class', 'endlabel').attr('x', xe + 9).attr('y', yy).attr('dy', '0.32em');
    t.append('tspan').attr('class', 'v').text(nfmt(v)); t.append('tspan').text(' ' + name); };
  if (lastP.f === lastP.t) lbl(yT, 'de ' + nfmt(lastP.t), lastP.f);
  else {
    if (yF - yT < 14){ const mid = (yF + yT) / 2; yT = mid - 7; yF = mid + 7; }
    lbl(yT, 'total', lastP.t); lbl(yF, 'feitos', lastP.f);
  }
  const cross = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--axis)').style('stroke-width', 1).style('opacity', 0);
  const crossOff = () => cross.style('opacity', 0);
  svg.append('rect').attr('x', m.l).attr('y', m.t).attr('width', W - m.l - m.r).attr('height', H - m.t - m.b).style('fill', 'transparent')
    .on('pointerdown pointermove', ev => {
      const [px] = d3.pointer(ev);
      let best = P[0]; for (const p of P) if (Math.abs(p.x - px) < Math.abs(best.x - px)) best = p;
      cross.attr('x1', best.x).attr('x2', best.x).style('opacity', 1);
      showTip(ev, br(best.d) + (best.d === HOJE ? ' (hoje)' : ''), [
        {c:'var(--accent)', v:best.f, l:'feitos'}, {c:'var(--muted)', v:best.t, l:'total'},
        {l: best.t ? Math.round(100 * best.f / best.t) + '% concluído' : ''}], null, crossOff);
    })
    .on('pointerleave', leaveTip);
}

/* ════════════════ aba 2 — linha do tempo ════════════════ */
const L = {q:'', st:'', arq:false};
let tlHost, tlCount, tlTable;
/* cores dos status das specs: editáveis na legenda da linha do tempo (bolinha = seletor), salvas neste navegador; valem no
   painel inteiro (todas as telas pintam por var(--st-*)) */
const STC_KEY = 'vault-panel:cores-status';
const ST_EDIT = ['rascunho', 'aprovada', 'em-desenvolvimento', 'implementada', 'estudo', 'guia', 'arquivada'];
const ST_VAR = k => (/var\((--[\w-]+)\)/.exec(stm(k).c) || [])[1];
const ST_PADRAO = {};
let STC = (() => { try { const o = JSON.parse(localStorage.getItem(STC_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } })();
(function stcInit(){
  const cs = getComputedStyle(document.documentElement);
  ST_EDIT.forEach(k => { ST_PADRAO[k] = cs.getPropertyValue(ST_VAR(k)).trim().toLowerCase(); });
  ST_EDIT.forEach(k => {
    if (/^#[0-9a-f]{6}$/i.test(STC[k] || '')) document.documentElement.style.setProperty(ST_VAR(k), STC[k]);
    else delete STC[k];
  });
})();
function stcSave(){ try { localStorage.setItem(STC_KEY, JSON.stringify(STC)); } catch (e) {} }
function stcSet(k, c){
  if (c.toLowerCase() === ST_PADRAO[k]){ delete STC[k]; document.documentElement.style.removeProperty(ST_VAR(k)); }
  else { STC[k] = c; document.documentElement.style.setProperty(ST_VAR(k), c); }
  stcSave();
}
function stLegend(lg){
  lg.replaceChildren();
  ST_LEGEND.forEach(k => {
    if (ST_EDIT.indexOf(k) < 0){ lg.appendChild(h('span', null, swatch(k, 'sw'), stm(k).l)); return; }
    lg.appendChild(h('label', {class:'lgst', title:'Trocar a cor de ' + stm(k).l},
      h('input', {type:'color', class:'lgcor', value: STC[k] || ST_PADRAO[k] || '#888888', 'aria-label':'Cor de ' + stm(k).l,
        oninput: e => stcSet(k, e.target.value), onchange: () => stLegend(lg)}), stm(k).l));
  });
  if (Object.keys(STC).length) lg.appendChild(h('button', {type:'button', class:'btn', title:'Volta as cores de fábrica dos status',
    onclick: () => { ST_EDIT.forEach(k => { delete STC[k]; document.documentElement.style.removeProperty(ST_VAR(k)); }); stcSave(); stLegend(lg); }},
    ico('rotate-ccw'), 'Cores padrão'));
}
function renderLinha(){
  const host = document.getElementById('p-linha');
  if (!host.dataset.ok){
    host.dataset.ok = '1';
    const filt = h('div', {class:'filters'});
    filt.appendChild(searchEl('Buscar spec…', L.q, v => { L.q = v; drawTimeline(); }));
    const opts = [{v:'', l:'Todos os status atuais'}].concat(GROUPS.map(g => ({v:g.k, l:g.l})));
    filt.appendChild(selectEl('Filtrar por status atual', opts, L.st, v => { L.st = v; if (v === 'arquivada'){ L.arq = true; arq.checked = true; } drawTimeline(); }));
    const arq = h('input', {type:'checkbox', onchange: e => { L.arq = e.target.checked; drawTimeline(); }});
    filt.appendChild(h('label', {class:'chk'}, arq, 'Incluir arquivadas'));
    tlCount = h('span', {class:'count', 'aria-live':'polite'});
    filt.appendChild(tlCount);
    host.appendChild(filt);
    const card = h('div', {class:'card'});
    const tbtn = h('button', {type:'button', class:'btn', 'aria-expanded':'false'}, 'Ver como tabela');
    tlTable = h('div', {hidden:true});
    tbtn.addEventListener('click', () => { const open = tlTable.hidden; tlTable.hidden = !open; tbtn.setAttribute('aria-expanded', String(open)); tbtn.textContent = open ? 'Ocultar tabela' : 'Ver como tabela'; });
    card.appendChild(h('div', {class:'chart-head'}, h('div', null, h('h2', null, 'Status de cada spec ao longo do tempo'),
      h('div', {class:'sub'}, 'Uma raia por spec, da criação até hoje (ou até o arquivamento). Cada trecho tem a cor do status vigente. Ordem: data de criação.')), tbtn));
    const lg = h('div', {class:'legend'});
    stLegend(lg);
    card.appendChild(lg);
    tlHost = h('div', {class:'tl'});
    card.appendChild(tlHost);
    const hi = D.resumo.historico_inicio;
    card.appendChild(h('p', {class:'caption'}, 'O histórico vem dos commits da cópia do vault no repositório' + (hi ? ' (desde ' + br(hi) + ')' : '') +
      '; trecho hachurado = a spec já existia, mas antes da 1ª versão no histórico. Criação de quem já existia no início do histórico: a linha "Data:" da própria spec; sem ela, o dia 01 do mês no nome ("≈").'));
    card.appendChild(tlTable);
    host.appendChild(card);
  }
  drawTimeline();
}
function segSeq(L, s){
  return L.segs.map(g => brc(g.a) + ' ' + stm(g.st).l.toLowerCase()).join(' → ') + (s.arquivada ? ' · arquivada em ' + br(s.arquivado_em) : ' · hoje');
}
function drawTimeline(){
  if (!tlHost) return;
  hideTip();
  tlHost.replaceChildren();
  const list = D.specs.filter(s => {
    if (!L.arq && s.arquivada) return false;
    if (L.st){ const g = GROUPS.find(g => g.k === L.st); if (g && !g.st.includes(s.status)) return false; }
    if (L.q && !fold(s.slug + ' ' + s.titulo).includes(fold(L.q))) return false;
    return true;
  }).map(s => ({s, L: laneSegs(s)}))
    .sort((a, b) => a.L.ini.localeCompare(b.L.ini) || a.s.slug.localeCompare(b.s.slug));
  tlCount.textContent = plural(list.length, 'spec', 'specs');
  // tabela (mesmo recorte): sequência de status por spec
  const tt = h('table', {class:'rows'});
  tt.appendChild(h('thead', null, h('tr', null, ['Spec', 'Criada em', 'Status ao longo do tempo'].map(c => h('th', {scope:'col'}, c)))));
  const ttb = h('tbody');
  list.forEach(r => ttb.appendChild(h('tr', null, h('td', {class:'t'}, shortTitle(r.s.titulo)),
    h('td', {class:'num', style:'text-align:left'}, br(r.s.criada_em) + (r.s.criada_aproximada ? ' ≈' : '')), h('td', {class:'t'}, segSeq(r.L, r.s)))));
  tt.appendChild(ttb);
  tlTable.replaceChildren(h('div', {class:'scroll-x'}, tt));
  if (!list.length){ tlHost.appendChild(h('p', {class:'empty'}, 'Nenhuma spec com esses filtros.')); return; }
  if (!HAS_D3){ tlHost.appendChild(noD3('A tabela ("Ver como tabela") continua válida.')); return; }
  // no celular o título vai acima da raia (raia com a largura toda) em vez de uma coluna estreita
  const W = tlHost.clientWidth, narrow = W < 640;
  const lblW = narrow ? 0 : 260, laneW = narrow ? Math.max(120, W) : Math.max(120, W - lblW - 6);
  const minIni = list.reduce((m, r) => r.L.ini < m ? r.L.ini : m, HOJE);
  const x = d3.scaleUtc().domain([pd(minIni), addD(pd(HOJE), 1)]).range([1, laneW - 1]);
  const grid = narrow ? laneW + 'px' : lblW + 'px ' + laneW + 'px';
  const span = dias(minIni, HOJE);
  const ticks = span > 75 ? x.ticks(d3.utcMonth.every(1)) : x.ticks(d3.utcMonday.every(span > 30 ? 2 : 1));
  const tfmt = (t, i) => span > 75 ? MESES[t.getUTCMonth()] + ((t.getUTCMonth() === 0 || i === 0) && laneW > 420 ? ' ' + t.getUTCFullYear() : '') : brc(ds(t));
  const hdr = document.querySelector('header.top');
  const stickyTop = hdr && getComputedStyle(hdr).position === 'sticky' ? hdr.offsetHeight : 0;
  const ax = h('div', {class:'tl-axis', style:'grid-template-columns:' + grid + ';top:' + stickyTop + 'px'});
  if (!narrow) ax.appendChild(h('div', {class:'flabel', style:'padding:0 0 var(--spacing-xs)'}, 'Spec'));
  const asvg = sv('svg', {width:laneW, height:26, 'aria-hidden':'true'});
  const xHoje = x(pd(HOJE));
  let lastX = -1e9;
  ticks.forEach((t, i) => {
    const xx = x(t), lbl = tfmt(t, i), wlab = lbl.length * 6.2;
    const left = xx < wlab / 2 ? xx : xx - wlab / 2;
    if (left < lastX + 8 || xx + wlab / 2 > xHoje - 30) return;
    const tx = sv('text', {x:xx, y:16, 'text-anchor': xx < wlab / 2 ? 'start' : 'middle', class:'tick'}); tx.textContent = lbl; asvg.appendChild(tx);
    lastX = left + wlab;
  });
  const th = sv('text', {x:xHoje, y:16, 'text-anchor':'end', class:'tick'}); th.textContent = 'hoje'; asvg.appendChild(th);
  ax.appendChild(asvg);
  tlHost.appendChild(ax);
  const rows = h('div', {class:'tl-rows'});
  if (!narrow){
    ticks.forEach(t => rows.appendChild(h('div', {class:'tl-over grid', style:'left:' + (lblW + x(t)) + 'px'})));
    rows.appendChild(h('div', {class:'tl-over today', style:'left:' + (lblW + x(pd(HOJE))) + 'px'}));
  }
  const rh = narrow ? 18 : 24, ry = narrow ? 3 : 6;
  for (const r of list){
    const s = r.s;
    const row = h('div', {class:'tl-row' + (narrow ? ' narrow' : ''), style: narrow ? null : 'grid-template-columns:' + grid});
    row.appendChild(h('div', {class:'lbl'}, h('button', {type:'button', class:'link', title: shortTitle(s.titulo) + ' · ' + s.slug,
      onclick: e => openSpec(s.slug, e.currentTarget)}, shortTitle(s.titulo))));
    const svg = sv('svg', {width:laneW, height:rh, role:'img', 'aria-label': shortTitle(s.titulo) + ': ' + r.L.segs.map(g => stm(g.st).l + ' desde ' + br(g.a)).join(', ')});
    if (narrow){  // grade e "hoje" dentro de cada raia (sem sobrepor o título)
      ticks.forEach(t => svg.appendChild(sv('line', {x1:x(t), x2:x(t), y1:0, y2:rh, style:'stroke:var(--grid);stroke-width:1'})));
      svg.appendChild(sv('line', {x1:xHoje, x2:xHoje, y1:0, y2:rh, style:'stroke:var(--ink-2);stroke-width:1'}));
    }
    drawLaneSegs(svg, s, x, ry, 12, r.L.segs);
    if (s.arquivada){
      const xe = x(pd(r.L.endX));
      svg.appendChild(sv('line', {x1:xe + 2, x2:xe + 2, y1:ry - 3, y2:ry + 15, style:'stroke:var(--st-arquivada);stroke-width:2;stroke-linecap:round'}));
    }
    row.appendChild(svg);
    rows.appendChild(row);
  }
  tlHost.appendChild(rows);
}

/* ════════════════ barras por dia/semana (ADRs e anotações) ════════════════ */
/* recorte do período; por semana ele recua até a segunda-feira, para a 1ª barra ser uma semana inteira */
function rangeOf(items, per, grao){
  const dated = items.filter(i => i.data && i.data <= HOJE);
  let ini = per === 'tudo' ? dated.reduce((m, i) => i.data < m ? i.data : m, HOJE) : ds(addD(pd(HOJE), -(+per - 1)));
  if (grao === 'semana') ini = segunda(ini);
  return {ini, inRange: dated.filter(i => i.data >= ini)};
}
function buildBuckets(R, grao, keyOf){
  const keys = [];
  for (let d = pd(R.ini); d <= pd(HOJE); d = addD(d, grao === 'dia' ? 1 : 7)) keys.push(ds(d));
  const map = new Map(keys.map(k => [k, {key:k, values:{}, total:0, emCurso:false}]));
  for (const it of R.inRange){
    const b = map.get(grao === 'dia' ? it.data : segunda(it.data)); if (!b) continue;
    const k = keyOf(it); b.values[k] = (b.values[k] || 0) + 1; b.total++;
  }
  const buckets = [...map.values()];
  const last = buckets[buckets.length - 1];
  if (last) last.emCurso = grao === 'dia' ? last.key === HOJE : ds(addD(pd(last.key), 6)) > HOJE;
  return {buckets, inRange: R.inRange, ini: R.ini};
}
function bucketTitle(b, grao){
  if (grao === 'dia') return br(b.key) + (b.emCurso ? ' (hoje, em curso)' : '');
  return 'Semana de ' + brc(b.key) + ' a ' + br(ds(addD(pd(b.key), 6))) + (b.emCurso ? ' (em curso)' : '');
}
function barPath(x, y, w, hh, r){
  if (r <= 0) return 'M' + x + ',' + y + 'h' + w + 'v' + hh + 'h' + (-w) + 'Z';
  return 'M' + x + ',' + (y + hh) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + w - r) +
    'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + hh) + 'Z';
}
function stackedChart(host, buckets, series, grao, aria){
  hideTip();
  host.replaceChildren();
  if (!HAS_D3){ host.appendChild(noD3()); return; }
  const W = Math.max(280, host.clientWidth), H = 250, m = {t:22, r:8, b:28, l:36};
  const x = d3.scaleBand().domain(buckets.map(b => b.key)).range([m.l, W - m.r]).paddingInner(buckets.length > 60 ? 0.2 : 0.3).paddingOuter(0.1);
  const bw = Math.max(1, Math.min(24, x.bandwidth())), off = (x.bandwidth() - bw) / 2;
  const maxT = d3.max(buckets, b => b.total) || 0;
  const y = d3.scaleLinear().domain([0, Math.max(1, maxT)]).nice().range([H - m.b, m.t]);
  const svg = d3.select(host).append('svg').attr('width', W).attr('height', H).attr('role', 'img').attr('aria-label', aria);
  const yt = y.ticks(Math.min(5, y.domain()[1])).filter(Number.isInteger);
  svg.append('g').selectAll('line').data(yt).join('line').attr('x1', m.l).attr('x2', W - m.r)
    .attr('y1', t => Math.round(y(t)) + .5).attr('y2', t => Math.round(y(t)) + .5)
    .style('stroke', t => t === 0 ? 'var(--axis)' : 'var(--grid)').style('stroke-width', 1);
  svg.append('g').selectAll('text').data(yt).join('text').attr('class', 'tick').attr('x', m.l - 7).attr('y', t => y(t))
    .attr('dy', '0.32em').attr('text-anchor', 'end').text(t => nfmt(t));
  const hov = svg.append('rect').attr('y', m.t - 8).attr('height', H - m.b - m.t + 8).attr('width', x.step()).attr('rx', 3)
    .style('fill', 'var(--hover)').style('opacity', 0);
  const hovOff = () => hov.style('opacity', 0);
  const g = svg.append('g');
  for (const b of buckets){
    const segs = series.filter(s => (b.values[s.k] || 0) > 0);
    let cum = 0;
    segs.forEach((s, i) => {
      const v = b.values[s.k], yb = y(cum), yt2 = y(cum + v); cum += v;
      let top = yt2, bot = yb - (i > 0 ? 2 : 0);
      if (bot - top < 1) bot = top + 1;
      const isTop = i === segs.length - 1;
      g.append('path').attr('d', barPath(x(b.key) + off, top, bw, bot - top, isTop ? Math.min(4, bw / 2, bot - top) : 0)).style('fill', s.c);
    });
  }
  const every = Math.max(1, Math.ceil(44 / x.step()));
  svg.append('g').selectAll('text').data(buckets.filter((b, i) => i % every === 0)).join('text').attr('class', 'tick')
    .attr('x', b => x(b.key) + x.bandwidth() / 2).attr('y', H - m.b + 17).attr('text-anchor', 'middle').text(b => brc(b.key));
  if (maxT > 0){
    const mb = buckets.reduce((a, b) => b.total > a.total ? b : a);
    svg.append('text').attr('class', 'vlabel').attr('x', x(mb.key) + x.bandwidth() / 2).attr('y', y(mb.total) - 6)
      .attr('text-anchor', 'middle').text(nfmt(mb.total));
  }
  const lead = (x.step() - x.bandwidth()) / 2;
  svg.append('g').selectAll('rect').data(buckets).join('rect')
    .attr('x', b => x(b.key) - lead).attr('y', m.t - 8).attr('width', x.step()).attr('height', H - m.b - m.t + 8).style('fill', 'transparent')
    .on('pointerenter pointerdown pointermove', (ev, b) => {
      hov.attr('x', x(b.key) - lead).style('opacity', 1);
      const rows = series.filter(s => b.values[s.k]).map(s => ({c:s.c, v:b.values[s.k], l:s.l})).reverse();
      showTip(ev, bucketTitle(b, grao), rows.length ? rows : [{l:'nenhum'}], rows.length > 1 ? b.total : null, hovOff);
    })
    .on('pointerleave', leaveTip);
}
/* mapa de calor por dia (semanas em colunas, segunda a domingo nas linhas): intensidade = quantos ADRs no dia, rampa de um
   azul em raiz quadrada (o dia de pico não apaga os outros); a dica mostra a divisão pela cor escolhida (status/módulo) */
function heatChart(host, items, series, keyOf, ini){
  hideTip();
  host.replaceChildren();
  const byDay = new Map();
  items.forEach(a => { let c = byDay.get(a.data); if (!c){ c = {t:0, v:{}}; byDay.set(a.data, c); } c.t++; const k = keyOf(a); c.v[k] = (c.v[k] || 0) + 1; });
  let max = 1; byDay.forEach(c => { if (c.t > max) max = c.t; });
  const DAY = 86400000, d0 = pd(segunda(ini)), d1 = pd(HOJE), nW = Math.floor((d1 - d0) / (7 * DAY)) + 1;
  /* célula estica na largura do cartão (poucas semanas = blocos largos); a altura fica entre 12 e 28 px */
  const W = Math.max(280, host.clientWidth), m = {t:18, l:32, r:8}, gap = 3;
  const cw = Math.max(4, (W - m.l - m.r) / nW - gap), cs = Math.max(12, Math.min(28, cw)), gridH = 7 * (cs + gap), H = m.t + gridH + 34;
  const svg = sv('svg', {width:W, height:H, role:'img', 'aria-label':'ADRs por dia: mapa de calor com ' + nW + ' semanas; "Ver como tabela" traz os números'});
  const bin = v => Math.min(5, 1 + Math.floor(Math.sqrt(v / max) * 4.999));
  const txt = (x, y, t, anchor) => { const e = sv('text', {class:'tick', x:x, y:y, dy:'0.32em', 'text-anchor':anchor || 'start'}); e.textContent = t; svg.appendChild(e); };
  ['seg', '', 'qua', '', 'sex', '', ''].forEach((l, r) => { if (l) txt(m.l - 6, m.t + r * (cs + gap) + cs / 2, l, 'end'); });
  let mes = -1;
  for (let d = d0; d <= d1; d = new Date(d.getTime() + DAY)){
    const key = ds(d), col = Math.floor((d - d0) / (7 * DAY)), row = (d.getUTCDay() + 6) % 7;
    const x = m.l + col * (cw + gap), y = m.t + row * (cs + gap);
    if (row === 0 && d.getUTCMonth() !== mes){ mes = d.getUTCMonth(); txt(x, m.t - 9, MESES[mes]); }
    if (key < ini) continue;
    const c = byDay.get(key), v = c ? c.t : 0;
    const r = sv('rect', {x:x, y:y, width:cw, height:cs, rx:2, style:'fill:' + (v ? 'var(--heat-' + bin(v) + ')' : 'var(--surface-2)')});
    r.addEventListener('pointerenter', ev => {
      const rows = c ? series.filter(se => c.v[se.k]).map(se => ({c:se.c, v:c.v[se.k], l:se.l})).reverse() : [];
      showTip(ev, br(key) + (key === HOJE ? ' (hoje)' : ''), rows.length ? rows : [{l:'nenhum ADR'}], rows.length > 1 ? v : null);
    });
    r.addEventListener('pointermove', moveTip);
    r.addEventListener('pointerleave', leaveTip);
    svg.appendChild(r);
  }
  const ly = m.t + gridH + 12;
  let lx = m.l;
  txt(lx, ly + 5, 'menos'); lx += 40;
  for (let i = 0; i <= 5; i++){ svg.appendChild(sv('rect', {x:lx, y:ly, width:10, height:10, rx:2, style:'fill:' + (i ? 'var(--heat-' + i + ')' : 'var(--surface-2)')})); lx += 13; }
  txt(lx + 4, ly + 5, 'mais (pico: ' + plural(max, 'ADR', 'ADRs') + ' num dia)');
  host.appendChild(svg);
}
/* linhas por série (status ou módulo) sobre os mesmos períodos das barras; "Acumulado" soma desde o início do período.
   Dica com mira vertical: os valores daquele período, do maior para o menor */
function lineChart(host, buckets, series, grao, acum){
  hideTip();
  host.replaceChildren();
  if (!HAS_D3){ host.appendChild(noD3()); return; }
  const used = series.filter(se => buckets.some(b => b.values[se.k]));
  const val = {};
  used.forEach(se => { let c = 0; val[se.k] = buckets.map(b => { const v = b.values[se.k] || 0; c += v; return acum ? c : v; }); });
  const W = Math.max(280, host.clientWidth), H = 260, m = {t:16, r:14, b:28, l:40};
  const x = d3.scalePoint().domain(buckets.map(b => b.key)).range([m.l, W - m.r]).padding(0.3);
  const maxV = d3.max(used, se => d3.max(val[se.k])) || 1;
  const y = d3.scaleLinear().domain([0, maxV]).nice().range([H - m.b, m.t]);
  const svg = d3.select(host).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
    .attr('aria-label', 'ADRs por ' + grao + (acum ? ', acumulado' : '') + ' em linhas; "Ver como tabela" traz os números');
  const yt = y.ticks(5).filter(Number.isInteger);
  svg.append('g').selectAll('line').data(yt).join('line').attr('x1', m.l).attr('x2', W - m.r)
    .attr('y1', t => Math.round(y(t)) + .5).attr('y2', t => Math.round(y(t)) + .5)
    .style('stroke', t => t === 0 ? 'var(--axis)' : 'var(--grid)').style('stroke-width', 1);
  svg.append('g').selectAll('text').data(yt).join('text').attr('class', 'tick').attr('x', m.l - 7).attr('y', t => y(t))
    .attr('dy', '0.32em').attr('text-anchor', 'end').text(t => nfmt(t));
  const step = buckets.length > 1 ? x(buckets[1].key) - x(buckets[0].key) : (W - m.l - m.r);
  const every = Math.max(1, Math.ceil(44 / Math.max(1, step)));
  svg.append('g').selectAll('text').data(buckets.filter((b, i) => i % every === 0)).join('text').attr('class', 'tick')
    .attr('x', b => x(b.key)).attr('y', H - m.b + 17).attr('text-anchor', 'middle').text(b => brc(b.key));
  const line = d3.line().x((v, i) => x(buckets[i].key)).y(v => y(v)).curve(d3.curveMonotoneX);
  used.forEach(se => svg.append('path').attr('d', line(val[se.k])).style('fill', 'none').style('stroke', se.c)
    .style('stroke-width', 2).style('stroke-linejoin', 'round').style('stroke-linecap', 'round'));
  const cross = svg.append('line').attr('y1', m.t).attr('y2', H - m.b).style('stroke', 'var(--axis)').style('stroke-width', 1).style('opacity', 0);
  const dots = svg.append('g');
  const off = () => { cross.style('opacity', 0); dots.selectAll('circle').remove(); };
  svg.append('rect').attr('x', m.l - step / 2).attr('y', m.t).attr('width', W - m.l - m.r + step).attr('height', H - m.b - m.t)
    .style('fill', 'transparent')
    .on('pointerenter pointermove pointerdown', ev => {
      let i = Math.round((d3.pointer(ev)[0] - x(buckets[0].key)) / step);
      i = Math.max(0, Math.min(buckets.length - 1, i));
      const b = buckets[i], cx = x(b.key);
      cross.attr('x1', cx).attr('x2', cx).style('opacity', 1);
      dots.selectAll('circle').data(used).join('circle').attr('cx', cx).attr('cy', se => y(val[se.k][i])).attr('r', 4)
        .style('fill', se => se.c).style('stroke', 'var(--surface)').style('stroke-width', 2);
      const rows = used.map(se => ({c:se.c, v:val[se.k][i], l:se.l})).filter(r => r.v).sort((a, c) => c.v - a.v);
      showTip(ev, bucketTitle(b, grao) + (acum ? ' — acumulado' : ''), rows.length ? rows : [{l:'nenhum'}], null, off);
    })
    .on('pointerleave', leaveTip);
}
function legendFor(series, totals){
  const lg = h('div', {class:'legend'});
  series.forEach(s => { if (totals[s.k]) lg.appendChild(h('span', null, h('span', {class:'sw', style:'background:' + s.c}), s.l, ' ', h('b', null, nfmt(totals[s.k])))); });
  return lg;
}
function dataTable(buckets, series, grao){
  const used = series.filter(s => buckets.some(b => b.values[s.k]));
  const t = h('table', {class:'data'});
  t.appendChild(h('thead', null, h('tr', null, h('th', null, grao === 'dia' ? 'Dia' : 'Semana (segunda a domingo)'), used.map(s => h('th', {class:'num'}, s.l)), h('th', {class:'num'}, 'Total'))));
  const tb = h('tbody');
  buckets.filter(b => b.total).slice().reverse().forEach(b => tb.appendChild(h('tr', null, h('td', null, bucketTitle(b, grao)),
    used.map(s => h('td', {class:'num'}, nfmt(b.values[s.k] || 0))), h('td', {class:'num'}, nfmt(b.total)))));
  t.appendChild(tb);
  return h('div', {class:'scroll-x'}, t);
}
function chartCard(parent){
  const card = h('div', {class:'card'});
  const head = h('div', {class:'chart-head'});
  const titleBox = h('div');
  const tbtn = h('button', {type:'button', class:'btn', 'aria-expanded':'false'}, 'Ver como tabela');
  head.appendChild(titleBox); head.appendChild(tbtn);
  const lg = h('div'), ch = h('div', {class:'chart'}), cap = h('p', {class:'caption'}), tbl = h('div', {hidden:true});
  tbtn.addEventListener('click', () => { const open = tbl.hidden; tbl.hidden = !open; tbtn.setAttribute('aria-expanded', String(open)); tbtn.textContent = open ? 'Ocultar tabela' : 'Ver como tabela'; });
  card.appendChild(head); card.appendChild(lg); card.appendChild(ch); card.appendChild(cap); card.appendChild(tbl);
  parent.appendChild(card);
  return {titleBox, lg, ch, cap, tbl};
}

/* ════════════════ aba 3 — ADRs ════════════════ */
const A = {per:'90', grao:'dia', cor:'status', q:'', st:'', mod:'', todos:false,
           vis: (() => { try { const v = localStorage.getItem('vault-panel:adrs-vista'); return v === 'calor' || v === 'linha' ? v : 'barras'; } catch (e) { return 'barras'; } })(),
           acum: false};
const ADR_ST = [
  {k:'aceito', l:'Aceito', c:'var(--c1)'}, {k:'substituído', l:'Substituído', c:'var(--c2)'},
  {k:'revertido', l:'Revertido', c:'var(--c3)'}, {k:'proposto', l:'Proposto', c:'var(--c4)'},
  {k:'outro', l:'Outro / sem status', c:'var(--c5)'}, {k:'arquivado', l:'Arquivado', c:'var(--c-outros)'}
];
let MOD_COUNT, MOD_RANK, TOP_GERAL;
function indexData(){
  HOJE = D.hoje;
  ADR = new Map(D.adrs.map(a => [a.id, a]));
  NOTA = new Map(D.notas.map(x => [x.id, x]));
  SPEC = new Map(D.specs.map(s => [s.slug, s]));
  MOD_COUNT = new Map();
  D.adrs.forEach(a => { if (a.modulo && a.modulo !== '(sem módulo)') MOD_COUNT.set(a.modulo, (MOD_COUNT.get(a.modulo) || 0) + 1); });
  MOD_RANK = [...MOD_COUNT.entries()].sort((a, b) => b[1] - a[1]).map(e => e[0]);
  TOP_GERAL = MOD_RANK.slice(0, 8);
}
/* recarrega as opções de um <select> preservando a escolha (se a opção sumiu, ela fica, marcada) */
function fillSelect(sel, opts, cur){
  if (cur && !opts.some(o => o.v === cur)) opts = opts.concat([{v:cur, l:cur + ' (0)'}]);
  const sig = opts.map(o => o.v + '\u0001' + o.l).join('\u0002');
  if (sel.dataset.sig === sig){ sel.value = cur; return; }
  sel.dataset.sig = sig;
  sel.replaceChildren(...opts.map(o => { const op = h('option', {value:o.v}, o.l); if (o.v === cur) op.selected = true; return op; }));
}
function modOpts(){
  const mods = [...MOD_COUNT.entries()].sort((a, b) => b[1] - a[1]).map(e => ({v:e[0], l:e[0] + ' (' + e[1] + ')'}));
  return [{v:'', l:'Todos os módulos'}].concat(mods, [{v:'(sem módulo)', l:'(sem módulo)'}]);
}
/* top 8 DO RECORTE visível; a cor segue o módulo, não a posição: quem está no top 8 geral tem sempre
   o seu slot de cor, e os demais do recorte ocupam os slots livres */
function modSeries(inRange){
  const c = new Map();
  inRange.forEach(a => { if (a.modulo && a.modulo !== '(sem módulo)') c.set(a.modulo, (c.get(a.modulo) || 0) + 1); });
  const top = [...c.entries()].sort((a, b) => b[1] - a[1] || MOD_RANK.indexOf(a[0]) - MOD_RANK.indexOf(b[0])).slice(0, 8).map(e => e[0]);
  const slot = new Map();
  top.forEach(m => { const g = TOP_GERAL.indexOf(m); if (g >= 0) slot.set(m, g); });
  const used = new Set(slot.values()), free = [0,1,2,3,4,5,6,7].filter(i => !used.has(i));
  top.forEach(m => { if (!slot.has(m)) slot.set(m, free.shift()); });
  const series = top.slice().sort((a, b) => slot.get(a) - slot.get(b)).map(m => ({k:m, l:m, c:'var(--c' + (slot.get(m) + 1) + ')'}));
  series.push({k:'__outros', l:'Outros módulos', c:'var(--c-outros)'});
  const set = new Set(top);
  return {series, keyOf: a => set.has(a.modulo) ? a.modulo : '__outros'};
}
let adrUI = null;
function adrPassa(a){
  if (A.st && a.status !== A.st) return false;
  if (A.mod && a.modulo !== A.mod) return false;
  if (A.q){ const hay = fold((a.num != null ? 'adr-' + a.num + ' ' : '') + a.titulo + ' ' + a.modulo + ' ' + a.arquivo);
    if (!fold(A.q).split(/\s+/).every(w => hay.includes(w))) return false; }
  return true;
}
function renderAdrs(){
  const host = document.getElementById('p-adrs');
  if (!adrUI){
    host.appendChild(h('div', {class:'vbar'}, seg('Visualização', [{v:'barras', l:'Barras', i:'chart-column'},
      {v:'calor', l:'Calor por dia', i:'calendar-days'}, {v:'linha', l:'Linha', i:'chart-line'}], A.vis,
      v => { A.vis = v; try { localStorage.setItem('vault-panel:adrs-vista', v); } catch (e) {} drawAdrs(); })));
    const filt = h('div', {class:'filters'});
    filt.appendChild(seg('Período', [{v:'30', l:'30 d'}, {v:'90', l:'90 d'}, {v:'tudo', l:'Tudo'}], A.per, v => { A.per = v; drawAdrs(); }));
    filt.appendChild(seg('Agrupar por', [{v:'dia', l:'Dia'}, {v:'semana', l:'Semana'}], A.grao, v => { A.grao = v; drawAdrs(); }));
    filt.appendChild(seg('Cor por', [{v:'status', l:'Status'}, {v:'modulo', l:'Módulo'}], A.cor, v => { A.cor = v; drawAdrs(); }));
    filt.appendChild(searchEl('Buscar ADR (número, título, módulo)…', A.q, v => { A.q = v; drawAdrs(); }));
    filt.appendChild(selectEl('Status do ADR', [{v:'', l:'Todos os status'}].concat(ADR_ST.map(s => ({v:s.k, l:s.l}))), A.st, v => { A.st = v; drawAdrs(); }));
    const modSel = selectEl('Módulo', [], A.mod, v => { A.mod = v; drawAdrs(); });
    filt.appendChild(modSel);
    const acum = h('input', {type:'checkbox', onchange: e => { A.acum = e.target.checked; drawAdrs(); }});
    const acumL = h('label', {class:'chk', title:'Linha que soma os ADRs desde o início do período'}, acum, 'Acumulado');
    filt.appendChild(acumL);
    host.appendChild(filt);
    const cc = chartCard(host);
    const tcard = h('div', {class:'card'});
    const thead = h('div', {class:'chart-head'});
    const tcount = h('div');
    thead.appendChild(tcount);
    tcard.appendChild(thead);
    const tbody = h('div');
    tcard.appendChild(tbody);
    host.appendChild(tcard);
    adrUI = {cc, tcount, tbody, modSel, acumL};
  }
  drawAdrs();
}
function periodoTxt(per, grao, ini){
  if (per === 'tudo') return 'desde o primeiro registro';
  return 'nos últimos ' + per + ' dias' + (grao === 'semana' ? ', em semanas inteiras (desde ' + br(ini) + ')' : '');
}
function drawAdrs(){
  if (!adrUI) return;
  fillSelect(adrUI.modSel, modOpts(), A.mod);
  hideTip();   // o gráfico pode sair vazio (sem stackedChart) e o elemento sob o ponteiro some
  const items = D.adrs.filter(adrPassa);
  const R = rangeOf(items, A.per, A.grao);
  let series, keyOf;
  if (A.cor === 'status'){ series = ADR_ST; keyOf = a => a.status; }
  else { const ms = modSeries(R.inRange); series = ms.series; keyOf = ms.keyOf; }
  const B = buildBuckets(R, A.grao, keyOf);
  const {cc} = adrUI;
  adrUI.acumL.hidden = A.vis !== 'linha';
  cc.titleBox.replaceChildren(h('h2', null, A.vis === 'calor' ? 'ADRs por dia — mapa de calor' :
      'ADRs por ' + (A.grao === 'dia' ? 'dia' : 'semana') + ', por ' + (A.cor === 'status' ? 'status' : 'módulo') + (A.vis === 'linha' && A.acum ? ' (acumulado)' : '')),
    h('div', {class:'sub'}, plural(B.inRange.length, 'ADR ', 'ADRs ') + periodoTxt(A.per, A.grao, B.ini) + (A.grao === 'semana' ? ' · semana ISO (segunda a domingo), fuso de São Paulo' : '')));
  const totals = {}; B.inRange.forEach(a => { const k = keyOf(a); totals[k] = (totals[k] || 0) + 1; });
  cc.lg.replaceChildren(A.vis === 'calor' ? h('span') : legendFor(series, totals));   // calor: a escala vem no próprio gráfico
  if (!B.inRange.length) cc.ch.replaceChildren(h('p', {class:'empty'}, 'Nenhum ADR no período com esses filtros.'));
  else if (A.vis === 'calor') heatChart(cc.ch, B.inRange, series, keyOf, B.ini);
  else if (A.vis === 'linha') lineChart(cc.ch, B.buckets, series, A.grao, A.acum);
  else stackedChart(cc.ch, B.buckets, series, A.grao, 'ADRs por ' + A.grao);
  const aprox = B.inRange.filter(a => a.data_aproximada).length, semData = items.filter(a => !a.data).length;
  cc.cap.textContent = (A.cor === 'modulo' ? 'Módulo = primeiro módulo da linha "Módulos afetados", com sinônimos e submódulos juntados (sinônimos em local.modules.json). Cor para os 8 mais frequentes do período (o módulo mantém a cor ao trocar o período); o resto em "Outros módulos". ' : 'Substituído vale mesmo quando o ADR também está arquivado; "Arquivado" = arquivado sem substituição. ') +
    (aprox ? aprox + ' ADR(s) sem dia exato contam no dia 01 do mês. ' : '') + (semData ? semData + ' ADR(s) sem data ficam fora do gráfico (aparecem na tabela em "Tudo").' : '');
  cc.tbl.replaceChildren(dataTable(B.buckets, series, A.grao));
  // tabela de ADRs do mesmo recorte
  const rows = A.per === 'tudo' ? items : B.inRange;
  adrUI.tcount.replaceChildren(h('h2', null, 'ADRs do recorte'), h('div', {class:'sub'}, plural(rows.length, 'ADR', 'ADRs') + ' · mais recentes primeiro'));
  drawAdrTable(rows);
}
function drawAdrTable(rows){
  const host = adrUI.tbody; host.replaceChildren();
  if (!rows.length){ host.appendChild(h('p', {class:'empty'}, 'Nenhum ADR.')); return; }
  const LIM = 300;
  const sorted = rows.slice().sort((a, b) => (b.data || '').localeCompare(a.data || '') || (b.num || 0) - (a.num || 0));
  const t = h('table', {class:'rows'});
  t.appendChild(h('thead', null, h('tr', null, ['Data', 'Nº', 'Título', 'Status', 'Módulo', 'Specs'].map(c => h('th', {scope:'col'}, c)))));
  const tb = h('tbody');
  const put = list => list.forEach(a => {
    const st = ADR_ST.find(s => s.k === a.status) || ADR_ST[4];
    tb.appendChild(h('tr', null,
      h('td', {class:'num', style:'text-align:left'}, br(a.data) + (a.data_aproximada ? ' ≈' : '')),
      h('td', {class:'num', style:'text-align:left'}, a.num != null ? 'ADR-' + a.num : '—'),
      h('td', {class:'t', title:a.arquivo}, cleanMd(a.titulo).replace(/^ADR-0*\d+\s*[—–:-]+\s*/, ''), ' ', obsLink('02_Memory/' + a.arquivo, a.id)),
      h('td', null, h('span', {class:'badge'}, h('span', {class:'dot', style:'background:' + st.c}), st.l),
        a.arquivado && a.status !== 'arquivado' ? h('span', {class:'src'}, 'arquivado') : null),
      h('td', {class:'m'}, a.modulo, a.modulo_bruto && fold(a.modulo_bruto).replace(/[^a-z0-9]/g, '') !== fold(a.modulo).replace(/[^a-z0-9]/g, '') ? h('span', {class:'src'}, a.modulo_bruto) : null),
      h('td', null, specChips(a.specs))));
  });
  put(A.todos ? sorted : sorted.slice(0, LIM));
  t.appendChild(tb);
  host.appendChild(h('div', {class:'scroll-x'}, t));
  if (sorted.length > LIM && !A.todos){
    const more = h('button', {type:'button', class:'btn', style:'margin-top:var(--spacing-sm)', onclick: () => { A.todos = true; put(sorted.slice(LIM)); more.remove(); }}, 'Mostrar todos (' + nfmt(sorted.length) + ')');
    host.appendChild(more);
  }
}
function specChips(slugs){
  if (!slugs || !slugs.length) return h('span', {class:'dim'}, '—');
  return h('div', {class:'chips'}, slugs.map(sl => h('button', {type:'button', class:'chip', title:sl, onclick: e => openSpec(sl, e.currentTarget)}, sl.replace(/-\d{4}-\d{2}(-\d{2})?$/, ''))));
}

/* ════════════════ aba 4 — anotações ════════════════ */
const N = {per:'tudo', grao:'dia', q:'', tipo:''};
const NOTE_SERIES = [{k:'sessao', l:'Nota de sessão', c:'var(--c1)'}, {k:'anotacao', l:'Anotação', c:'var(--c2)'}];
let notaUI = null;
function renderNotas(){
  const host = document.getElementById('p-notas');
  if (!notaUI){
    const filt = h('div', {class:'filters'});
    filt.appendChild(seg('Período', [{v:'30', l:'30 d'}, {v:'90', l:'90 d'}, {v:'tudo', l:'Tudo'}], N.per, v => { N.per = v; drawNotas(); }));
    filt.appendChild(seg('Agrupar por', [{v:'dia', l:'Dia'}, {v:'semana', l:'Semana'}], N.grao, v => { N.grao = v; drawNotas(); }));
    filt.appendChild(searchEl('Buscar nota…', N.q, v => { N.q = v; drawNotas(); }));
    filt.appendChild(selectEl('Tipo', [{v:'', l:'Sessão e anotação'}, {v:'sessao', l:'Só notas de sessão'}, {v:'anotacao', l:'Só anotações'}], N.tipo, v => { N.tipo = v; drawNotas(); }));
    host.appendChild(filt);
    const cc = chartCard(host);
    const tcard = h('div', {class:'card'});
    const tcount = h('div', {class:'chart-head'});
    const tbody = h('div');
    tcard.appendChild(tcount); tcard.appendChild(tbody);
    host.appendChild(tcard);
    const pendCard = h('div', {class:'card', hidden:true});
    host.appendChild(pendCard);
    notaUI = {cc, tcount, tbody, pendCard};
  }
  drawNotas();
}
function drawPend(){
  const pc = notaUI.pendCard;
  const pend = D.notas.filter(n => n.pendencias).sort((a, b) => (b.data || '').localeCompare(a.data || ''));
  pc.hidden = !pend.length;
  pc.replaceChildren();
  if (!pend.length) return;
  pc.appendChild(h('h2', null, 'Marcadores de pendências (fora dos gráficos)'));
  pc.appendChild(h('p', {class:'caption', style:'margin-top:var(--spacing-2xs)'}, 'Arquivos *PENDENCIAS* do inbox: listas de trabalho em aberto, não notas de sessão.'));
  const ul = h('ul', {class:'mini'});
  pend.forEach(n => ul.appendChild(h('li', null, h('span', {class:'d'}, br(n.data)), h('span', null, n.titulo, ' ', obsLink(notaRel(n), n.titulo), h('span', {class:'via'}, n.consolidada ? 'já saiu do inbox' : 'no inbox')))));
  pc.appendChild(ul);
}
function drawNotas(){
  if (!notaUI) return;
  drawPend();
  hideTip();
  const items = D.notas.filter(n => !n.pendencias && (!N.tipo || n.tipo === N.tipo) &&
    (!N.q || fold(n.titulo + ' ' + n.arquivo + ' ' + (n.specs || []).join(' ')).includes(fold(N.q))));
  const B = buildBuckets(rangeOf(items, N.per, N.grao), N.grao, n => n.tipo);
  const {cc} = notaUI;
  cc.titleBox.replaceChildren(h('h2', null, 'Anotações por ' + (N.grao === 'dia' ? 'dia' : 'semana')),
    h('div', {class:'sub'}, plural(B.inRange.length, 'nota ', 'notas ') + periodoTxt(N.per, N.grao, B.ini) + ' · sessão = nota do inbox (viva ou já consolidada) · anotação = 04_Anotações'));
  const totals = {}; B.inRange.forEach(n => { totals[n.tipo] = (totals[n.tipo] || 0) + 1; });
  cc.lg.replaceChildren(legendFor(NOTE_SERIES, totals));
  if (!B.inRange.length) cc.ch.replaceChildren(h('p', {class:'empty'}, 'Nenhuma nota no período com esses filtros.'));
  else stackedChart(cc.ch, B.buckets, NOTE_SERIES, N.grao, 'Anotações por ' + N.grao);
  cc.cap.textContent = 'Data da nota de sessão = prefixo AAAA-MM-DD do nome; da anotação = 1ª aparição no git (ou data do arquivo).';
  cc.tbl.replaceChildren(dataTable(B.buckets, NOTE_SERIES, N.grao));
  const rows = (N.per === 'tudo' ? items : B.inRange).slice().sort((a, b) => (b.data || '').localeCompare(a.data || '') || a.id.localeCompare(b.id));
  notaUI.tcount.replaceChildren(h('div', null, h('h2', null, 'Notas do recorte'), h('div', {class:'sub'}, plural(rows.length, 'nota', 'notas') + ' · mais recentes primeiro')));
  const host = notaUI.tbody; host.replaceChildren();
  if (!rows.length){ host.appendChild(h('p', {class:'empty'}, 'Nenhuma nota.')); return; }
  const t = h('table', {class:'rows'});
  t.appendChild(h('thead', null, h('tr', null, ['Data', 'Título', 'Tipo', 'Situação', 'Specs'].map(c => h('th', {scope:'col'}, c)))));
  const tb = h('tbody');
  rows.forEach(n => {
    const s = NOTE_SERIES.find(x => x.k === n.tipo);
    tb.appendChild(h('tr', null,
      h('td', {class:'num', style:'text-align:left'}, br(n.data)),
      h('td', {class:'t', title:n.arquivo}, n.titulo, ' ', obsLink(notaRel(n), n.titulo)),
      h('td', null, h('span', {class:'badge'}, h('span', {class:'dot', style:'background:' + s.c}), s.l)),
      h('td', null, n.tipo === 'sessao' ? (n.consolidada ? 'consolidada' : 'no inbox') : '—'),
      h('td', null, specChips(n.specs))));
  });
  t.appendChild(tb);
  host.appendChild(h('div', {class:'scroll-x'}, t));
}

/* ════════════════ aba 5 — grafo do vault ════════════════ */
/* Cor = grupo de tipo de doc. Mapa de força = forma "dispersão": qualquer par de nós pode encostar, então só
   3 matizes categóricas (validadas todos-contra-todos, claro e escuro) + cinza "outros"; o tipo fino fica no
   filtro, na dica e no painel. Em construção = anel de status (aviso) com rótulo na legenda; arquivado =
   contorno vazio (forma, não só cor). */
/* a aba Grafo mostra o UNIVERSO (vault inteiro, todos os projetos); sem ele, o grafo do projeto principal */
function grafoDaTela(g){ return g && FOCO && g.universo ? g.universo : (g || null); }
function specGid(slug){ return (GR && GR.universo ? (D.projeto || '') + '/' : '') + '01_Specs/' + slug + '.md'; }
function nodeSpecSlug(n){
  let id = n.id;
  if (GR && GR.universo){ const pre = (D.projeto || '') + '/'; if (id.indexOf(pre) !== 0) return null; id = id.slice(pre.length); }
  return id.indexOf('01_Specs/') === 0 && id.split('/').length === 2 ? id.slice(9, -3) : null;
}
let GR = grafoDaTela(BOOT.grafo);
let GR_EST = BOOT.grafo_estado || (GR ? 'pronto' : 'ausente');
let GR_MSG = BOOT.grafo_msg || '';
function prefGet(key, def, min, max){ try { const v = parseInt(localStorage.getItem(key), 10); return isFinite(v) ? Math.max(min, Math.min(max, v)) : def; } catch (e) { return def; } }
function prefSet(key, v){ try { localStorage.setItem(key, String(v)); } catch (e) {} }
/* universo (página única): luminosidade 20–200 % e movimento 0–200 % (0 = parado) */
let LUZ = prefGet('vault-panel:luz', 100, 20, 200) / 100;
let MOV = prefGet('vault-panel:mov', 100, 0, 200) / 100;
/* física do mapa: padrão = o grafo do Obsidian do vault (graph.json: centro 0,13, distância 30, repulsão 20; força dos
   links 0,24). Escalas do Obsidian: repulsão 0–20 × REP_K = forceManyBody do d3; centro 0–1 × CEN_K = forceX/forceY.
   Centro contra repulsão = disco de densidade uniforme (o "jeito Obsidian"). Chaves novas: o padrão vale de novo */
const FIS_PADRAO = {cent: 0.13, lf: 0.24, ld: 30, rep: 20, sep: 0}, REP_K = 8, CEN_K = 3;   // CEN_K medido: 0,13 aqui ≈ o disco do Obsidian em 0,13
const FIS_K = {cent: 'vault-panel:fisica:centro', lf: 'vault-panel:fisica:link-forca', ld: 'vault-panel:fisica:link-dist',
               rep: 'vault-panel:fisica:repulsao', sep: 'vault-panel:fisica:separacao'};
/* força de cada ligação = a regra do d3 (e do Obsidian): 1 ÷ ligações do nó com MENOS ligações, × o slider.
   Hub com centenas de folhas não engole o mapa; as folhas ficam penduradas em cacho em volta dele */
function linkStr(l){ return GF.lf / Math.max(1, Math.min(l.source.vd || 1, l.target.vd || 1)); }
function prefGetF(key, def, min, max){ try { const v = parseFloat(localStorage.getItem(key)); return isFinite(v) ? Math.max(min, Math.min(max, v)) : def; } catch (e) { return def; } }
/* orfaos = ADR que ninguém cita; anexos = imagens/PDFs (só no universo); lf/ld = força e distância das ligações */
const GF = {q:'', tipo:'', area:'', conj:'', viz:true, orfaos:prefGet('vault-panel:adrs-orfaos', 1, 0, 1) === 1, anexos:prefGet('vault-panel:anexos', 1, 0, 1) === 1,
            pr:true, rq:'', todosT:false, todosR:false, todosC:false, cent:prefGetF(FIS_K.cent, FIS_PADRAO.cent, 0, 1),
            lf:prefGetF(FIS_K.lf, FIS_PADRAO.lf, 0, 1), ld:prefGet(FIS_K.ld, FIS_PADRAO.ld, 30, 500), rep:prefGetF(FIS_K.rep, FIS_PADRAO.rep, 0, 20), sep:prefGetF(FIS_K.sep, FIS_PADRAO.sep, 0, 5),
            cit:prefGet('vault-panel:citacoes', 0, 0, 1) === 1,
            /* tela: aparência (estrelas = universo com brilho, o padrão; pontos = círculos sólidos como o Obsidian),
               tamanho dos nós e grossura das ligações (multiplicadores; 1 = o desenho de sempre) */
            apar: (() => { try { return localStorage.getItem('vault-panel:aparencia') === 'pontos' ? 'pontos' : 'estrelas'; } catch (e) { return 'estrelas'; } })(),
            /* vista: livre (a física do Obsidian) ou camadas (anéis concêntricos por tipo de doc, ver CAMADAS) */
            vista: (() => { try { const v = localStorage.getItem('vault-panel:vista'); return ['camadas', 'projetos'].includes(v) ? v : 'livre'; } catch (e) { return 'livre'; } })(),
            tam:prefGetF('vault-panel:tamanho-nos', 1, 0.3, 4), gross:prefGetF('vault-panel:grossura-links', 1, 0.2, 5),
            /* rótulos do universo: nenhum · só no foco (hover/seleção e vizinhos) · principais (os mais centrais que
               cabem, mais com o zoom); tamanho do texto em px */
            rot: (() => { try { const v = localStorage.getItem('vault-panel:rotulos'); return v === 'nenhum' || v === 'principais' ? v : 'foco'; } catch (e) { return 'foco'; } })(),
            rotTam:prefGetF('vault-panel:rotulos-tam', 11, 8, 20),
            isoProf:prefGet('vault-panel:isolamento-saltos', 1, 1, 3),   // isolamento: até quantos saltos do nó
            /* cor das estrelas: pelo projeto ou pela comunidade (Louvain, calculada no servidor); com = comunidade
               isolada na legenda (null = nenhuma) */
            cor: (() => { try { return localStorage.getItem('vault-panel:cor-por') === 'comunidade' ? 'comunidade' : 'projeto'; } catch (e) { return 'projeto'; } })(),
            com: null};
const GKIND = {modulo:'ctx', componente:'ctx', engenharia:'ctx', contexto:'ctx', glossario:'ctx', spec:'spec', adr:'adr', memoria:'mem', outro:'mem', anexo:'mem'};
const GGROUPS = [
  {k:'ctx',  l:'Contexto', c:'var(--c1)', d:'módulos, componentes, engenharia, glossário'},
  {k:'spec', l:'Specs', c:'var(--c2)', d:'as specs de 01_Specs (1º nível) — as mesmas da aba Andamento'},
  {k:'adr',  l:'ADRs', c:'var(--c3)'},
  {k:'mem',  l:'Memória, templates e outros', c:'var(--c-outros)', d:'memória do agente, índices de 02_Memory, templates e subpastas de 01_Specs, docs soltos'}
];
const KIND_L = {modulo:'Módulo', componente:'Componente', engenharia:'Engenharia', contexto:'Contexto', glossario:'Glossário',
                spec:'Spec', spec_aux:'Template ou auxiliar de 01_Specs', adr:'ADR', memoria:'Memória', outro:'Outro', anexo:'Anexo'};
/* o vault_graph chama de "spec" tudo que está em 01_Specs/** (templates de e-mail/form/LP, _template, _arquivadas);
   aqui spec = 1º nível sem o _template.md, o mesmo recorte da aba Andamento — o resto vira "spec_aux" */
function gTk(n){
  if (n.tipo !== 'spec') return n.tipo;
  return /^01_Specs\/[^/]+\.md$/.test(n.id) && n.id !== '01_Specs/_template.md' ? 'spec' : 'spec_aux';
}
function kindL(n){ return KIND_L[n.tk] || n.tk; }
/* vista Camadas: anéis concêntricos, de dentro para fora. A pasta da convenção vale em QUALQUER nível do caminho
   (seção com estrutura própria, como BI19_dev/geo/00_Context, cai na camada certa, não em Outros). Specs = 01_Specs;
   Contexto = 00_Context, glossário e o CLAUDE.md (porta de entrada) de cada projeto ou seção; Memória = 02_Memory, a
   memória do agente e os MEMORY.md (índices de memória); QA = 03_QA; Outros = o que sobra. Anexo segue a pasta onde
   está (os prints de 03_QA são QA) */
const CAMADAS = [{l:'Specs'}, {l:'Contexto'}, {l:'Memória'}, {l:'QA'}, {l:'Outros'}];
function gCamada(n){
  const id = n.id, nome = id.slice(id.lastIndexOf('/') + 1), pasta = p => new RegExp('(^|/)' + p + '/').test(id);
  if (n.tipo === 'spec' || pasta('01_Specs')) return 0;
  if (GKIND[n.tipo] === 'ctx' || pasta('00_Context') || pasta('03_Glossary') || nome === 'CLAUDE.md') return 1;
  if (n.tipo === 'adr' || n.tipo === 'memoria' || pasta('02_Memory') || nome === 'MEMORY.md') return 2;
  if (pasta('03_QA')) return 3;
  return 4;
}
function gEmCamadas(){ return FOCO && GF.vista === 'camadas'; }
function gEmProjetos(){ return FOCO && GF.vista === 'projetos'; }
function gPlano(){ return gEmCamadas() || gEmProjetos(); }   // vistas de disco plano, sem anel de órfãos
/* anéis da vista Camadas sobre os nós visíveis: área de cada anel ∝ número de docs dele (a densidade do disco livre),
   folga CAM_GAP entre anéis; camada vazia não ocupa lugar. Cada doc ganha um raio-alvo estável dentro do seu anel
   (sorteio uniforme em área), que a força radial persegue: o anel enche por inteiro em vez de virar um círculo fino */
const CAM_K = 28, CAM_GAP = 36;
/* aparência dos anéis e do fundo de cada camada (seção Camadas das configurações), salva neste navegador:
   traço (tracejado · pontilhado · contínuo · sem), espessura e opacidade do anel; opacidade do fundo (0 = sem fundo);
   por camada, cor do anel (null = a cor das ligações do tema), cor do fundo (null = data-N do design system) e fundo
   ligado/desligado */
function aneisCarrega(k, PAD){
  return {
    traco: (() => { try { const v = localStorage.getItem('vault-panel:' + k.traco); return ['tracejado', 'pontilhado', 'continuo', 'nenhum'].includes(v) ? v : PAD.traco; } catch (e) { return PAD.traco; } })(),
    esp: prefGetF('vault-panel:' + k.esp, PAD.esp, 0.5, 4), op: prefGetF('vault-panel:' + k.op, PAD.op, 0.1, 1),
    fundo: prefGetF('vault-panel:' + k.fundo, PAD.fundo, 0, 0.6)};
}
const ANEL_PADRAO = {traco:'tracejado', esp:1, op:0.8, fundo:0};
const ANEL_K = {traco:'anel-traco', esp:'anel-esp', op:'anel-op', fundo:'camadas-fundo', cores:'camadas-cores'};
const ANEL = aneisCarrega(ANEL_K, ANEL_PADRAO);
/* círculos da vista Projetos: as mesmas opções dos anéis, salvas à parte; cores por projeto (null = a cor do projeto) */
const CIR_PADRAO = {traco:'tracejado', esp:1, op:0.8, fundo:0.06};
const CIR_K = {traco:'circ-traco', esp:'circ-esp', op:'circ-op', fundo:'circ-fundo', cores:'circ-cores'};
const CIR = aneisCarrega(CIR_K, CIR_PADRAO);
const CIR_COR = (() => {
  const v = {anel:{}, fundo:{}, off:{}};
  try {
    const o = JSON.parse(localStorage.getItem('vault-panel:' + CIR_K.cores) || 'null');
    if (o) for (const k of ['anel', 'fundo', 'off']) if (o[k] && typeof o[k] === 'object') Object.assign(v[k], o[k]);
  } catch (e) {}
  return v;
})();
function cirCorSave(){ try { localStorage.setItem('vault-panel:' + CIR_K.cores, JSON.stringify(CIR_COR)); } catch (e) {} }
const CAM_COR = (() => {
  const vazio = () => ({anel:[null, null, null, null, null], fundo:[null, null, null, null, null], off:[false, false, false, false, false]});
  try {
    const o = JSON.parse(localStorage.getItem('vault-panel:camadas-cores') || 'null'), v = vazio();
    if (o) for (const k of ['anel', 'fundo', 'off']) if (Array.isArray(o[k])) o[k].slice(0, 5).forEach((x, i) => { v[k][i] = x; });
    return v;
  } catch (e) { return vazio(); }
})();
function camCorSave(){ try { localStorage.setItem('vault-panel:camadas-cores', JSON.stringify(CAM_COR)); } catch (e) {} }
let CAM = [];
function gCamadasCalc(){
  const cnt = CAMADAS.map(() => 0);
  for (const n of gVN) cnt[n.cam]++;
  let rin = 0;
  CAM = CAMADAS.map((c, k) => {
    if (!cnt[k]) return {l: c.l, n: 0, rin, rout: rin};
    const a = k && rin ? rin + CAM_GAP : rin, b = Math.sqrt(a * a + CAM_K * CAM_K * cnt[k]);
    rin = b;
    return {l: c.l, n: cnt[k], rin: a, rout: b};
  });
  for (const n of gVN){
    const c = CAM[n.cam], u = cosHash(n.id, 91);
    n.camR = Math.sqrt(c.rin * c.rin + u * (c.rout * c.rout - c.rin * c.rin));
  }
}
function gCentroStr(){ return gPlano() ? 0 : GF.cent * CEN_K; }   // projetos: o centro puxa cada círculo inteiro (gForcaCirculos)
/* parede dos anéis: a repulsão de milhares de docs vence qualquer força radial, então o limite é duro — se o passo
   levaria o doc para fora do seu anel, a velocidade é cortada para ele parar na borda (o d3 faz assim na colisão) */
function gParedeCamadas(){
  let nodes = [];
  const f = () => {
    for (const n of nodes){
      if (n.fx != null) continue;
      const c = CAM[n.cam];
      if (!c) continue;
      const px = n.x + n.vx, py = n.y + n.vy, r = Math.hypot(px, py);
      if (r >= c.rin && r <= c.rout) continue;
      const t = r < c.rin ? c.rin + 1 : c.rout - 1;
      let ux = px / r, uy = py / r;
      if (!(r > 1e-6)){ const a = cosHash(n.id, 93) * 6.2832; ux = Math.cos(a); uy = Math.sin(a); }
      n.vx = ux * t - n.x; n.vy = uy * t - n.y;
    }
  };
  f.initialize = ns => { nodes = ns; };
  return f;
}
/* separação dos projetos: repulsão a mais entre docs de projetos DIFERENTES (a do mesmo projeto não muda), GF.sep ×
   a repulsão de cada doc. Calculada pelo centro de cada projeto — de longe, um projeto empurra como se toda a massa
   estivesse no centro dele (a aproximação do d3) —, então custa N + P² por passo, não N². O empurrão no centro de A
   vale a soma, para cada outro projeto B, de força × docs de B ÷ distância; todo doc de A recebe o mesmo, e o projeto
   se move inteiro, sem se deformar. A força central (que puxa cada doc para o meio) segura o conjunto: o projeto
   pequeno sai da borda do grande e fica em ilha. Distância mínima = o raio dos dois discos: projetos sobrepostos no
   começo não explodem; centros coincidentes se separam numa direção fixa por nome */
function gForcaProjetos(){
  let nodes = [];
  const f = alpha => {
    const k = GF.sep * GF.rep * REP_K;
    if (!(k > 0) || gPlano()) return;   // camadas: raio do anel; projetos: a separação vira folga entre os círculos
    const G_ = new Map();
    for (const n of nodes){
      if (!n.projeto) continue;
      let g = G_.get(n.projeto);
      if (!g) G_.set(n.projeto, g = {x:0, y:0, n:0, ax:0, ay:0});
      g.x += n.x; g.y += n.y; g.n++;
    }
    const gs = [...G_.entries()];
    if (gs.length < 2) return;
    for (const [, g] of gs){ g.x /= g.n; g.y /= g.n; g.r = Math.sqrt(g.n) * 12; }
    for (let i = 0; i < gs.length; i++){
      const [na, a] = gs[i];
      for (let j = i + 1; j < gs.length; j++){
        const [nb, b] = gs[j];
        let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 1e-6){ const t = cosHash(na + '|' + nb, 97) * 6.2832; dx = Math.cos(t); dy = Math.sin(t); d2 = 1; }
        const d = Math.sqrt(d2), dMin = a.r + b.r, q = k * alpha / Math.max(d, dMin) / d;
        a.ax += dx * q * b.n; a.ay += dy * q * b.n;
        b.ax -= dx * q * a.n; b.ay -= dy * q * a.n;
      }
    }
    for (const n of nodes){
      if (n.fx != null || !n.projeto) continue;
      const g = G_.get(n.projeto);
      n.vx += g.ax; n.vy += g.ay;
    }
  };
  f.initialize = ns => { nodes = ns; };
  return f;
}
/* vista Projetos: cada projeto num círculo próprio. Centro = a média dos docs dele, recalculada a cada passo. Dois
   raios: a parede (Rmax, área ∝ docs do projeto, a densidade dos anéis) só contém — doc sem ligação não foge —, e o
   círculo (R) envolve o que o projeto ocupa de fato (todos os docs, com folga), nunca maior que a parede: projeto
   muito ligado se junta no meio e o círculo acompanha. A parede não depende de R (se dependesse, cortar o passo na
   borda encolheria R, que encolheria a parede, até o projeto virar um ponto). Por passo: (1) círculos sobrepostos se
   afastam (folga CAM_GAP + separação dos projetos), o menor anda mais, como a colisão do d3; (2) a força central puxa
   o projeto inteiro para o meio, e cada doc para o centro do SEU projeto (a mesma força: cada projeto vira um disco do
   Obsidian, e doc solto não fica longe); (3) cada doc anda junto com o seu círculo e não passa da parede */
let PJC = new Map();   // projeto → {x, y, R, Rmax, n, c}: centro e raios no plano da física
function gCirculosCalc(){
  const cnt = new Map();
  for (const n of gVN) if (n.projeto) cnt.set(n.projeto, (cnt.get(n.projeto) || 0) + 1);
  const novo = new Map();
  for (const [p, c] of cnt){ const o = PJC.get(p), Rmax = CAM_K * Math.sqrt(c); novo.set(p, {x: o ? o.x : 0, y: o ? o.y : 0, n: c, c: 0, Rmax, R: o ? Math.min(o.R, Rmax) : Rmax}); }
  PJC = novo;
}
function gForcaCirculos(){
  let nodes = [];
  const f = alpha => {
    if (!gEmProjetos() || !PJC.size) return;
    for (const g of PJC.values()){ g.sx = 0; g.sy = 0; g.c = 0; g.vx = 0; g.vy = 0; }
    for (const n of nodes){ const g = n.projeto && PJC.get(n.projeto); if (g){ g.sx += n.x; g.sy += n.y; g.c++; } }
    const gs = [...PJC.entries()].filter(([, g]) => g.c);
    for (const [, g] of gs){ g.x = g.sx / g.c; g.y = g.sy / g.c; g.d2 = []; }
    for (const n of nodes){ const g = n.projeto && PJC.get(n.projeto); if (g && g.c) g.d2.push((n.x - g.x) ** 2 + (n.y - g.y) ** 2); }
    for (const [, g] of gs){
      g.d2.sort((a, b) => a - b);
      g.R = Math.min(g.Rmax, Math.sqrt(g.d2[g.d2.length - 1]) * 1.04 + 14);
      g.d2 = null;
    }
    const folga = CAM_GAP + GF.sep * 120;
    for (let i = 0; i < gs.length; i++){
      const [na, a] = gs[i];
      for (let j = i + 1; j < gs.length; j++){
        const [nb, b] = gs[j];
        let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        const min = a.R + b.R + folga;
        if (d >= min) continue;
        if (d < 1e-6){ const t = cosHash(na + '|' + nb, 97) * 6.2832; dx = Math.cos(t); dy = Math.sin(t); d = 1; }
        const o = (min - d) / d * 0.5, wa = b.c / (a.c + b.c);
        a.vx += dx * o * wa; a.vy += dy * o * wa;
        b.vx -= dx * o * (1 - wa); b.vy -= dy * o * (1 - wa);
      }
    }
    const s = GF.cent * CEN_K * alpha;
    for (const [, g] of gs){ g.vx -= g.x * s; g.vy -= g.y * s; }
    for (const n of nodes){
      const g = n.projeto && PJC.get(n.projeto);
      if (!g || !g.c || n.fx != null) continue;
      n.vx += g.vx + (g.x - n.x) * s; n.vy += g.vy + (g.y - n.y) * s;
      const cx = g.x + g.vx, cy = g.y + g.vy, px = n.x + n.vx - cx, py = n.y + n.vy - cy, r = Math.hypot(px, py), lim = g.Rmax - 1;
      if (r <= lim) continue;
      n.vx = cx + px / r * lim - n.x; n.vy = cy + py / r * lim - n.y;
    }
  };
  f.initialize = ns => { nodes = ns; };
  return f;
}
/* liga/desliga a força das camadas na simulação (o centro do Obsidian sai: a força radial já segura o disco) */
function gVistaForcas(){
  if (!gSim) return;
  gSim.force('x').strength(gCentroStr()); gSim.force('y').strength(gCentroStr());
  const cam = gEmCamadas(), cir = gEmProjetos();
  gSim.force('cam', cam ? d3.forceRadial(n => n.camR || 0, 0, 0).strength(0.3) : null);
  /* repulsão de alcance curto nas camadas: a de alcance infinito soma a pressão do disco inteiro e empurra cada anel
     contra a borda de fora; na vista livre ela continua sem limite (o disco do Obsidian) */
  gSim.force('charge').distanceMax(cam || cir ? 160 : Infinity);   // projetos: a mesma razão, dentro de cada círculo
  gSim.force('parede', cam ? gParedeCamadas() : null);
  gSim.force('circ', cir ? gForcaCirculos() : null);   // por último: a parede corta o passo depois das outras forças
  if (gUI && gUI.sepRow) gUI.sepRow.hidden = cam;   // nas camadas cada doc tem o raio do seu anel: a separação não vale
}
/* tela de toque sem mouse: um dedo rola a página, dois movem/dão zoom no mapa (mesma media query do CSS) */
const GTOUCH = matchMedia('(hover: none) and (pointer: coarse)').matches;
const PRF = new Intl.NumberFormat('pt-BR', {minimumFractionDigits:4, maximumFractionDigits:4});
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
let G = null, gUI = null, gSim = null, gZoom = null, gCv = null, gCtx = null, gPal = null;
let gW = 0, gH = 0, gDpr = 1, gTf = null, gHover = null, gSel = null, gAutoFit = true, gRun = 0, gHintT = null;
let gVis = [], gBase = [], gVN = [], gVL = [];
let gSelDim = true;   /* seleção apaga o que não é vizinho — até o recorte mudar (aí vira só o anel) */
let gRec = false;     /* recorte ativo com vizinhos: os vizinhos (fora de gBase) saem esmaecidos */
let gDrag = null;     /* nó sendo arrastado: {n, last (px de tela), viz (relacionados que vão junto)} */
const ISO = [];       /* pilha de isolamentos (nó solto no quadrado do canto): o topo manda; "Voltar" desempilha */
/* nós fixados: id → [x, y] no plano da física (estável sob o giro do universo), salvos neste navegador */
const PIN_KEY = 'vault-panel:fixados';
const PIN = (() => {
  try {
    const o = JSON.parse(localStorage.getItem(PIN_KEY) || '{}');
    return new Map(Object.entries(o && typeof o === 'object' ? o : {})
      .filter(([, v]) => Array.isArray(v) && v.length === 2 && v.every(c => typeof c === 'number' && isFinite(c))));
  } catch (e) { return new Map(); }
})();

function gBuild(){
  if (!GR){ G = null; return; }
  const prev = G ? G.byId : null;
  const nodes = GR.nos.map((n, i) => {
    const o = prev ? prev.get(n.id) : null;
    const tk = gTk(n);
    const node = Object.assign({}, n, {i, tk, grp: tk === 'spec_aux' ? 'mem' : (GKIND[n.tipo] || 'mem'), deg: n.grau_in + n.grau_out,
      lab: n.rotulo, _hay: fold(n.rotulo + ' ' + n.id)});
    node.cam = gCamada(node);
    if (o && o.x != null){ node.x = o.x; node.y = o.y; }
    return node;
  });
  const byId = new Map(nodes.map(n => [n.id, n]));
  const adj = nodes.map(() => new Set()), ins = nodes.map(() => []), outs = nodes.map(() => []), links = [];
  for (const e of GR.arestas){
    const a = nodes[e[0]], b = nodes[e[1]];
    if (!a || !b) continue;
    links.push({source:a, target:b, ex: e[2] !== 0});   // ex = ligação que o Obsidian também desenha
    adj[a.i].add(b.i); adj[b.i].add(a.i); outs[a.i].push(b.i); ins[b.i].push(a.i);
  }
  let prMax = 1e-9; nodes.forEach(n => { if (n.pagerank > prMax) prMax = n.pagerank; });
  const prRank = new Map(nodes.slice().sort((a, b) => b.pagerank - a.pagerank).map((n, k) => [n.id, k + 1]));   // posição no ranking
  const byPr = nodes.slice().sort((a, b) => b.pagerank - a.pagerank);
  /* assinatura da ESTRUTURA (ids + arestas): versão nova que só mudou métricas não reaquece a simulação */
  let hs = 2166136261 >>> 0;
  const mix = v => { hs = Math.imul(hs ^ v, 16777619) >>> 0; };
  for (const n of GR.nos){ for (let c = 0; c < n.id.length; c++) mix(n.id.charCodeAt(c)); mix(10); }
  for (const e of GR.arestas){ mix(e[0]); mix(e[1] + 1e6); }
  G = {nodes, links, adj, ins, outs, byId, prMax, prRank, byPr, sig: GR.nos.length + ':' + GR.arestas.length + ':' + hs};
  gSeed(nodes, adj);
  nodes.forEach(n => { n.r = gRadius(n); });
  if (FOCO){ cosDepth(); pcPadraoCache = null; }   // projetos podem ter mudado: refaz as cores padrão
  gHover = null;
  if (gSel && !byId.has(gSel)) gSel = null;
  pinAplicar();
}
/* posição inicial: nó que já existia mantém a sua; novo nasce perto de um vizinho posicionado, senão no setor
   da sua área (o d3-force só acomoda — sem layout pré-calculado no servidor) */
function gSeed(nodes, adj){
  const areas = [...new Set(nodes.map(n => n.area))].sort();
  const R0 = 14 * Math.sqrt(nodes.length);
  const ctr = new Map(areas.map((a, k) => { const t = 2 * Math.PI * k / areas.length; return [a, [Math.cos(t) * R0, Math.sin(t) * R0]]; }));
  let seed = 7;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  for (const n of nodes){
    if (n.x != null) continue;
    let base = null;
    for (const j of adj[n.i]){ const m = nodes[j]; if (m.x != null){ base = [m.x, m.y]; break; } }
    const c = base || ctr.get(n.area), r = (base ? 24 : R0 * 0.35) * Math.sqrt(rnd()), t = 2 * Math.PI * rnd();
    n.x = c[0] + r * Math.cos(t); n.y = c[1] + r * Math.sin(t);
  }
}
function gRadius(n){ return GF.pr ? 2.2 + 24 * Math.sqrt(n.pagerank / G.prMax) : 3 + Math.sqrt(Math.max(1, n.deg)) * 1.35; }
function fmtPr(v){ return PRF.format(v || 0); }
function gIsOrphanAdr(n){ return n.tipo === 'adr' && n.grau_in === 0; }
function gConjIds(k){
  const M = GR.metricas;
  switch (k){
    case 'orfaos': return M.orfaos;
    case 'adrs_nunca_citados': return M.adrs_nunca_citados;
    case 'nao_resolvidas': return [...new Set(M.nao_resolvidas.map(r => r.origem))];
    case 'working': return M.working;
    case 'arquivados': return M.arquivados.ids;
    case 'ilhas': return M.componentes.ilhas.flat().concat(G.nodes.filter(n => n.deg === 0).map(n => n.id));
    case 'hubs': return M.hubs.map(x => x.id);
  }
  return [];
}
/* o nó e os relacionados até `prof` saltos pelas ligações que o mapa desenha (citação só com o interruptor):
   Map índice → distância (0 = o próprio nó) */
function gIsoSet(n, prof){
  prof = prof || 1;
  const viz = new Map();
  for (const l of G.links){
    if (!(GF.cit || l.ex)) continue;
    const a = l.source.i, b = l.target.i;
    if (!viz.has(a)) viz.set(a, []); if (!viz.has(b)) viz.set(b, []);
    viz.get(a).push(b); viz.get(b).push(a);
  }
  const dist = new Map([[n.i, 0]]);
  let fila = [n.i];
  for (let d = 1; d <= prof && fila.length; d++){
    const prox = [];
    for (const i of fila) for (const j of (viz.get(i) || [])) if (!dist.has(j)){ dist.set(j, d); prox.push(j); }
    fila = prox;
  }
  return dist;
}
function gCompute(){
  while (ISO.length && !G.byId.has(ISO[ISO.length - 1])) ISO.pop();   // doc sumiu numa versão nova
  if (ISO.length){       /* isolado: só o nó e os relacionados, por cima de filtros, busca e projetos ocultos;
                            com 2 ou 3 saltos, quem está além do 1º salto sai esmaecido (fora de gBase) */
    const dist = gIsoSet(G.byId.get(ISO[ISO.length - 1]), GF.isoProf);
    const vis = G.nodes.map(n => dist.has(n.i));
    return {vis, base: G.nodes.map(n => dist.has(n.i) && dist.get(n.i) <= 1), recorte: GF.isoProf > 1};
  }
  if (GF.com != null){   /* comunidade escolhida na legenda: só ela */
    const vis = G.nodes.map(n => n.com === GF.com);
    if (vis.some(Boolean)) return {vis, base: vis.slice(), recorte: false};
    GF.com = null;       // sumiu numa versão nova
  }
  const N = G.nodes, conj = GF.conj ? new Set(gConjIds(GF.conj)) : null;
  const words = GF.q ? fold(GF.q).split(/\s+/).filter(Boolean) : [];
  const recorte = !!(GF.tipo || GF.area || conj || words.length);
  const base = N.map(n => (!GF.tipo || n.tk === GF.tipo) && (!GF.area || n.area === GF.area) &&
    (!conj || conj.has(n.id)) && (!words.length || words.every(w => n._hay.includes(w))));
  const vis = base.slice();
  if (recorte && GF.viz) N.forEach((n, i) => { if (base[i]) G.adj[i].forEach(j => { vis[j] = true; }); });
  /* ADR órfão (ninguém cita) só aparece com "Incluir ADRs órfãos" — ou quando é o próprio conjunto escolhido */
  if (!GF.orfaos) N.forEach((n, i) => { if (vis[i] && gIsOrphanAdr(n) && !(conj && conj.has(n.id))) vis[i] = false; });
  if (!GF.anexos) N.forEach((n, i) => { if (n.tipo === 'anexo'){ vis[i] = false; base[i] = false; } });
  /* projetos desligados na legenda do universo: filtro duro (nem como vizinho do recorte) */
  if (PJ_OFF.size) N.forEach((n, i) => { if (PJ_OFF.has(n.projeto)){ vis[i] = false; base[i] = false; } });
  return {vis, base, recorte};
}
/* fit = o recorte mudou (filtro, busca, métrica): enquadra de novo e a seleção deixa de apagar o resto do mapa
   (fica só o anel) — senão o resultado do filtro some sob o foco antigo */
function gApply(alpha, fit){
  if (!G) return;
  const r = gCompute(); gVis = r.vis; gBase = r.base; gRec = r.recorte && GF.viz;
  gVN = G.nodes.filter(n => gVis[n.i]);
  gVL = G.links.filter(l => gVis[l.source.i] && gVis[l.target.i] && (GF.cit || l.ex));   // citação só com o interruptor
  if (FOCO){   /* universo: sem ligação VISÍVEL = órfão → anel em volta do núcleo (como no Obsidian), fora da física;
                 na vista Camadas não há anel de órfãos: cada doc fica no anel da sua camada */
    const lk = new Uint8Array(G.nodes.length), plano = gPlano();
    for (const l of gVL){ lk[l.source.i] = 1; lk[l.target.i] = 1; }
    G.nodes.forEach(n => { n.orf = !plano && !!gVis[n.i] && !lk[n.i]; });   // projetos: o órfão fica no círculo do projeto
    if (gEmCamadas()) gCamadasCalc();
    if (gEmProjetos()) gCirculosCalc();
    cirCoresRender();
  }
  for (const n of G.nodes) n.vd = 0;                  // ligações visíveis por nó (força de cada ligação: linkStr)
  for (const l of gVL){ l.source.vd++; l.target.vd++; }
  if (fit) gSelDim = false;
  if (gSim){
    gSim.nodes(FOCO ? gVN.filter(n => !n.orf) : gVN); gSim.force('link').links(gVL);
    if (fit) gAutoFit = true;
    gKick(alpha);
  }
  gCountRender(); gLegendRender(); gTableRender(); gIsoRender(); gPinRender(); gDraw();
}
function pinSave(){ try { localStorage.setItem(PIN_KEY, JSON.stringify(Object.fromEntries(PIN))); } catch (e) {} }
function pinAplicar(){
  if (!G) return;
  for (const n of G.nodes){ const q = PIN.get(n.id); if (q){ n.fx = n.x = q[0]; n.fy = n.y = q[1]; } }
}
function pinConta(){ let c = 0; if (G) for (const id of PIN.keys()) if (G.byId.has(id)) c++; return c; }
/* fixar/soltar: o anel dos órfãos fica fora da física, então órfão não fixa */
function pinToggle(n){
  if (!n || n.orf) return;
  if (PIN.has(n.id)){ PIN.delete(n.id); n.fx = null; n.fy = null; }
  else { PIN.set(n.id, [n.x, n.y]); n.fx = n.x; n.fy = n.y; }
  pinSave(); gPinRender(); gPanelRender(); gKick(0.08); gDraw();
}
function pinTodos(){
  for (const id of PIN.keys()){ const n = G && G.byId.get(id); if (n){ n.fx = null; n.fy = null; } }
  PIN.clear(); pinSave(); gPinRender(); gPanelRender(); gKick(0.2); gDraw();
}
function gPinRender(){
  if (!gUI || !gUI.pinAll) return;
  const c = pinConta();
  gUI.pinAll.hidden = !c;
  gUI.pinAll.lastChild.textContent = 'Soltar ' + plural(c, 'nó fixado', 'nós fixados');
}
/* pacote de contexto (servidor ao vivo): o doc e os relacionados em markdown, até o limite de tokens */
let CTX_TOK = prefGet('vault-panel:pacote-tokens', 8000, 1000, 64000);
function ctxUrl(id, saltos){
  return '/context.md?' + new URLSearchParams({id:id, saltos:String(saltos || 1), tokens:String(CTX_TOK), citacoes: GF.cit ? '1' : '0'});
}
async function ctxCopiar(id, saltos, out){
  out.textContent = 'Montando o pacote…';
  try {
    const r = await fetch(ctxUrl(id, saltos));
    const t = await r.text();
    if (!r.ok) throw new Error(t.trim() || String(r.status));
    await navigator.clipboard.writeText(t);
    const m = /## Mapa \((\d+) docs, (\d+) com o texto/.exec(t);
    out.textContent = 'Copiado: ' + (m ? m[2] + ' de ' + m[1] + ' docs com o texto' : 'pacote') + ' · ~' + nfmt(Math.ceil(t.length / 4)) + ' tokens';
  } catch (e) { out.textContent = 'Não deu para copiar: ' + e.message; }
}
function gIsoRender(){
  if (!gUI || !gUI.iso) return;
  const id = ISO[ISO.length - 1], n = id && G ? G.byId.get(id) : null;
  gUI.iso.hidden = !n;
  if (!n) return;
  const q = gIsoSet(n, GF.isoProf).size - 1, sx = GF.isoProf > 1 ? ' (até ' + GF.isoProf + ' saltos)' : '';
  gUI.isoBack.title = ISO.length > 1 ? 'Volta ao isolamento anterior' : 'Volta ao mapa inteiro';
  gUI.isoTxt.replaceChildren('Só ', h('strong', null, n.lab), ' e ' + nfmt(q) + (q === 1 ? ' relacionado' : ' relacionados') + sx);
}
function gIsoPush(id){
  if (ISO[ISO.length - 1] === id) return;
  ISO.push(id);
  if (FOCO) COS.n = 0;     // recalcula o centro do universo já no próximo quadro
  gApply(0.5, true); gSelect(id);
  setTimeout(gFit, RM ? 0 : 700);   // enquadra cedo; o fim da simulação enquadra de novo
}
function gIsoBack(){
  if (!ISO.length) return;
  ISO.pop();
  if (FOCO) COS.n = 0;
  gApply(0.4, true);
  if (ISO.length) gSelect(ISO[ISO.length - 1]);
  setTimeout(gFit, RM ? 0 : 700);
}
/* quadrado do canto: '' = some · 'on' = hover num nó (convite) · 'ativo' = arrastando */
function gDropUI(st){
  if (!gUI || !gUI.drop) return;
  const d = gUI.drop;
  d.classList.toggle('on', !!st); d.classList.toggle('ativo', st === 'ativo');
  if (st !== 'ativo') d.classList.remove('alvo');
  gUI.dropTxt.textContent = st === 'ativo' ? 'Solte aqui para ver só este doc e os relacionados' : 'Arraste o nó até aqui para isolá-lo';
}
function gDropOver(src){
  if (!gUI || !gUI.drop || !src) return false;
  const p = src.changedTouches ? src.changedTouches[0] : src;
  if (!p) return false;
  const r = gUI.drop.getBoundingClientRect();
  const on = p.clientX >= r.left && p.clientX <= r.right && p.clientY >= r.top && p.clientY <= r.bottom;
  gUI.drop.classList.toggle('alvo', on);
  return on;
}
/* arrastar: o nó segue o ponteiro e os relacionados vão junto (deslocamento igual); no universo o ponteiro anda
   na tela girada, então o deslocamento volta ao plano da física desfazendo o giro e a perspectiva do nó */
function gDragStart(ev){
  const n = ev.subject;
  gCv.classList.add('drag'); hideTip();
  const viz = new Set();
  if (!n.orf) for (const l of gVL){
    const o = l.source === n ? l.target : l.target === n ? l.source : null;
    if (o && !o.orf && !PIN.has(o.id)) viz.add(o);
  }
  gDrag = {n, last: d3.pointer(ev.sourceEvent, gCv), viz: [...viz]};
  gHover = n;
  if (!n.orf){ n.fx = n.x; n.fy = n.y; }
  if (!ev.active) gSim.alphaTarget(0.25).restart();
  gDropUI('ativo');
}
function gDragMove(ev){
  const d = gDrag;
  if (!d) return;
  const m = d3.pointer(ev.sourceEvent, gCv);
  let dx = (m[0] - d.last[0]) / gTf.k, dy = (m[1] - d.last[1]) / gTf.k;
  d.last = m;
  if (FOCO){
    const th = COS.th || 0, c = Math.cos(th), s = Math.sin(th), f = d.n.sf || 1;
    const wx = (dx * c + dy * s) / f, wy = (-dx * s + dy * c) / f;
    dx = wx; dy = wy;
  }
  if (!d.n.orf){
    d.n.fx += dx; d.n.fy += dy;
    for (const o of d.viz){ o.x += dx; o.y += dy; }
  }
  gDropOver(ev.sourceEvent);
  gDraw();
}
function gDragEnd(ev){
  const d = gDrag;
  gDrag = null;
  gCv.classList.remove('drag');
  if (!ev.active) gSim.alphaTarget(0);
  if (!d) return;
  if (PIN.has(d.n.id) && !d.n.orf){ PIN.set(d.n.id, [d.n.fx, d.n.fy]); pinSave(); }   // fixado: fica onde foi solto
  else { d.n.fx = null; d.n.fy = null; }
  const alvo = gDropOver(ev.sourceEvent);
  gDropUI('');
  if (alvo) gIsoPush(d.n.id);
}
function gKick(alpha){
  if (!gSim || !(alpha > 0)) return;
  if (active === 'grafo'){ gSim.alpha(Math.max(gSim.alpha(), alpha || 0.1)).restart(); }
  else gRun = Math.max(gRun, alpha || 0.1);
}
function gPause(){ if (gSim){ if (gSim.alpha() > gSim.alphaMin()) gRun = Math.max(gRun, gSim.alpha()); gSim.stop(); } hideGHover(); }
function gResume(){
  if (!gUI) return;
  gSize();
  if (gSim && gRun > 0){ gSim.alpha(Math.max(gSim.alpha(), gRun)).restart(); gRun = 0; }
  gDraw();
}
function hideGHover(){ if (gHover){ gHover = null; } if (tipOwner && tipOwner === gCv) hideTip(); }

/* ── canvas: tokens do tema lidos do CSS (e relidos quando o tema muda) ── */
function gReadPal(){
  const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim();
  gPal = {grp:{ctx:v('--c1'), spec:v('--c2'), adr:v('--c3'), mem:v('--c-outros')}, edge:v('--axis'), edgeHi:v('--ink-2'),
          label:v('--ink-2'), surface:v('--surface'), ink:v('--ink'), warn:v('--warn')};
}
function gSize(){
  if (!gUI || !gCv) return;
  const r = gUI.wrap.getBoundingClientRect();
  if (r.width < 10 || r.height < 10) return;      // aba escondida: mantém o tamanho anterior
  gDpr = window.devicePixelRatio || 1;
  gW = r.width; gH = r.height;
  gCv.width = Math.round(gW * gDpr); gCv.height = Math.round(gH * gDpr);
  if (!gTf) gTf = HAS_D3 ? d3.zoomIdentity.translate(gW / 2, gH / 2).scale(0.35) : {x:gW / 2, y:gH / 2, k:0.35};
}
function gDraw(){
  if (FOCO){ cosRequest(); return; }          // página única: o universo desenha no próprio laço
  if (!gUI || !gCtx || !G || !gTf || !gW) return;
  const ctx = gCtx, P = gPal, k = gTf.k;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, gCv.width, gCv.height);
  ctx.setTransform(gDpr * k, 0, 0, gDpr * k, gDpr * gTf.x, gDpr * gTf.y);
  const selN = gSel ? G.byId.get(gSel) : null;
  let focus = gHover || (gSelDim ? selN : null);
  if (focus && !gVis[focus.i]) focus = null;
  const nb = focus ? G.adj[focus.i] : null;
  /* trama de ~16 mil arestas SEMPRE abaixo de 1 px de dispositivo: acima disso (DPR ≥ 1,5 — celular, Windows a
     150%) o Skia sai do caminho rápido de linha fina e cada desenho passa de 120 ms (mapa a 5 fps) */
  ctx.lineWidth = Math.min(0.7, 0.9 / gDpr) / k; ctx.strokeStyle = P.edge; ctx.globalAlpha = focus ? 0.10 : 0.45;
  ctx.beginPath();
  for (const l of gVL){
    if (focus && (l.source === focus || l.target === focus)) continue;
    ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y);
  }
  ctx.stroke();
  if (focus){
    ctx.lineWidth = 1.2 / k; ctx.strokeStyle = P.edgeHi; ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (const l of gVL){
      if (l.source !== focus && l.target !== focus) continue;
      ctx.moveTo(l.source.x, l.source.y); ctx.lineTo(l.target.x, l.target.y);
    }
    ctx.stroke();
  }
  for (const n of gVN){
    const dim = focus && n !== focus && !nb.has(n.i);
    ctx.globalAlpha = dim ? 0.14 : (!focus && gRec && !gBase[n.i]) ? 0.3 : 1;   // vizinho do recorte: esmaecido
    const c = P.grp[n.grp] || P.grp.mem;
    ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, 6.2832);
    if (n.arquivado){      // contorno vazio: arquivado é histórico, não contexto
      ctx.fillStyle = P.surface; ctx.fill();
      ctx.lineWidth = Math.max(1.5 / k, n.r * 0.35); ctx.strokeStyle = c; ctx.stroke();
    } else {
      ctx.fillStyle = c; ctx.fill();
      ctx.lineWidth = 1 / k; ctx.strokeStyle = P.surface; ctx.stroke();   // anel de superfície entre nós que se tocam
    }
    if (n.working){
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 2.5 / k, 0, 6.2832);
      ctx.lineWidth = 2 / k; ctx.strokeStyle = P.warn; ctx.stroke();
    }
    if (PIN.has(n.id)){      // fixado: anel tracejado
      ctx.setLineDash([2 / k, 2 / k]); ctx.beginPath(); ctx.arc(n.x, n.y, n.r + 3.5 / k, 0, 6.2832);
      ctx.lineWidth = 1.2 / k; ctx.strokeStyle = P.ink; ctx.stroke(); ctx.setLineDash([]);
    }
  }
  if (selN && gVis[selN.i]){
    ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(selN.x, selN.y, selN.r + 4.5 / k, 0, 6.2832);
    ctx.lineWidth = 2 / k; ctx.strokeStyle = P.ink; ctx.stroke();
  }
  gLabels(ctx, P, k, focus, nb);
}
/* rótulos em px de tela: aparecem com o zoom (mais centrais antes); com foco, o foco e os vizinhos mais
   centrais. Grade de ocupação: rótulo que encostaria noutro já posto não é desenhado (sem amontoado). */
let gGrid = null, gMeasure = null, gNbCache = {id:null, list:[]};
const LBL_FONT = '500 11px "Google Sans Variable", "Google Sans", system-ui, sans-serif';
function gLabelW(n){
  if (n._w == null){
    if (!gMeasure){ gMeasure = document.createElement('canvas').getContext('2d'); gMeasure.font = LBL_FONT; }
    n._w = gMeasure.measureText(n.lab).width;
  }
  return n._w;
}
function gLabels(ctx, P, k, focus, nb){
  const CW = 6, cols = Math.ceil(gW / CW) + 2, rows = Math.ceil(gH / CW) + 2;
  if (!gGrid || gGrid.length !== cols * rows) gGrid = new Uint8Array(cols * rows); else gGrid.fill(0);
  ctx.setTransform(gDpr, 0, 0, gDpr, 0, 0);
  ctx.font = LBL_FONT; ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  const thr = 1.21;
  const put = (n, alpha, force) => {
    const w = gLabelW(n) + 4, sx = n.x * k + gTf.x, sy = (n.y + n.r) * k + gTf.y + 2;
    const x0 = sx - w / 2, x1 = sx + w / 2, y0 = sy, y1 = sy + 13;
    if (x1 < 0 || x0 > gW || y1 < 0 || y0 > gH) return;
    const c0 = Math.max(0, Math.floor(x0 / CW)), c1 = Math.min(cols - 1, Math.floor(x1 / CW));
    const r0 = Math.max(0, Math.floor(y0 / CW)), r1 = Math.min(rows - 1, Math.floor(y1 / CW));
    if (!force) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (gGrid[r * cols + c]) return;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) gGrid[r * cols + c] = 1;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 3; ctx.strokeStyle = P.surface; ctx.strokeText(n.lab, sx, sy);
    ctx.fillStyle = P.label; ctx.fillText(n.lab, sx, sy);
  };
  if (focus){
    put(focus, 1, true);
    if (gNbCache.id !== focus.id || gNbCache.v !== G){
      gNbCache = {id:focus.id, v:G, list:[...nb].map(j => G.nodes[j]).sort((a, b) => b.pagerank - a.pagerank)};
    }
    for (const m of gNbCache.list) if (gVis[m.i]) put(m, 1, false);
  } else {
    /* opacidade com piso de 0,8 (texto a 0,25–0,5 ficava abaixo de 3:1); com recorte, só os que casaram
       ganham rótulo — os vizinhos esmaecidos aparecem ao passar o mouse */
    for (const n of G.byPr){
      if (!gVis[n.i] || (gRec && !gBase[n.i])) continue;
      const effZ = k + Math.sqrt(Math.max(1, n.deg)) / 9;
      if (effZ < thr) continue;
      put(n, 0.8 + 0.2 * Math.min(1, (effZ - thr) * 2.5), false);
    }
  }
  ctx.globalAlpha = 1;
}
/* nó SOB o ponteiro (o último desenhado, que fica por cima); só se nenhum contém o ponto, o mais próximo num
   raio de 18 px de tela (alvo de toque maior que o nó) */
function gPick(ev){
  if (FOCO) return cosPick(ev);
  if (!gSim || !gTf) return null;
  const src = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev;
  if (!src) return null;
  const p = gTf.invert(d3.pointer(src, gCv)), px = p[0], py = p[1], tol = 2 / gTf.k;
  if (!isFinite(px) || !isFinite(py)) return null;
  for (let j = gVN.length - 1; j >= 0; j--){
    const n = gVN[j], dx = n.x - px, dy = n.y - py, r = n.r + tol;
    if (dx * dx + dy * dy <= r * r) return n;
  }
  return gSim.find(px, py, 18 / gTf.k) || null;
}
function gTipFor(ev, n){
  showTip(ev, n.lab, [
    {v: kindL(n), l: '· área ' + n.area + (n.working ? ' · em construção' : '') + (n.arquivado ? ' · arquivado' : '')},
    {v: n.grau_in, l: 'citado por (in)'},
    {v: n.grau_out, l: 'aponta para (out)'},
    {v: fmtPr(n.pagerank), l: 'PageRank · #' + nfmt(G.prRank.get(n.id)) + ' de ' + nfmt(G.nodes.length)}
  ]);
}
function gCanvasInit(){
  gCv = gUI.canvas; gCtx = gCv.getContext('2d');
  gReadPal();
  gSize();
  if (!HAS_D3) return;
  gSim = d3.forceSimulation([])
    .force('link', d3.forceLink([]).distance(GF.ld).strength(linkStr))
    .force('charge', d3.forceManyBody().strength(-GF.rep * REP_K).theta(0.9))   // sem alcance máximo: o grupo grande abre em disco, como no Obsidian
    .force('x', d3.forceX(0).strength(gCentroStr())).force('y', d3.forceY(0).strength(gCentroStr()))
    .force('projetos', gForcaProjetos())
    .velocityDecay(0.55).alphaDecay(0.028)
    .on('tick', gDraw)
    .on('end', () => { if (gAutoFit){ gAutoFit = false; gFit(); } });
  gVistaForcas();
  gSim.stop();
  gZoom = d3.zoom().scaleExtent([0.05, 8])
    /* rolagem sozinha continua rolando a página; Ctrl/⌘ + rolagem ou pinça dão zoom. No toque (GTOUCH), um dedo
       é da página — o gesto do mapa só começa com dois dedos */
    .filter(ev => ev.type === 'wheel' ? (FOCO || ev.ctrlKey || ev.metaKey)
      : ev.type.slice(0, 5) === 'touch' ? (!GTOUCH || ev.touches.length >= 2)
      : (!ev.button && !gPick(ev)))
    .on('zoom', ev => { gTf = ev.transform; if (ev.sourceEvent) gAutoFit = false; gDraw(); });
  const drag = d3.drag().container(gCv)      /* também no universo: o giro para enquanto arrasta (cosFrame) */
    .filter(ev => ev.type.slice(0, 5) === 'touch' ? !GTOUCH : (!ev.ctrlKey && !ev.button))
    .subject(ev => gPick(ev.sourceEvent || ev))
    .on('start', gDragStart).on('drag', gDragMove).on('end', gDragEnd);
  d3.select(gCv).call(drag).call(gZoom).on('dblclick.zoom', null);
  /* o d3-drag grava touch-action:none inline; no toque a página precisa receber o gesto de um dedo */
  if (GTOUCH) gCv.style.touchAction = 'pan-x pan-y';
  d3.select(gCv).call(gZoom.transform, gTf);
  gCv.addEventListener('pointermove', ev => {
    if (gCv.classList.contains('drag')) return;
    const n = gPick(ev);
    if (n !== gHover){ gHover = n; gCv.classList.toggle('hit', !!n); gDropUI(n && !GTOUCH ? 'on' : ''); gDraw(); }
    if (n) gTipFor(ev, n); else if (tipOwner === gCv) hideTip();
  });
  gCv.addEventListener('pointerleave', ev => { if (gDrag) return; if (gHover){ gHover = null; gCv.classList.remove('hit'); gDropUI(''); gDraw(); } leaveTip(ev); });
  gCv.addEventListener('click', ev => { const n = gPick(ev); gSelect(n ? n.id : null); });
  gCv.addEventListener('dblclick', ev => { const n = gPick(ev); if (n) pinToggle(n); });   // duplo clique fixa/solta
  gCv.addEventListener('wheel', ev => { if (!FOCO && !(ev.ctrlKey || ev.metaKey)) gHint(); }, {passive:true});
  if (GTOUCH) gCv.addEventListener('touchmove', ev => { if (ev.touches.length === 1) gHint(); }, {passive:true});
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (active === 'grafo'){ gSize(); gDraw(); } }).observe(gUI.wrap);
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { gReadPal(); gDraw(); });
  new MutationObserver(() => { gReadPal(); gDraw(); }).observe(document.documentElement, {attributes:true, attributeFilter:['data-theme']});
}
function gHint(){
  gUI.hint.classList.add('show'); clearTimeout(gHintT);
  gHintT = setTimeout(() => gUI.hint.classList.remove('show'), 1400);
}
function gZoomBy(f){ if (gZoom) d3.select(gCv).transition().duration(RM ? 0 : 200).call(gZoom.scaleBy, f); }
function gFit(){
  if (FOCO){ cosFit(); return; }
  if (!gZoom || !gVN.length || !gW) return;
  const q = (arr, p) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(p * (arr.length - 1))))];
  const xs = gVN.map(n => n.x).sort((a, b) => a - b), ys = gVN.map(n => n.y).sort((a, b) => a - b);
  const x0 = q(xs, 0.01), x1 = q(xs, 0.99), y0 = q(ys, 0.01), y1 = q(ys, 0.99);   // ignora os poucos nós arremessados longe
  const pad = 40, w = Math.max(40, x1 - x0), hh = Math.max(40, y1 - y0);
  const k = Math.max(0.05, Math.min(2, Math.min((gW - 2 * pad) / w, (gH - 2 * pad) / hh)));
  const t = d3.zoomIdentity.translate(gW / 2 - (x0 + x1) / 2 * k, gH / 2 - (y0 + y1) / 2 * k).scale(k);
  d3.select(gCv).transition().duration(RM ? 0 : 400).call(gZoom.transform, t);
}
function gCenter(n){
  if (FOCO){ cosCenter(n); return; }
  if (!gZoom || n.x == null || !gW) return;
  gAutoFit = false;
  const k = Math.max(gTf.k, 0.9);
  const t = d3.zoomIdentity.translate(gW / 2 - n.x * k, gH / 2 - n.y * k).scale(k);
  d3.select(gCv).transition().duration(RM ? 0 : 450).call(gZoom.transform, t);
}
/* seleção: painel de detalhe + foco no mapa; opt.center = veio de uma lista (centraliza e rola até o mapa) */
function gSelect(id, opt){
  gSel = id && G && G.byId.has(id) ? id : null;
  gSelDim = true;
  gPanelRender();
  if (opt && opt.center && gSel){
    const n = G.byId.get(gSel);
    if (gVis[n.i]) gCenter(n);
    if (opt.scroll && gUI) gUI.card.scrollIntoView({block:'start', behavior: RM ? 'auto' : 'smooth'});
  }
  gDraw();
}
function gShowNode(id){ gSelect(id, {center:true, scroll:true}); }
function gClearFilters(){
  GF.q = ''; GF.tipo = ''; GF.area = ''; GF.conj = '';
  gUI.q.value = ''; gUI.tipo.value = ''; gUI.area.value = '';
  gKpisRender(); gConjRender(); gApply(0.3, true);
}
function nodeBtn(id, extra){
  const n = G.byId.get(id);
  const lab = n ? n.lab : id;
  return h('button', {type:'button', class:'link', title:id, onclick: () => gShowNode(id)}, lab, extra || null);
}
function grpSwatch(n){
  const c = GR && GR.universo ? cosCor(n) : (GGROUPS.find(x => x.k === n.grp) || GGROUPS[3]).c;   // no universo: a cor da estrela
  return h('span', {class:'sw round' + (n.arquivado ? ' hollowk' : ''), style: n.arquivado ? 'border-color:' + c : 'background:' + c});
}

/* ── painel de detalhe do nó ── */
function gPanelRender(){
  if (!gUI) return;
  const host = gUI.panel, keep = host.scrollTop;
  host.replaceChildren();
  const n = gSel && G ? G.byId.get(gSel) : null;
  if (FOCO) host.hidden = !n;
  if (!n){
    host.appendChild(h('h3', null, 'Detalhe'));
    host.appendChild(h('p', {class:'empty'}, 'Clique num nó do mapa, ou num doc das listas, para ver caminho, grau e vizinhos.'));
    host.appendChild(h('ul', {class:'hints'}, GTOUCH ? [
      h('li', null, 'Toque num nó para ver o detalhe e destacar os vizinhos.'),
      h('li', null, 'Um dedo rola a página; dois dedos movem o mapa e a pinça dá zoom.'),
      h('li', null, '"+", "−" e "Enquadrar" também navegam; "Ver como tabela" lista os nós.')
    ] : [
      h('li', null, 'Passe o mouse para destacar os vizinhos.'),
      h('li', null, 'Arraste um nó para movê-lo; arraste o fundo para navegar.'),
      h('li', null, 'Ctrl + rolagem (ou pinça) para zoom; "Enquadrar" mostra tudo.'),
      h('li', null, 'Enter na busca seleciona o doc mais central que casar.')]));
    return;
  }
  host.appendChild(h('div', {class:'gp-head'}, h('h3', null, n.lab),
    h('button', {type:'button', class:'btn ic', 'aria-label':'Fechar detalhe', onclick: () => gSelect(null)}, ico('x'))));
  host.appendChild(h('div', {class:'slug', style:'margin-top:var(--spacing-2xs)'}, n.id));
  host.appendChild(h('div', {class:'stline'}, h('span', {class:'badge'}, grpSwatch(n), kindL(n)),
    h('span', {class:'badge'}, 'área ' + n.area),
    n.working ? h('span', {class:'badge'}, h('span', {class:'sw round ringk'}), 'em construção') : null,
    n.arquivado ? h('span', {class:'badge'}, 'arquivado') : null,
    n.com != null && n.com >= 0 ? h('button', {type:'button', class:'badge', title:'Mostrar só esta comunidade', onclick: () => comIsolar(n.com)},
      h('span', {class:'sw round', style:'background:' + comCor(n.com)}), 'comunidade ' + comNome(n.com)) : null,
    n.pc >= 0.6 && n.deg >= 8 ? h('button', {type:'button', class:'badge', 'data-k':'metodo-ponte-selo', title:'Coeficiente de participação ' + String(n.pc).replace('.', ',') +
      ': as ligações se espalham por várias comunidades. Clique para ver como é calculado', onclick: e => abrirMetodo('pontes', e.currentTarget)}, 'ponte') : null));
  host.appendChild(h('div', {class:'facts'},
    h('div', null, h('span', null, 'Citado por (in)'), nfmt(n.grau_in)),
    h('div', null, h('span', null, 'Aponta para (out)'), nfmt(n.grau_out)),
    h('div', null, h('span', null, 'PageRank'), fmtPr(n.pagerank) + ' · #' + nfmt(G.prRank.get(n.id)) + ' de ' + nfmt(G.nodes.length))));
  const slug = nodeSpecSlug(n);
  const acts = h('div', {class:'acts'}, obsLink(n.id, n.lab, true),
    slug && SPEC.has(slug) ? h('button', {type:'button', class:'btn', onclick: e => openSpec(slug, e.currentTarget)}, 'Ver andamento da spec') : null,
    gVis[n.i] ? h('button', {type:'button', class:'btn', onclick: () => gCenter(n)}, 'Centralizar') : null,
    gVis[n.i] && !n.orf ? h('button', {type:'button', class:'btn', 'aria-pressed':String(PIN.has(n.id)),
      title: PIN.has(n.id) ? 'Devolve o nó à física' : 'Prende o nó onde está (também por duplo clique)', onclick: () => pinToggle(n)},
      PIN.has(n.id) ? 'Soltar posição' : 'Fixar posição') : null);
  if (acts.childNodes.length) host.appendChild(acts);
  if (LIVE && n.tipo !== 'anexo'){
    const out = h('p', {class:'caption ctxout', 'aria-live':'polite'});
    const tok = selectEl('Limite de tokens do pacote', [2000, 4000, 8000, 16000, 32000].map(v => ({v:String(v), l:'até ' + nfmt(v / 1000) + ' mil tokens'})),
      String(CTX_TOK), v => { CTX_TOK = +v; prefSet('vault-panel:pacote-tokens', CTX_TOK); });
    host.appendChild(h('div', {class:'gp-sec'}, 'Pacote de contexto'));
    host.appendChild(h('p', {class:'caption'}, 'Este doc e os relacionados em markdown, com os caminhos, para colar num agente.'));
    host.appendChild(h('div', {class:'acts ctxacts'}, tok,
      h('button', {type:'button', class:'btn', onclick: () => ctxCopiar(n.id, 1, out)}, 'Copiar'),
      h('a', {class:'btn', href: ctxUrl(n.id, 1), target:'_blank', rel:'noopener', onclick: e => { e.currentTarget.href = ctxUrl(n.id, 1); }}, 'Abrir')));
    host.appendChild(out);
  }
  if (n.id.indexOf('memoria/') === 0)
    host.appendChild(h('p', {class:'caption'}, 'Memória do agente (fora do vault): ' + (GR.memoria_dir || '~/.claude/…/memory') + '.'));
  if (!gVis[n.i])
    host.appendChild(h('div', {class:'gp-out'}, 'Fora do recorte atual do mapa. ',
      h('button', {type:'button', class:'btn', onclick: () => { if (n.projeto && PJ_OFF.has(n.projeto)) pjToggle(n.projeto, true); gClearFilters(); if (gIsOrphanAdr(n) && !GF.orfaos){ GF.orfaos = true; gUI.orfBox.checked = true; gApply(0.3); } gSelect(n.id, {center:true}); }}, 'Mostrar no mapa')));
  const lista = (titulo, idxs) => {
    host.appendChild(h('div', {class:'gp-sec'}, titulo + ' (' + nfmt(idxs.length) + ')'));
    if (!idxs.length){ host.appendChild(h('p', {class:'empty', style:'margin:var(--spacing-xs) 0'}, 'nenhum')); return; }
    const ord = idxs.map(j => G.nodes[j]).sort((a, b) => b.pagerank - a.pagerank);
    const ul = h('ul', {class:'nlist'});
    const put = arr => arr.forEach(m => ul.appendChild(h('li', null, grpSwatch(m),
      h('button', {type:'button', class:'link', title:m.id, onclick: () => gSelect(m.id, {center:true})}, m.lab),
      h('span', {class:'m'}, kindL(m)))));
    put(ord.slice(0, 40));
    host.appendChild(ul);
    if (ord.length > 40){
      const more = h('button', {type:'button', class:'btn', style:'margin-top:var(--spacing-sm)', onclick: () => { put(ord.slice(40)); more.remove(); }}, 'Mostrar todos (' + nfmt(ord.length) + ')');
      host.appendChild(more);
    }
  };
  lista('Citado por', G.ins[n.i]);
  lista('Aponta para', G.outs[n.i]);
  host.scrollTop = keep;
}

/* ── cartões de métrica (clicáveis: recortam o mapa e listam) ── */
function gTiles(){
  const M = GR.metricas, C = M.componentes;
  const fora = Math.max(0, G.nodes.length - (C.maior || 0));
  const topHub = M.hubs.length ? G.byId.get(M.hubs[0].id) : null;
  return [
    {k:'orfaos', l:'Contexto órfão', v:M.orfaos.length, t:'Docs de contexto que nenhum outro doc aponta (fora o _INDEX)'},
    {k:'adrs_nunca_citados', l:'ADRs nunca citados', v:M.adrs_nunca_citados.length, t:'Nenhum doc cita o ADR, nem por número'},
    {k:'nao_resolvidas', l:'Referências não resolvidas', v:M.nao_resolvidas.length, t:'Links e caminhos que não viram doc do vault; o mapa mostra as origens'},
    {k:'working', l:'Em construção', v:M.working.length, mark:h('span', {class:'sw round ringk'}), t:'status: working ou "EM CONSTRUÇÃO" no começo do doc'},
    {k:'arquivados', l:'Arquivados', v:M.arquivados.total, mark:h('span', {class:'sw round hollowk'}), t:'status: arquivado — histórico, não contexto'},
    {k:'ilhas', l:'Componentes', v:C.total, sub:nfmt(fora) + ' fora do principal', lt:'Fora do componente principal', t:'Grupos sem caminho entre si; o mapa mostra quem está fora do componente principal'},
    {k:'hubs', l:'Maior hub (ligações)', v:topHub ? topHub.deg : 0, sub: topHub ? topHub.lab : '', lt:'Hubs — os ' + M.hubs.length + ' docs de contexto de maior grau', t:'Os 30 docs de contexto de maior grau (candidatos a quebrar se crescerem)'}
  ];
}
function gKpisRender(){
  const foco = gUI.kpis.contains(document.activeElement) ? document.activeElement.dataset.k : null;
  gUI.kpis.replaceChildren(...gTiles().map(t => h('button', {type:'button', class:'kpi', 'data-k':t.k,
      'aria-pressed':String(GF.conj === t.k), title:t.t, onclick: () => gSetConj(GF.conj === t.k ? '' : t.k)},
    h('span', {class:'lbl'}, t.mark || null, t.l), h('span', {class:'val'}, nfmt(t.v)), t.sub ? h('span', {class:'sub'}, t.sub) : null)));
  if (foco){ const b = gUI.kpis.querySelector('[data-k="' + foco + '"]'); if (b) b.focus({preventScroll:true}); }
}
function gSetConj(k){
  GF.conj = k; GF.todosC = false;
  gUI.kpis.querySelectorAll('.kpi').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.k === k)));
  gConjRender(); gApply(0.3, true);
}
function docCell(id){
  const n = G.byId.get(id);
  return h('td', {class:'t'}, n ? grpSwatch(n) : null, ' ', nodeBtn(id), ' ', obsLink(id, n ? n.lab : id),
    h('div', {class:'slug'}, id));
}
/* lista longa: 300 linhas e "Mostrar todos" (a escolha fica em GF[flag] e sobrevive a dados novos) */
function limited(host, rows, LIM, flag, mkTable){
  const all = GF[flag];
  host.appendChild(mkTable(all ? rows : rows.slice(0, LIM)));
  if (rows.length > LIM && !all)
    host.appendChild(h('button', {type:'button', class:'btn', style:'margin-top:var(--spacing-sm)', onclick: () => { GF[flag] = true; limitedRedraw(flag); }}, 'Mostrar todos (' + nfmt(rows.length) + ')'));
}
function limitedRedraw(flag){ if (flag === 'todosT') gTableRender(); else if (flag === 'todosR') gRefsRender(); else gConjRender(); }
function docTable(ids, cols){
  const t = h('table', {class:'rows'});
  t.appendChild(h('thead', null, h('tr', null, h('th', {scope:'col'}, 'Doc'), cols.map(c => h('th', {scope:'col', class: c.txt ? null : 'num'}, c.l)))));
  const tb = h('tbody');
  ids.forEach(id => { const n = G.byId.get(id); tb.appendChild(h('tr', null, docCell(id), cols.map(c => h('td', {class: c.txt ? null : 'num'}, n ? c.f(n) : '—')))); });
  t.appendChild(tb);
  return h('div', {class:'scroll-x'}, t);
}
const COL_IN = {l:'In', f:n => nfmt(n.grau_in)}, COL_OUT = {l:'Out', f:n => nfmt(n.grau_out)};
const COL_PR = {l:'PageRank', f:n => fmtPr(n.pagerank)}, COL_TIPO = {l:'Tipo', txt:true, f:n => kindL(n)};
const COL_GRAU = {l:'Grau', f:n => nfmt(n.deg)};
function gConjRender(){
  const c = gUI.conjCard;
  c.replaceChildren();
  if (!GF.conj){ c.hidden = true; return; }
  c.hidden = false;
  const t = gTiles().find(x => x.k === GF.conj);
  const ids = gConjIds(GF.conj);
  c.appendChild(h('div', {class:'chart-head'}, h('div', null, h('h2', null, t.lt || t.l), h('div', {class:'sub'}, t.t + ' · ' + plural(ids.length, 'doc', 'docs') + ' no recorte do mapa')),
    h('button', {type:'button', class:'btn', onclick: () => gSetConj('')}, 'Limpar recorte')));
  const body = h('div');
  c.appendChild(body);
  if (!ids.length){ body.appendChild(h('p', {class:'empty'}, 'Nenhum doc nesta métrica.')); return; }
  if (GF.conj === 'nao_resolvidas'){
    body.appendChild(h('p', {class:'caption'}, 'O mapa mostra as ' + plural(ids.length, 'origem', 'origens') + '; a lista origem → alvo está em "Referências não resolvidas", abaixo. ',
      h('button', {type:'button', class:'btn', onclick: () => gUI.refCard.scrollIntoView({block:'start', behavior: RM ? 'auto' : 'smooth'})}, 'Ir para a lista')));
    return;
  }
  if (GF.conj === 'ilhas'){
    const M = GR.metricas;
    M.componentes.ilhas.forEach((isl, i) => { body.appendChild(h('div', {class:'isl'}, 'Ilha ' + (i + 1) + ' · ' + plural(isl.length, 'doc', 'docs'))); body.appendChild(docTable(isl, [COL_TIPO, COL_IN, COL_OUT])); });
    const iso = G.nodes.filter(n => n.deg === 0).map(n => n.id);
    if (iso.length){ body.appendChild(h('div', {class:'isl'}, 'Isolados (nenhum link, nem de ida nem de volta) · ' + nfmt(iso.length))); body.appendChild(docTable(iso, [COL_TIPO])); }
    return;
  }
  const cols = GF.conj === 'hubs' ? [COL_GRAU, COL_IN, COL_OUT, COL_PR] : [COL_TIPO, COL_IN, COL_OUT, COL_PR];
  limited(body, ids, 300, 'todosC', rows => docTable(rows, cols));
}

/* ── referências não resolvidas (origem → alvo), com filtro próprio ── */
function gRefsRender(){
  if (!gUI) return;
  const all = GR.metricas.nao_resolvidas;
  const words = GF.rq ? fold(GF.rq).split(/\s+/).filter(Boolean) : [];
  const rows = words.length ? all.filter(r => { const hay = fold(r.origem + ' ' + r.alvo); return words.every(w => hay.includes(w)); }) : all;
  gUI.refCount.textContent = nfmt(rows.length) + ' de ' + nfmt(all.length);
  const host = gUI.refBody;
  host.replaceChildren();
  if (!rows.length){ host.appendChild(h('p', {class:'empty'}, all.length ? 'Nenhuma referência com esse filtro.' : 'Nenhuma referência não resolvida.')); return; }
  limited(host, rows, 100, 'todosR', list => {
    const t = h('table', {class:'rows'});
    t.appendChild(h('thead', null, h('tr', null, h('th', {scope:'col'}, 'Origem'), h('th', {scope:'col'}, 'Alvo não resolvido'))));
    const tb = h('tbody');
    list.forEach(r => tb.appendChild(h('tr', null, docCell(r.origem), h('td', {class:'t'}, h('code', {class:'alvo'}, r.alvo)))));
    t.appendChild(tb);
    return h('div', {class:'scroll-x'}, t);
  });
}

/* ── tabela do mapa (gêmea acessível do canvas): nós visíveis por PageRank ── */
function gTableRender(){
  if (!gUI || gUI.table.hidden) return;
  const ids = gVN.slice().sort((a, b) => b.pagerank - a.pagerank).map(n => n.id);
  gUI.table.replaceChildren();
  if (!ids.length){ gUI.table.appendChild(h('p', {class:'empty'}, 'Nenhum nó no recorte.')); return; }
  limited(gUI.table, ids, 100, 'todosT', rows => docTable(rows, [COL_TIPO, {l:'Área', txt:true, f:n => n.area}, COL_IN, COL_OUT, COL_PR]));
}
function gCountRender(){
  if (!gUI) return;
  const arestas = plural(gVL.length, 'aresta', 'arestas');
  if (gRec){      // o que casou × vizinhos trazidos por "Incluir vizinhos do recorte"
    const achados = gVN.reduce((c, n) => c + (gBase[n.i] ? 1 : 0), 0);
    gUI.count.textContent = nfmt(achados) + (achados === 1 ? ' encontrado' : ' encontrados') + ' + ' + plural(gVN.length - achados, 'vizinho', 'vizinhos') +
      ' · de ' + plural(G.nodes.length, 'nó', 'nós') + ' · ' + arestas;
  } else gUI.count.textContent = nfmt(gVN.length) + ' de ' + plural(G.nodes.length, 'nó', 'nós') + ' · ' + arestas;
}
/* legenda do universo, no painel lateral: uma linha por projeto — olho (mostra/oculta), bolinha (a cor do projeto,
   clique para trocar), nome e quantas estrelas ele põe no mapa (o ADR que ninguém cita fica fora, como no mapa) */
/* seções da lateral (Projetos, Comunidades, Pontes): colapsáveis e sempre fechadas quando a página monta; o que a
   pessoa abre fica aberto nesta visita (a legenda é redesenhada a cada mudança e não pode fechar sozinha) */
const LG_ABERTA = new Set();
function lgSecao(id, titulo, cnt, acts){
  const aberta = LG_ABERTA.has(id), cid = 'lg-' + id;
  const corpo = h('div', {class:'lgcorpo', id:cid, hidden: !aberta || null});
  const sec = h('section', {class:'lgsec' + (aberta ? ' aberta' : ''), 'aria-label':titulo});
  const bt = h('button', {type:'button', class:'lgtoggle', 'aria-expanded':String(aberta), 'aria-controls':cid, 'data-f':'s:' + id,
    onclick: () => {
      const on = !LG_ABERTA.has(id);
      if (on) LG_ABERTA.add(id); else LG_ABERTA.delete(id);
      corpo.hidden = !on; sec.classList.toggle('aberta', on); bt.setAttribute('aria-expanded', String(on));
    }}, ico('chevron-down'), titulo, cnt != null ? h('span', {class:'cnt'}, cnt) : null);
  sec.append(h('div', {class:'lghead'}, h('h2', null, bt), acts || null), corpo);
  return {sec, corpo};
}
function cosLegend(){
  if (!fUI || !fUI.leg || !G) return;
  const L = fUI.leg, FL = gUI && gUI.filt, ae = document.activeElement;
  const fk = (L.contains(ae) || (FL && FL.contains(ae))) ? (ae.dataset.f || null) : null;      // foco sobrevive ao redesenho
  L.replaceChildren();
  const cp = new Map();
  G.nodes.forEach(n => { if (n.projeto && (GF.orfaos || !gIsOrphanAdr(n)) && (GF.anexos || n.tipo !== 'anexo')) cp.set(n.projeto, (cp.get(n.projeto) || 0) + 1); });
  fUI.sub.textContent = plural(gVN.length, 'estrela', 'estrelas') + ' no mapa · ' + plural(gVL.length, 'ligação', 'ligações');
  const pj = pjLista(), pOff = pj.filter(x => PJ_OFF.has(x.p)).length;
  const sP = lgSecao('projetos', 'Projetos', nfmt(pj.length - pOff) + ' de ' + nfmt(pj.length),
    h('span', {class:'lgacts'},
      pOff ? h('button', {type:'button', class:'btn', 'data-f':'p-todos', onclick: pjTodos}, 'Mostrar todos') : null,
      Object.keys(PC).length ? h('button', {type:'button', class:'btn', 'data-f':'c-padrao', title:'Volta às cores padrão de todos os projetos',
        onclick: pcRestaurar}, ico('rotate-ccw'), 'Cores padrão') : null));
  const sec = sP.corpo;
  pj.forEach(x => {
    const on = !PJ_OFF.has(x.p), nome = pjNome(x.p);
    const row = h('div', {class:'lgrow' + (on ? '' : ' off'),
        onclick: e => { if (e.target === row || e.target.closest('.lgn, b')) pjToggle(x.p, !on); }},   // clicar no nome também alterna
      h('button', {type:'button', class:'lgeye', 'data-f':'p:' + x.p, 'aria-pressed':String(on), 'aria-label':'Mostrar ' + nome + ' no mapa',
        title: on ? 'Ocultar do mapa' : 'Mostrar no mapa', onclick: () => pjToggle(x.p, !on)}, ico(on ? 'eye' : 'eye-off')),
      h('input', {type:'color', class:'lgcor', value:pjCor(x.p), 'data-f':'c:' + x.p, title:'Trocar a cor', 'aria-label':'Cor de ' + nome,
        oninput: e => pcTrocar(x.p, e.target.value), onchange: () => gLegendRender()}),
      h('span', {class:'lgn'}, nome), h('b', null, nfmt(cp.get(x.p) || 0)));
    sec.appendChild(row);
  });
  sec.appendChild(h('div', {class:'lgkey'}, h('span', null, h('span', {class:'sw round ringk'}), 'em construção'),
    h('span', null, h('span', {class:'sw round hollowk'}), 'arquivado (estrela apagada)'),
    h('span', {title:'Duplo clique numa estrela fixa ou solta a posição'}, h('span', {class:'sw round pink'}), 'fixado (duplo clique)')));
  /* órfãos: o que o Obsidian mostra e o mapa pode esconder — mesmo olho dos projetos */
  let nAnexo = 0, nOrf = 0;
  G.nodes.forEach(n => { if (PJ_OFF.has(n.projeto)) return; if (n.tipo === 'anexo') nAnexo++; else if (gIsOrphanAdr(n)) nOrf++; });
  const tg = (f, on, nome, n, title, set, cor) => {
    const row = h('div', {class:'lgrow' + (on ? '' : ' off'), title:title,
        onclick: e => { if (e.target === row || e.target.closest('.lgn, b')) set(!on); }},
      h('button', {type:'button', class:'lgeye', 'data-f':f, 'aria-pressed':String(on), 'aria-label':'Mostrar ' + nome.toLowerCase() + ' no mapa',
        onclick: () => set(!on)}, ico(on ? 'eye' : 'eye-off')),
      cor || null, h('span', {class:'lgn'}, nome), h('b', null, nfmt(n)));
    return row;
  };
  const sec2 = h('section', {class:'gfsec', 'aria-label':'Filtros'}, h('h3', null, 'Filtros'));   // vai para o painel de configurações
  if (nAnexo || GF.anexos) sec2.appendChild(tg('o:anexos', GF.anexos, 'Anexos (imagens, PDFs)', nAnexo,
    'Imagens, PDFs, áudio e vídeo do vault (fora os "Arquivos excluídos" do Obsidian); o que ninguém cita fica solto',
    on => { GF.anexos = on; prefSet('vault-panel:anexos', on ? 1 : 0); gApply(0.3, true); }, corAnexo()));
  sec2.appendChild(tg('o:adrs', GF.orfaos, 'ADRs que ninguém cita', nOrf, 'ADR sem nenhum doc apontando para ele',
    on => { GF.orfaos = on; prefSet('vault-panel:adrs-orfaos', on ? 1 : 0); if (gUI && gUI.orfBox) gUI.orfBox.checked = on; gApply(0.3, true); }));
  let nCit = 0;
  for (const l of G.links) if (!l.ex && !PJ_OFF.has(l.source.projeto) && !PJ_OFF.has(l.target.projeto)) nCit++;
  sec2.appendChild(tg('o:cit', GF.cit, 'Citações (ADR-NNN, caminhos em crase)', nCit,
    'Ligações que o Obsidian não desenha: "ADR-1234" no texto, caminho entre crases e os índices de memória. Desligadas, o mapa fica como o do Obsidian',
    on => { GF.cit = on; prefSet('vault-panel:citacoes', on ? 1 : 0); gApply(0.8, true); }));
  L.append(sP.sec);
  const M = GR.metricas;
  if (M.comunidades && M.comunidades.length){
    const sC = lgSecao('comunidades', 'Comunidades', nfmt(M.comunidades.length),
      h('span', {class:'lgacts'}, seg('Cor por', [{v:'projeto', l:'Projeto'}, {v:'comunidade', l:'Comunidade'}], GF.cor, corPor)));
    const sc = sC.corpo;
    sc.appendChild(h('p', {class:'lgnota'}, 'Grupos que o grafo forma sozinho pelas ligações (Louvain). Clique numa para ver só ela. ', metodoLink('comunidades')));
    M.comunidades.slice(0, 12).forEach(x => {
      const on = GF.com === x.id;
      sc.appendChild(h('button', {type:'button', class:'lgrow lgcom', 'data-f':'k:' + x.id, 'aria-pressed':String(on),
          title: on ? 'Volta ao mapa inteiro' : 'Mostrar só esta comunidade', onclick: () => comIsolar(x.id)},
        h('span', {class:'sw round', style:'background:' + comCor(x.id)}), h('span', {class:'lgn'}, comNome(x.id)), h('b', null, nfmt(x.n))));
    });
    if (GF.com != null) sc.appendChild(h('button', {type:'button', class:'btn lgvolta', 'data-f':'k-todas', onclick: () => comIsolar(GF.com)},
      ico('arrow-left'), 'Mapa inteiro'));
    L.append(sC.sec);
  }
  if (M.pontes && M.pontes.length){
    const sPo = lgSecao('pontes', 'Pontes', null, null), sp = sPo.corpo;
    sp.appendChild(h('p', {class:'lgnota'}, 'Docs cujas ligações se espalham por mais comunidades: costuram assuntos. ', metodoLink('pontes')));
    M.pontes.slice(0, 8).forEach(x => {
      const n = G.byId.get(x.id);
      if (!n) return;
      sp.appendChild(h('button', {type:'button', class:'lgrow lgcom', 'data-f':'b:' + x.id, title:n.id, onclick: () => gRevelar(n)},
        grpSwatch(n), h('span', {class:'lgn'}, n.lab), h('b', {title:'comunidades diferentes entre os vizinhos'}, nfmt(x.comunidades))));
    });
    L.append(sPo.sec);
  }
  if (FL) FL.replaceChildren(sec2);
  if (fk){
    const pool = [...L.querySelectorAll('[data-f]')].concat(FL ? [...FL.querySelectorAll('[data-f]')] : []);
    const el = pool.find(x => x.dataset.f === fk) || L.querySelector('.lgeye');
    if (el) el.focus({preventScroll:true});
  }
}
function gLegendRender(){
  if (!gUI || !gUI.legend) return;
  if (FOCO && GR && GR.universo){ cosLegend(); return; }
  const cnt = {}; G.nodes.forEach(n => { cnt[n.grp] = (cnt[n.grp] || 0) + 1; });
  gUI.legend.replaceChildren(...GGROUPS.map(g => h('span', {title: g.d || null}, h('span', {class:'sw round', style:'background:' + g.c}), g.l, ' ', h('b', null, nfmt(cnt[g.k] || 0)))),
    h('span', null, h('span', {class:'sw round ringk'}), 'em construção'),
    h('span', null, h('span', {class:'sw round hollowk'}), FOCO ? 'arquivado (estrela apagada)' : 'arquivado (contorno vazio)'));
  if (gRec) gUI.legend.appendChild(h('span', null, h('span', {class:'sw round', style:'background:var(--c-outros);opacity:.35'}), 'esmaecido = vizinho do recorte'));
}
function gStateRender(){
  if (!gUI){ if (active === 'grafo') renderFoco(); return; }
  const m = gUI.msg, quando = GR ? hhmm(GR.gerado_em) : '';
  m.replaceChildren();
  if (GR_EST === 'pendente' || GR_EST === 'recalculando'){
    m.hidden = false; m.append(h('span', {class:'ld'}), h('span', null, 'recalculando… mantendo o grafo de ' + quando));
  } else if (GR_EST === 'erro' || GR_EST === 'indisponivel'){
    m.hidden = false; m.append(warnIcon(), h('span', null, (GR_MSG || 'falha ao recalcular') + ' — mantendo o grafo de ' + quando));
  } else m.hidden = true;
  gTitleRender();
}
function hhmm(iso){ return iso ? br(iso.slice(0, 10)).slice(0, 5) + ' ' + iso.slice(11, 16) : '—'; }
function gTitleRender(){
  const M = GR.metricas;
  let nSpec = 0, nAux = 0; G.nodes.forEach(n => { if (n.tk === 'spec') nSpec++; else if (n.tk === 'spec_aux') nAux++; });
  gUI.title.replaceChildren(h('h2', null, 'Mapa do vault'),
    h('div', {class:'sub'}, 'Cor = grupo do doc; tamanho = ' + (GF.pr ? 'PageRank' : 'grau') + '. Grafo de ' + hhmm(GR.gerado_em) + ' · ' +
      plural(M.nos, 'nó', 'nós') + ' · ' + plural(M.arestas, 'aresta', 'arestas') + ' · ' + nfmt(M.contexto) + ' de contexto, ' +
      plural(nSpec, 'spec', 'specs') + (nAux ? ' (+' + nfmt(nAux) + ' templates e auxiliares de 01_Specs)' : '') + ', ' + nfmt(M.adrs) + ' ADRs.'));
}
function tipoOpts(){
  const c = {}; G.nodes.forEach(n => { c[n.tk] = (c[n.tk] || 0) + 1; });
  return [{v:'', l:'Todos os tipos'}].concat(Object.keys(c).sort((a, b) => c[b] - c[a]).map(k => ({v:k, l:(KIND_L[k] || k) + ' (' + nfmt(c[k]) + ')'})));
}
function areaOpts(){
  const c = {}; G.nodes.forEach(n => { c[n.area] = (c[n.area] || 0) + 1; });
  return [{v:'', l:'Todas as áreas'}].concat(Object.keys(c).sort().map(k => ({v:k, l:k + ' (' + nfmt(c[k]) + ')'})));
}
/* tudo que depende do modelo do grafo (chamado ao montar e a cada versão nova) */
function gFill(alpha){
  fillSelect(gUI.tipo, tipoOpts(), GF.tipo);
  fillSelect(gUI.area, areaOpts(), GF.area);
  gKpisRender(); gLegendRender(); gStateRender();
  gConjRender(); gRefsRender(); gPanelRender();
  gApply(alpha, false);
}
function gSearchPick(){
  if (!G) return;
  let best = null;
  G.nodes.forEach(n => { if (gBase[n.i] && gVis[n.i] && (!best || n.pagerank > best.pagerank)) best = n; });
  if (best) gSelect(best.id, {center:true});
}
function gEmptyRender(host){
  const msg = GR_EST === 'indisponivel' || GR_EST === 'erro' ? (GR_MSG || 'Grafo indisponível.')
    : GR_EST === 'ausente' ? 'Este retrato foi gerado sem o grafo (--no-graph). Rode "python3 vault_status.py" sem --no-graph, ou abra o painel ao vivo: ./vault-panel.sh open'
    : 'Recalculando o grafo… (a primeira montagem leva alguns segundos)';
  host.replaceChildren(h('div', {class:'card'}, h('h2', null, 'AI Second Brain'), h('p', {class:'empty'}, msg)));
}
/* o motor (renderGrafo) monta num contêiner oculto fora das abas: a aba Grafo adota só o mapa, os controles e o
   painel do nó (renderFoco); métricas, tabela e referências do grafo 2D ficam montadas ali, sem aparecer */
function gLegacyHost(){
  let el = document.getElementById('g-motor');
  if (!el){ el = h('div', {id:'g-motor', hidden:true}); document.body.appendChild(el); }
  return el;
}
function renderGrafo(){
  const host = gLegacyHost();
  if (!GR){ gEmptyRender(host); return; }
  if (!G) gBuild();
  if (!gUI){
    host.replaceChildren();
    gUI = {};
    gUI.kpis = h('div', {class:'kpis', role:'group', 'aria-label':'Métricas do grafo (clique para recortar o mapa e listar)'});
    host.appendChild(gUI.kpis);
    host.appendChild(h('details', {class:'method'},
      h('summary', null, 'O que entra no grafo e como ler'),
      h('ul', null,
        h('li', null, 'Nós: todos os .md do vault, fora raw/, _inbox/, assets/, .obsidian/ e .trash/ (e das subpastas em VAULT_PANEL_EXCLUDE) — ',
          'inclui 04_Anotações/, os .md soltos na raiz (CLAUDE.md, desenhos do Excalidraw) e os templates e subpastas de 01_Specs (em cinza, fora da contagem de specs) — ',
          'mais a memória do agente (~/.claude/…/memory, fora do vault).'),
        h('li', null, 'Arestas: [[wikilink]], [texto](caminho.md), `caminho.md` entre crases, "ADR-NNN" citado no texto e "- NNN" nos índices de memória.'),
        h('li', null, 'PageRank: o quanto o doc é apontado por docs que também são apontados — centralidade. Grau = citações recebidas (in) + links para outros (out).'),
        h('li', null, 'Mesmas regras de "python3 vault_graph.py" (relatório no terminal).'))));
    const filt = h('div', {class:'filters'});
    gUI.q = searchEl('Buscar doc (nome ou caminho)…', GF.q, v => { GF.q = v; gApply(0.3, true); });
    gUI.q.addEventListener('keydown', e => {       // Enter: aplica o texto já (sem esperar o debounce) e seleciona
      if (e.key !== 'Enter') return;
      e.preventDefault();
      if (GF.q !== gUI.q.value){ GF.q = gUI.q.value; gApply(0.3, true); }
      gSearchPick();
    });
    filt.appendChild(gUI.q);
    gUI.tipo = selectEl('Tipo de doc', [], GF.tipo, v => { GF.tipo = v; gApply(0.3, true); });
    gUI.area = selectEl('Área', [], GF.area, v => { GF.area = v; gApply(0.3, true); });
    filt.appendChild(gUI.tipo); filt.appendChild(gUI.area);
    const chk = (label, key, fn) => { const i = h('input', {type:'checkbox', onchange: e => { GF[key] = e.target.checked; fn(); }}); i.checked = GF[key]; return [h('label', {class:'chk'}, i, label), i]; };
    const [l1] = chk('Incluir vizinhos do recorte', 'viz', () => gApply(0.3, true));
    const [l2, i2] = chk('Incluir ADRs órfãos', 'orfaos', () => gApply(0.3, true));
    const [l3] = chk('Tamanho por PageRank', 'pr', () => { G.nodes.forEach(n => { n.r = gRadius(n); }); gTitleRender(); gKick(0.15); gDraw(); });
    gUI.orfBox = i2;
    filt.append(l1, l2, l3);
    gUI.count = h('span', {class:'count', 'aria-live':'polite'});
    filt.appendChild(gUI.count);
    host.appendChild(filt);
    const card = h('div', {class:'card'});
    gUI.card = card;
    gUI.title = h('div');
    gUI.tbtn = h('button', {type:'button', class:'btn', 'aria-expanded':'false'}, 'Ver como tabela');
    card.appendChild(h('div', {class:'chart-head'}, gUI.title, gUI.tbtn));
    gUI.legend = h('div', {class:'legend'});
    card.appendChild(gUI.legend);
    const lay = h('div', {class:'glayout'});
    gUI.wrap = h('div', {class:'gwrap'});
    gUI.canvas = h('canvas', {role:'img', 'aria-label':'Mapa de força do vault: cada nó é um doc e cada aresta um link. "Ver como tabela" e as listas abaixo trazem os mesmos dados.'});
    gUI.msg = h('div', {class:'gmsg', hidden:true, role:'status'});
    gUI.hint = h('div', {class:'ghint', 'aria-hidden':'true'}, GTOUCH ? 'Use dois dedos para mover o mapa' : 'Ctrl + rolagem (ou pinça) para dar zoom');
    gUI.lateral = h('button', {type:'button', class:'btn ic g-lateral', 'aria-controls':'f-lateral', onclick: () => lateralRecolher(!TELA.recolhida)});
    const tools = h('div', {class:'gtools'}, gUI.lateral, h('span', {class:'gsep', 'aria-hidden':'true'}),
      h('button', {type:'button', class:'btn ic', title:'Aproximar', 'aria-label':'Aproximar', onclick: () => gZoomBy(1.4)}, ico('plus')),
      h('button', {type:'button', class:'btn ic', title:'Afastar', 'aria-label':'Afastar', onclick: () => gZoomBy(1 / 1.4)}, ico('minus')),
      h('button', {type:'button', class:'btn', onclick: gFit}, ico('scan'), 'Enquadrar'),
      h('button', {type:'button', class:'btn', title:'Solta as forças de novo', onclick: () => gKick(0.6)}, ico('shuffle'), 'Reorganizar'));
    const slRow = (label, title, min, max, val, onchange, step, fmt) => {
      fmt = fmt || (v => v + '%');
      const out = h('output', {class:'gfval'}, fmt(val));
      const inp = h('input', {type:'range', min:String(min), max:String(max), step:String(step || 1), value:String(val), 'aria-label':label,
        'aria-valuetext': fmt(val)});
      inp.addEventListener('input', () => {
        const v = +inp.value; out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); onchange(v);
      });
      const row = h('label', {class:'gfrow', title:title}, h('span', null, label), inp, out);
      row._set = v => { inp.value = String(v); out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); };
      return row;
    };
    const linkKick = debounce(() => {                       // força/distância dos links: reacomoda e reenquadra
      if (!gSim) return;
      gSim.force('link').distance(GF.ld).strength(linkStr);
      gSim.force('charge').strength(-GF.rep * REP_K);
      gSim.force('x').strength(gCentroStr()); gSim.force('y').strength(gCentroStr());
      if (FOCO){ COS.n = 0; cosRequest(); }
      gKick(0.5);           // sem gAutoFit: o reenquadramento devolvia o grafo ao mesmo tamanho e a mudança sumia
    }, 120);
    const fisSave = (k, v) => { try { localStorage.setItem(FIS_K[k], String(v)); } catch (e) {} };
    const num = d => v => v.toFixed(d).replace('.', ',');
    const rCen = slRow('Força central', 'Puxa tudo para o centro: contra a repulsão, forma o disco de densidade uniforme do Obsidian', 0, 1, GF.cent,
      v => { GF.cent = v; fisSave('cent', v); linkKick(); }, 0.01, num(2));
    const rLf = slRow('Força dos links', 'Quanto cada ligação puxa os dois docs um para o outro (0 = solta)', 0, 1, GF.lf,
      v => { GF.lf = v; fisSave('lf', v); linkKick(); }, 0.01, num(2));
    const rLd = slRow('Distância dos links', 'Comprimento de repouso de cada ligação', 30, 500, GF.ld,
      v => { GF.ld = v; fisSave('ld', v); linkKick(); }, 1, num(0));
    const rRep = slRow('Força de repulsão', 'Quanto cada doc empurra os outros: alta espalha o mapa por igual e forma os cachos em volta dos hubs', 0, 20, GF.rep,
      v => { GF.rep = v; fisSave('rep', v); linkKick(); }, 0.5, num(1));
    const rSep = slRow('Separação dos projetos', 'Afasta os projetos uns dos outros no mesmo mapa. Vista Livre: repulsão a mais entre docs de projetos diferentes (0 = todos no mesmo disco). Vista Projetos: folga entre os círculos', 0, 5, GF.sep,
      v => { GF.sep = v; fisSave('sep', v); linkKick(); }, 0.1, num(1));
    gUI.sepRow = rSep;
    rSep.hidden = gEmCamadas();
    gUI.filt = h('div');
    const cfgAberto = (() => {
      try { const v = localStorage.getItem('vault-panel:config-aberta'); return v == null ? !matchMedia('(max-width: 760px)').matches : v === '1'; }
      catch (e) { return true; }
    })();
    /* quem abre as configurações é a engrenagem do cabeçalho da lateral (fUI.gear); sobre o mapa fica só a reserva,
       visível com a lateral recolhida ou em tela cheia (CSS .gcfg-reserva) */
    const cfgBtn = h('button', {type:'button', class:'btn ic gcfg-reserva', 'aria-controls':'g-config', 'aria-expanded':String(cfgAberto),
      title:'Configurações do grafo: filtros, tela e forças', 'aria-label':'Configurações'}, ico('sliders-horizontal'));
    const gear = fUI && fUI.gear;
    if (gear) gear.setAttribute('aria-expanded', String(cfgAberto));
    const cfgSet = open => {
      gUI.force.hidden = !open; cfgBtn.setAttribute('aria-expanded', String(open));
      if (gear) gear.setAttribute('aria-expanded', String(open));
      gUI.wrap.classList.toggle('cfg-aberta', open);   // aberta: os botões sobre o grafo saem
      try { localStorage.setItem('vault-panel:config-aberta', open ? '1' : '0'); } catch (e) {}
      if (open) gUI.force.querySelector('.gfhead .btn').focus({preventScroll:true});
      else (gear && gear.getClientRects().length ? gear : cfgBtn).focus({preventScroll:true});
    };
    cfgBtn.addEventListener('click', () => cfgSet(gUI.force.hidden));
    tools.appendChild(cfgBtn);
    tools.appendChild(gUI.cheia = h('button', {type:'button', class:'btn ic', onclick: () => telaCheia(!TELA.cheia)}));
    telaBotoes();
    gUI.cfgSet = cfgSet;
    gUI.force = h('div', {class:'gforce', id:'g-config', role:'region', 'aria-label':'Configurações do grafo', hidden: !cfgAberto || null},
      h('div', {class:'gfhead'}, h('h2', null, 'Configurações'),
        h('button', {type:'button', class:'btn ic', title:'Minimizar', 'aria-label':'Minimizar as configurações', onclick: () => cfgSet(false)}, ico('minus'))),
      gUI.filt, telaSec(), gUI.camSec = camSec(), gUI.cirSec = cirSec(),
      h('section', {class:'gfsec', 'aria-label':'Forças'}, h('h3', null, 'Forças'), h('div', {class:'gfgrid'}, rCen, rLf, rLd, rRep, rSep),
      h('button', {type:'button', class:'btn gfreset', title:'Volta as forças aos valores do grafo do Obsidian (separação dos projetos desligada)',
        onclick: () => {
          Object.assign(GF, FIS_PADRAO);
          ['cent', 'lf', 'ld', 'rep', 'sep'].forEach(k => fisSave(k, FIS_PADRAO[k]));
          rCen._set(GF.cent); rLf._set(GF.lf); rLd._set(GF.ld); rRep._set(GF.rep); rSep._set(GF.sep);
          linkKick();
        }}, ico('rotate-ccw'), 'Padrão')));
    gUI.dropTxt = h('span');
    gUI.drop = h('div', {class:'gdrop', 'aria-hidden':'true'}, ico('focus'), gUI.dropTxt);
    gUI.isoTxt = h('span');
    gUI.isoBack = h('button', {type:'button', class:'btn primary', onclick: gIsoBack}, ico('arrow-left'), 'Voltar');
    gUI.isoProf = seg('Saltos', [1, 2, 3].map(v => ({v, l:String(v)})), GF.isoProf, v => {
      GF.isoProf = v; prefSet('vault-panel:isolamento-saltos', v);
      if (FOCO) COS.n = 0;
      gApply(0.4, true); setTimeout(gFit, RM ? 0 : 700);
    });
    gUI.isoProf.title = 'Até quantos saltos do doc entram no recorte (1 = só os ligados direto)';
    gUI.isoCtx = h('button', {type:'button', class:'btn', title:'Copia o recorte (doc e relacionados até os saltos escolhidos) como pacote de contexto em markdown',
      hidden: !LIVE, onclick: () => {
        const b = gUI.isoCtx, out = {set textContent(v){ b.title = v; b.lastChild.textContent = /^Copiado/.test(v) ? 'Copiado' : /^Não/.test(v) ? 'Falhou' : 'Copiando…';
          clearTimeout(b._t); b._t = setTimeout(() => { b.lastChild.textContent = 'Copiar pacote'; }, 2500); }};
        ctxCopiar(ISO[ISO.length - 1], GF.isoProf, out);
      }}, h('span', null, 'Copiar pacote'));
    gUI.iso = h('div', {class:'giso', role:'status', hidden:true}, gUI.isoBack, gUI.isoTxt, gUI.isoProf, gUI.isoCtx);
    gUI.wrap.append(gUI.canvas, gUI.msg, gUI.hint, tools, gUI.force, gUI.drop, gUI.iso);
    gUI.wrap.classList.toggle('cfg-aberta', cfgAberto);
    if (!HAS_D3) gUI.wrap.replaceChildren(noD3('As métricas, a tabela e as listas continuam válidas.'));
    gUI.panel = h('aside', {class:'gpanel', 'aria-label':'Detalhe do nó selecionado'});
    lay.append(gUI.wrap, gUI.panel);
    card.appendChild(lay);
    gUI.table = h('div', {hidden:true, style:'margin-top:var(--spacing-md)'});
    gUI.tbtn.addEventListener('click', () => { const open = gUI.table.hidden; gUI.table.hidden = !open; gUI.tbtn.setAttribute('aria-expanded', String(open)); gUI.tbtn.textContent = open ? 'Ocultar tabela' : 'Ver como tabela'; gTableRender(); });
    card.appendChild(gUI.table);
    host.appendChild(card);
    gUI.conjCard = h('div', {class:'card', hidden:true});
    host.appendChild(gUI.conjCard);
    const rc = h('div', {class:'card'});
    gUI.refCard = rc;
    rc.appendChild(h('div', {class:'chart-head'}, h('div', null, h('h2', null, 'Referências não resolvidas'),
      h('div', {class:'sub'}, 'Links e caminhos que não viram doc do vault: mistura link quebrado real com referência a arquivo do repo ou de outro vault — confira os que deviam ser docs daqui.'))));
    const rf = h('div', {class:'filters', style:'margin:var(--spacing-sm) 0'});
    rf.appendChild(searchEl('Filtrar por origem ou alvo…', GF.rq, v => { GF.rq = v; GF.todosR = false; gRefsRender(); }));
    gUI.refCount = h('span', {class:'count'});
    rf.appendChild(gUI.refCount);
    rc.appendChild(rf);
    gUI.refBody = h('div');
    rc.appendChild(gUI.refBody);
    host.appendChild(rc);
    if (HAS_D3) gCanvasInit(); else { gCv = null; }
    gFill(1);
  } else gPanelRender();     // o botão "Ver andamento da spec" depende do status, que pode ter mudado com a aba oculta
  gResume();
}
function applyGraph(ng){
  const sy = PANEL.scrollTop, prevSig = G ? G.sig : null;
  GR = grafoDaTela(ng);
  gBuild();
  if (gUI) gFill(G.sig === prevSig ? 0 : 0.12);    // só métricas mudaram: redesenha sem mexer nas posições
  else if (active === 'grafo') renderFoco();        // fora da aba: monta quando ela abrir (o tamanho depende dela)
  PANEL.scrollTop = sy;
}

/* ════════════════ universo (página única): estrelas em 3D, rotação lenta, respiração ════════════════ */
/* o layout x,y vem da mesma simulação de força; z nasce de um hash do id suavizado pelos vizinhos (aglomerados
   em profundidade). A câmera gira devagar (1 volta a cada 5 min), inclina, e o todo respira — sem rótulos. */
/* cor das estrelas = cor do PROJETO, escolhida na própria legenda (a bolinha de cada projeto no painel lateral).
   Padrão: os 8 maiores projetos na ordem categórica validada (≥ 3:1 no céu, separação para daltonismo); do 9º em diante,
   cinza neutro até alguém escolher — não há 9ª cor distinguível. A cor segue o projeto, nunca a posição na lista: ocultar
   um não repinta os outros. Cores escolhidas e projetos ocultos ficam salvos neste navegador (localStorage). */
const PC_KEY = 'vault-panel:cores-dos-projetos', PJ_KEY = 'vault-panel:projetos-ocultos';
const PC_PALETA = ['#3987e5', '#d95926', '#199e70', '#c98500', '#d55181', '#008300', '#9085e9', '#e66767'];
const PC_NEUTRO = '#b9ad9f';
let PC = pcLoad(), pcPadraoCache = null, pcSaveT = null;
let PJ_OFF = new Set(pjLoad());
try { ['vault-panel:grupos-de-cor', 'vault-panel:grupos-ocultos', 'vault-panel:cor'].forEach(k => localStorage.removeItem(k)); } catch (e) {}
function pcCor(c){ return /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : null; }
function pcLoad(){
  try {
    const o = JSON.parse(localStorage.getItem(PC_KEY) || '{}'), r = {};
    if (o && typeof o === 'object') for (const k in o){ const c = pcCor(o[k]); if (c) r[String(k)] = c; }
    return r;
  } catch (e) { return {}; }
}
function pcSaveSoon(){ clearTimeout(pcSaveT); pcSaveT = setTimeout(() => { try { localStorage.setItem(PC_KEY, JSON.stringify(PC)); } catch (e) {} }, 300); }
function pjLoad(){ try { const a = JSON.parse(localStorage.getItem(PJ_KEY) || '[]'); return Array.isArray(a) ? a.map(String) : []; } catch (e) { return []; } }
function pjSave(){ try { localStorage.setItem(PJ_KEY, JSON.stringify([...PJ_OFF])); } catch (e) {} }
function pjNome(p){ return p === '(raiz)' ? 'raiz do vault' : p === 'memoria-agente' ? 'memória do agente' : p; }
function pjLista(){
  const c = new Map();
  if (G) G.nodes.forEach(n => { if (n.projeto) c.set(n.projeto, (c.get(n.projeto) || 0) + (n.tipo === 'anexo' ? 1e-6 : 1)); });
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(([p, n]) => ({p, n: Math.round(n)}));
}
function pjToggle(p, on){ if (on) PJ_OFF.delete(p); else PJ_OFF.add(p); pjSave(); gApply(0.3, true); }
function pjTodos(){ PJ_OFF.clear(); pjSave(); gApply(0.3, true); }
function pcPadrao(p){
  if (!pcPadraoCache){ pcPadraoCache = new Map(); pjLista().forEach((x, k) => pcPadraoCache.set(x.p, PC_PALETA[k] || PC_NEUTRO)); }
  return pcPadraoCache.get(p) || PC_NEUTRO;
}
function pjCor(p){ return PC[p] || pcPadrao(p); }
/* troca de cor: repinta as estrelas sem redesenhar a legenda (o seletor de cor aberto fecharia) */
function pcMudou(){ if (G) G.nodes.forEach(n => { n._c = null; }); pcSaveSoon(); gPanelRender(); cirCoresRender(true); cosRequest(); }
function pcTrocar(p, c){ c = pcCor(c); if (!c) return; if (c === pcPadrao(p)) delete PC[p]; else PC[p] = c; pcMudou(); }
function pcRestaurar(){ PC = {}; pcMudou(); gLegendRender(); }
function cosCor(n){ return cosVis(cosCorBase(n)); }
function comCor(c){ return c >= 0 && c < PC_PALETA.length ? PC_PALETA[c] : PC_NEUTRO; }   // 8 maiores: paleta; resto neutro
function comNome(c){
  const M = GR && GR.metricas, x = M && M.comunidades ? M.comunidades.find(k => k.id === c) : null;
  const n = x && x.top.length && G ? G.byId.get(x.top[0]) : null;
  return n ? n.lab : 'comunidade ' + (c + 1);
}
function corPor(v){ GF.cor = v; prefSet('vault-panel:cor-por', v); if (G) G.nodes.forEach(n => { n._c = null; }); gLegendRender(); gPanelRender(); cosRequest(); }
function comIsolar(c){
  GF.com = GF.com === c ? null : c;
  if (FOCO) COS.n = 0;
  gApply(0.4, true); setTimeout(gFit, RM ? 0 : 700);
}
function cosCorBase(n){
  if (GF.cor === 'comunidade' && n.com != null) return comCor(n.com);
  if (GR && GR.universo) return n.tipo === 'anexo' && PC.__anexos ? PC.__anexos : pjCor(n.projeto);   // anexo: cor própria, se escolhida
  const P = cosPalette(); return P.grp[n.grp] || P.grp.mem;
}
/* mistura com branco (t = 0..1) */
function cosTint(hex, t){
  const [r, g, b] = cosRgb(hex), to = x => Math.round(x + (255 - x) * t).toString(16).padStart(2, '0');
  return '#' + to(r) + to(g) + to(b);
}
/* cor legível no espaço: clareia as muito escuras (um azul-marinho escolhido para um projeto, por exemplo) */
const VIS_CACHE = new Map();
function cosVis(hex){
  let v = VIS_CACHE.get(hex);
  if (v) return v;
  const [r, g, b] = cosRgb(hex), L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  const [fr, fg, fb] = cosRgb(cosPalette().flat), FL = (0.2126 * fr + 0.7152 * fg + 0.0722 * fb) / 255;
  if (temaPlano() && FL > 0.5){
    const t = L <= 0.5 ? 0 : Math.min(0.6, (L - 0.5) / L + 0.1), to = x => Math.round(x * (1 - t) + 23 * t).toString(16).padStart(2, '0');
    v = '#' + to(r) + to(g) + to(b);   // fundo claro: mistura com a tinta (#17212B) até sair do fundo
  } else v = L >= 0.42 ? hex : cosTint(hex, Math.min(0.6, (0.42 - L) / (1 - L) + 0.08));
  VIS_CACHE.set(hex, v);
  return v;
}
function cosSprite(hex){
  let spr = COS.spr.get(hex);
  if (spr) return spr;
  const [r, g, b] = cosRgb(hex), S = 64, cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const c = cv.getContext('2d'), gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  const [cr, cg, cb] = cosRgb(cosTint(hex, 0.55));
  gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',1)');        // centro: a cor clareada (não branco)
  gr.addColorStop(0.14, 'rgba(' + r + ',' + g + ',' + b + ',0.95)');
  gr.addColorStop(0.34, 'rgba(' + r + ',' + g + ',' + b + ',0.4)');
  gr.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',0.09)');
  gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)');
  c.fillStyle = gr; c.fillRect(0, 0, S, S);
  COS.spr.set(hex, cv);
  return cv;
}
const COS = {spr: new Map(), tv: 0, lastNow: 0, t0: performance.now(), last: 0, dirty: true, raf: 0, n: 0, R: 300, cx: 0, cy: 0, ms: 12,
             sky: null, skyKey: '', pal: null, order: [], orderSrc: null, th: 0};
function cosHash(str, salt){
  let h = 2166136261 ^ (salt || 0);
  for (let i = 0; i < str.length; i++){ h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
function cosDepth(){
  const N = G.nodes.length, z = new Float64Array(N), nz = new Float64Array(N);
  G.nodes.forEach(n => { z[n.i] = cosHash(n.id, 7) * 2 - 1; });
  for (let it = 0; it < 6; it++){
    G.nodes.forEach(n => {
      const a = G.adj[n.i]; let sm = 0, c = 0;
      a.forEach(j => { sm += z[j]; c++; });
      nz[n.i] = c ? 0.45 * z[n.i] + 0.55 * sm / c : z[n.i];
    });
    z.set(nz);
  }
  let m = 0, v = 0;
  for (let i = 0; i < N; i++) m += z[i];
  m /= N || 1;
  for (let i = 0; i < N; i++) v += (z[i] - m) * (z[i] - m);
  const sd = Math.sqrt(v / (N || 1)) || 1;
  G.nodes.forEach(n => {
    n.z3 = Math.max(-1.7, Math.min(1.7, (z[n.i] - m) / sd * 0.6));
    const u = cosHash(n.id, 31), w = cosHash(n.id, 57);
    n.cw = {p: u * 6.2832, f1: 0.05 + 0.05 * w, f2: 0.04 + 0.05 * u, f3: 0.6 + 1.2 * w, amp: 2 + 5 * u};
  });
}
function cosRgb(c){
  const m = /^#?([0-9a-f]{6})$/i.exec((c || '').trim());
  if (!m) return [200, 210, 255];
  const x = parseInt(m[1], 16);
  return [x >> 16 & 255, x >> 8 & 255, x & 255];
}
function cosPalette(){
  if (COS.pal) return COS.pal;
  const cs = getComputedStyle(fUI && fUI.map ? fUI.map : document.documentElement), v = k => cs.getPropertyValue(k).trim();
  const P = {grp: {ctx: v('--star-ctx'), spec: v('--star-spec'), adr: v('--star-adr'), mem: v('--star-mem')},
             fil: v('--filament') || '#8fa8ff', warn: v('--warn') || '#ffb65c', core: v('--star-core') || '#ffffff',
             sp0: v('--space-0') || '#010205', sp1: v('--space-1') || '#070b17',
             flat: v('--pontos-bg') || '#1c232c', edgeFlat: v('--pontos-edge') || '#8a96a3', ink: v('--ink') || '#ecf0f1',
             cam: [1, 2, 3, 4, 5].map(i => v('--cam-' + i) || '#5d6d7e')};
  P.rgb = {}; for (const k in P.grp) P.rgb[k] = cosRgb(P.grp[k]);
  COS.pal = P;   /* o brilho de cada estrela vem de cosSprite(cor), criado sob demanda */
  return P;
}
function cosSky(){
  const key = gCv.width + 'x' + gCv.height;
  if (COS.sky && COS.skyKey === key) return COS.sky;
  const P = cosPalette(), W = gCv.width, H = gCv.height, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  /* céu neutro, sem nuvens de cor: degradê + vinheta pintados numa tela 8× MENOR, desfocados e ampliados com
     suavização (o desfoque apaga o pontilhado que o Chrome põe em cada degradê) */
  const F = 8, w = Math.max(8, Math.ceil(W / F)), hh = Math.max(8, Math.ceil(H / F)), S = Math.min(w, hh);
  const lo = document.createElement('canvas');
  lo.width = w; lo.height = hh;
  const c = lo.getContext('2d');
  const bg = c.createRadialGradient(w * 0.5, hh * 0.45, 0, w * 0.5, hh * 0.5, Math.hypot(w, hh) * 0.65);
  bg.addColorStop(0, P.sp1); bg.addColorStop(1, P.sp0);
  c.fillStyle = bg; c.fillRect(0, 0, w, hh);
  const [dR, dG, dB] = cosRgb(P.sp0);
  const vg = c.createRadialGradient(w / 2, hh / 2, S * 0.35, w / 2, hh / 2, Math.hypot(w, hh) * 0.62);
  vg.addColorStop(0, 'rgba(' + dR + ',' + dG + ',' + dB + ',0)'); vg.addColorStop(1, 'rgba(' + dR + ',' + dG + ',' + dB + ',0.5)');
  c.fillStyle = vg; c.fillRect(0, 0, w, hh);
  const lo2 = document.createElement('canvas');
  lo2.width = w; lo2.height = hh;
  const c2 = lo2.getContext('2d');
  c2.filter = 'blur(3px)';
  c2.drawImage(lo, 0, 0);
  const o = cv.getContext('2d');
  o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high';
  o.drawImage(lo2, 0, 0, w, hh, 0, 0, W, H);
  COS.sky = cv; COS.skyKey = key;
  return cv;
}
function cosStats(){
  let sx = 0, sy = 0, c = 0;
  for (const n of gVN){ if (n.x == null || n.orf) continue; sx += n.x; sy += n.y; c++; }
  if (!c) return;
  const cx = sx / c, cy = sy / c;
  let v = 0;
  const d2 = [];
  for (const n of gVN){
    if (n.x == null || n.orf) continue;
    const e = (n.x - cx) * (n.x - cx) + (n.y - cy) * (n.y - cy);
    v += e; d2.push(e);
  }
  d2.sort((a, b) => a - b);
  if (gEmCamadas()){ COS.cx = 0; COS.cy = 0; }   // camadas: o giro é em torno do centro dos anéis
  else { COS.cx = cx; COS.cy = cy; }
  COS.R = Math.max(60, Math.sqrt(v / c));
  COS.R98 = Math.sqrt(d2[Math.floor((d2.length - 1) * 0.95)] || 0);   // borda do núcleo, 95 % (os satélites distantes não empurram o anel)
}
function cosRequest(){ COS.dirty = true; if (!COS.raf) COS.raf = requestAnimationFrame(cosFrame); }
function cosMoving(){ return !RM && !document.hidden && MOV > 0 && active === 'grafo'; }
function cosFrame(now){
  COS.raf = 0;
  if (!gUI || !gCtx || !G || !gTf || !gW) return;
  const moving = cosMoving(), every = COS.ms > 26 ? 50 : 33;     // ~30 fps; máquina lenta cai para ~20
  if (moving && !COS.dirty && now - COS.last < every){ COS.raf = requestAnimationFrame(cosFrame); return; }
  const dt = COS.lastNow ? Math.min(0.25, (now - COS.lastNow) / 1000) : 0;   // aba volta do fundo: sem salto
  COS.lastNow = now;
  if (moving && !gDrag) COS.tv += dt * MOV;   // arrastando: o universo para de girar sob o ponteiro
  COS.last = now; COS.dirty = false;
  const a = performance.now();
  cosRender(COS.tv);
  COS.ms = COS.ms * 0.9 + (performance.now() - a) * 0.1;
  if (moving) COS.raf = requestAnimationFrame(cosFrame);
}
document.addEventListener('visibilitychange', () => { if (active === 'grafo' && !document.hidden) cosRequest(); });
function cosRender(t){
  const ctx = gCtx, P = cosPalette(), k = gTf.k, dpr = gDpr, PONTOS = GF.apar === 'pontos', CLARO = temaPlano(), LISO = PONTOS || CLARO;   // CLARO = tema plano (Papel, Planta, Névoa, Grafite)
  if (!(COS.n++ % 20)) cosStats();
  const R = COS.R, cx = COS.cx, cy = COS.cy, TAU = 6.2832;
  /* movimento: giro NO PLANO DA TELA (galáxia vista de cima, 1 volta a cada 5 min) + BALANÇO 3D LIMITADO — inclina até
     ±26° para os lados e ±17° para cima/baixo, em ciclos lentos e diferentes. A física é 2D (como a do Obsidian): o giro
     completo em torno do eixo vertical punha o disco de lado e as formações viravam retas; o balanço nunca chega lá */
  const th = t * TAU / 300, yaw = 0.45 * Math.sin(t * TAU / 170), pitch = 0.30 * Math.sin(t * TAU / 240 + 1.3);
  COS.th = th;
  const ct = Math.cos(th), st = Math.sin(th), cyw = Math.cos(yaw), syw = Math.sin(yaw), cpt = Math.cos(pitch), spt = Math.sin(pitch);
  const breathe = 1 + 0.024 * Math.sin(t * TAU / 9);
  const depth = R * 0.95, D = R * 3.2, CAMV = gEmCamadas(), PLANO = gPlano();
  /* anel dos órfãos: logo além da borda do núcleo */
  const Rcore = COS.R98 || R * 2.2;
  const Rh = COS.Rh = Rcore * 1.12 + 16;   // anel logo além da borda, como no Obsidian
  for (const n of gVN){
    if (n.x == null) continue;
    const w = n.cw || (n.cw = {p: 0, f1: 0.07, f2: 0.06, f3: 1, amp: 3});
    if (n.orf){
      /* órbita: ângulo e espessura estáveis por doc; 1 volta a cada ~10 min (no Movimento 100 %), velocidades
         um pouco diferentes — o anel "escorre" em vez de girar como peça rígida */
      const o = n.ob || (n.ob = {a: cosHash(n.id, 71) * TAU, r: 1 + (cosHash(n.id, 72) - 0.5) * 0.16, w: 0.85 + 0.3 * cosHash(n.id, 73)});
      const ang = o.a + t * TAU / 600 * o.w, rr = Rh * o.r * breathe;
      n.sx = cx + Math.cos(ang) * rr; n.sy = cy + Math.sin(ang) * rr; n.sf = 1; n.sz = 0;
      n.px = gTf.x + n.sx * k; n.py = gTf.y + n.sy * k;
      n.pr = (PONTOS ? Math.max(1.6, 2 * k * 1.4) : Math.max(1.1, n.r * k * 0.5)) * GF.tam;   // órfão: PageRank ~0, sem piso o anel some
      n.tw = 0.8 + 0.2 * Math.sin(t * w.f3 + w.p * 2.1);
      continue;
    }
    let ox = n.x - cx, oy = n.y - cy, oz = PLANO ? 0 : (n.z3 || 0) * depth;   // camadas/projetos: disco plano, senão a profundidade tira os docs dos anéis e círculos
    const dx = ox * breathe + w.amp * Math.sin(t * w.f1 + w.p);
    const dy = oy * breathe + w.amp * Math.cos(t * w.f2 + w.p * 1.3);
    const dz = oz * breathe;
    const x1 = dx * ct - dy * st, y1 = dx * st + dy * ct;           // giro no plano
    const x2 = x1 * cyw + dz * syw, z2 = -x1 * syw + dz * cyw;      // balanço lateral (limitado)
    const y3 = y1 * cpt - z2 * spt, z3 = y1 * spt + z2 * cpt;       // balanço vertical (limitado)
    const f = Math.max(0.6, Math.min(1.6, D / (D - z3)));
    n.sx = cx + x2 * f; n.sy = cy + y3 * f; n.sf = f; n.sz = z3;
    n.px = gTf.x + n.sx * k; n.py = gTf.y + n.sy * k;
    /* pontos: raio pelo número de ligações visíveis (como o Obsidian), sem profundidade; estrelas: PageRank × perspectiva */
    n.pr = (PONTOS ? Math.max(1.6, (2 + Math.sqrt(n.vd || 0)) * k * 1.4)
      : CLARO ? Math.max(1.4, n.r * f * k * 0.8) : Math.max(0.95, n.r * f * k * 0.62)) * GF.tam;   // no Papel não há halo: o disco cresce
    n.tw = 0.8 + 0.2 * Math.sin(t * w.f3 + w.p * 2.1);
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, gCv.width, gCv.height);
  ctx.globalCompositeOperation = 'source-over';
  /* fundo: estrelas distantes com paralaxe lenta (andam ~1/4 da tela por volta) */
  if (CLARO){ /* nada: canvas transparente sobre o fundo do tema (trama do painel) */ }
  else if (LISO){ ctx.globalAlpha = 1; ctx.fillStyle = P.flat; ctx.fillRect(0, 0, gCv.width, gCv.height); }   // fundo liso
  else { ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * LUZ); ctx.drawImage(cosSky(), 0, 0); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (CAMV) cosAneis(ctx, P, {cx, cy, k, ct, st, cyw, syw, cpt, spt, breathe, D});
  if (gEmProjetos()) cosCirculos(ctx, P, {cx, cy, k, ct, st, cyw, syw, cpt, spt, breathe, D});
  const selN = gSel ? G.byId.get(gSel) : null;
  let focus = gHover || (gSelDim ? selN : null);
  if (focus && (!gVis[focus.i] || focus.px == null)) focus = null;
  const nb = focus ? G.adj[focus.i] : null;
  /* filamentos: 3 faixas de profundidade (longe = mais tênue); linha abaixo de 1 px de dispositivo (caminho rápido) */
  /* filamentos na cor da estrela de ORIGEM (cada região fica tingida pelo seu projeto/área, como no grafo
     nativo), agrupados por (cor, faixa de profundidade): poucas dezenas de strokes por quadro */
  ctx.lineWidth = Math.min(0.7, 0.9 / dpr) * GF.gross;
  /* milhares de ligações somam brilho: a linha fica mais tênue quanto mais ligações na tela (como no Obsidian) */
  const lm = Math.max(0.4, Math.min(1, 9000 / Math.max(1, gVL.length)));
  const eb = CLARO ? 0.85 : PONTOS ? 1.3 : 1;   // pontos: a ligação cinza aparece um pouco mais; no Papel, o fio de tinta mais ainda
  const BANDA = focus ? [0.025, 0.035, 0.05] : [0.05 * lm * eb, 0.09 * lm * eb, 0.16 * lm * eb];
  const paths = new Map();
  for (const l of gVL){
    const A = l.source, B = l.target;
    if (A.px == null || B.px == null) continue;
    if (focus && (A === focus || B === focus)) continue;
    const fz = (A.sf + B.sf) * 0.5, bb = fz < 0.93 ? 0 : fz < 1.08 ? 1 : 2;
    const key = (LISO ? P.edgeFlat : (A._c || (A._c = cosCor(A)))) + bb;
    let pth = paths.get(key);
    if (!pth){ pth = new Path2D(); paths.set(key, pth); }
    pth.moveTo(A.px, A.py); pth.lineTo(B.px, B.py);
  }
  paths.forEach((pth, key) => {
    ctx.globalAlpha = Math.min(1, BANDA[+key.slice(-1)] * LUZ);
    ctx.strokeStyle = key.slice(0, -1);
    ctx.stroke(pth);
  });
  ctx.globalCompositeOperation = CLARO ? 'source-over' : 'lighter';
  if (focus){
    const fc = focus._c || (focus._c = cosCor(focus));
    ctx.lineWidth = 1.1; ctx.strokeStyle = fc; ctx.globalAlpha = Math.min(1, 0.55 * LUZ);
    ctx.beginPath();
    for (const l of gVL){
      if (l.source !== focus && l.target !== focus) continue;
      ctx.moveTo(l.source.px, l.source.py); ctx.lineTo(l.target.px, l.target.py);
    }
    ctx.stroke();
    /* pulsos de luz percorrendo as conexões do foco (saem da estrela em foco); no claro, não há luz */
    ctx.fillStyle = P.core;
    if (!CLARO) for (const l of gVL){
      if (l.source !== focus && l.target !== focus) continue;
      const o = l.source === focus ? l.target : l.source;
      const u = (t * 0.28 + cosHash(o.id, 3)) % 1;
      const x = focus.px + (o.px - focus.px) * u, y = focus.py + (o.py - focus.py) * u;
      ctx.globalAlpha = Math.min(1, 0.85 * Math.sin(u * Math.PI) * Math.max(0.6, LUZ));
      ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill();
    }
  }
  /* estrelas: de trás para frente (pontos: tinta sólida, sem somar luz) */
  ctx.globalCompositeOperation = LISO ? 'source-over' : 'lighter';
  if (COS.orderSrc !== gVN){ COS.order = gVN.slice(); COS.orderSrc = gVN; }   // gApply troca o array quando o recorte muda
  const order = COS.order;
  order.sort((p, q) => (p.sz || 0) - (q.sz || 0));
  for (const n of order){
    if (n.px == null || !gVis[n.i]) continue;
    if (n.px < -40 || n.py < -40 || n.px > gW + 40 || n.py > gH + 40) continue;
    const dim = focus && n !== focus && !nb.has(n.i) ? 0.12 : (!focus && gRec && !gBase[n.i]) ? 0.3 : 1;
    const near = Math.max(0.22, Math.min(1, 0.25 + 0.75 * (n.sf - 0.6) / 1.0));
    let a = near * n.tw * dim * (n.arquivado ? 0.35 : 1) * LUZ;
    if (LISO){      // círculo sólido e opaco, como o Obsidian; no claro com Estrelas, a profundidade vira opacidade
      ctx.globalAlpha = Math.min(1, dim * (n.arquivado ? 0.35 : 1) * Math.max(0.55, Math.min(1, LUZ)) * (PONTOS ? 1 : 0.5 + 0.5 * near));
      ctx.fillStyle = n._c || (n._c = cosCor(n));
      ctx.beginPath(); ctx.arc(n.px, n.py, n.pr, 0, TAU); ctx.fill();
      if (CLARO && n.pr > 2.2){ ctx.lineWidth = 1; ctx.strokeStyle = P.flat; ctx.stroke(); }   // fio de papel: separa os vizinhos
    } else {
      const spr = cosSprite(n._c || (n._c = cosCor(n))), g = n.pr * 5.2 * (0.8 + 0.2 * LUZ);   // mais luz = halo maior
      ctx.globalAlpha = Math.min(1, a);
      ctx.drawImage(spr, n.px - g / 2, n.py - g / 2, g, g);
      if (n.pr > 2.4 && !n.arquivado){
        ctx.globalAlpha = Math.min(1, a * 0.8);
        ctx.fillStyle = cosTint(n._c, 0.6);
        ctx.beginPath(); ctx.arc(n.px, n.py, n.pr * 0.3, 0, TAU); ctx.fill();
      }
    }
    if (n.working && dim === 1){      // em construção: anel tênue
      ctx.globalAlpha = 0.32 * near;
      ctx.strokeStyle = P.warn; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.arc(n.px, n.py, n.pr + 2.5, 0, TAU); ctx.stroke();
    }
  }
  ctx.globalCompositeOperation = 'source-over';
  if (PIN.size){      // fixados: anel tracejado
    ctx.setLineDash([2, 2]); ctx.lineWidth = 1; ctx.strokeStyle = P.ink; ctx.globalAlpha = 0.8;
    for (const id of PIN.keys()){
      const n = G.byId.get(id);
      if (!n || n.px == null || !gVis[n.i] || n.orf) continue;
      ctx.beginPath(); ctx.arc(n.px, n.py, n.pr + 4, 0, TAU); ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  if (selN && gVis[selN.i] && selN.px != null){
    const pul = 0.5 + 0.5 * Math.sin(t * 2.4);
    ctx.globalAlpha = 0.55 + 0.35 * pul;
    ctx.strokeStyle = P.core; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(selN.px, selN.py, selN.pr + 6 + 3 * pul, 0, TAU); ctx.stroke();
  }
  cosLabels(ctx, P, focus, nb);
  ctx.globalAlpha = 1;
}
/* rótulos em px de tela, sob a estrela. Com foco: o foco e os vizinhos mais centrais (só eles). Em "Principais",
   sem foco: os mais centrais por PageRank — 25 no enquadramento, mais conforme o zoom. Grade de ocupação: rótulo
   que encostaria noutro já posto não é desenhado (sem amontoado) */
let cosGrid = null, cosNb = {id:null, v:null, list:[]};
/* vista Camadas: a borda de cada anel (tracejada, na cor das ligações) passa pelo mesmo giro/balanço das estrelas;
   o nome e a contagem da camada ficam no alto do anel, logo dentro da borda de fora */
/* ponto do plano da física (relativo ao centro do giro) → tela, com o mesmo giro e balanço dos docs (z = 0) */
function cosProjetor(T){
  return (x, y) => {
    const dx = x * T.breathe, dy = y * T.breathe;
    const x1 = dx * T.ct - dy * T.st, y1 = dx * T.st + dy * T.ct;
    const x2 = x1 * T.cyw, z2 = -x1 * T.syw;
    const y3 = y1 * T.cpt - z2 * T.spt, z3 = y1 * T.spt + z2 * T.cpt;
    const f = Math.max(0.6, Math.min(1.6, T.D / (T.D - z3)));
    return [gTf.x + (T.cx + x2 * f) * T.k, gTf.y + (T.cy + y3 * f) * T.k];
  };
}
/* círculo do plano da física projetado (polilinha de 120 lados), centro (ox, oy) relativo ao centro do giro */
function cosVolta(path, proj, r, rev, ox, oy){
  ox = ox || 0; oy = oy || 0;
  for (let i = 0; i <= 120; i++){
    const a = (rev ? 120 - i : i) / 120 * 6.2832, q = proj(ox + Math.cos(a) * r, oy + Math.sin(a) * r);
    i ? path.lineTo(q[0], q[1]) : path.moveTo(q[0], q[1]);
  }
  path.closePath();
}
/* traço da borda (anéis e círculos): tracejado, pontilhado, contínuo; espessura e opacidade */
function cosTraco(ctx, A){
  const e = A.esp;
  ctx.lineWidth = e;
  ctx.lineCap = A.traco === 'pontilhado' ? 'round' : 'butt';
  ctx.setLineDash(A.traco === 'tracejado' ? [3 + 3 * e, 3 + 2 * e] : A.traco === 'pontilhado' ? [0.01, 2 + 3 * e] : []);
  ctx.globalAlpha = Math.min(1, A.op * Math.max(0.6, LUZ));
}
function cosRotulo(ctx, P, txt, x, y){
  ctx.globalAlpha = 1;
  ctx.lineWidth = 3.5; ctx.strokeStyle = P.sp0; ctx.strokeText(txt, x, y);
  ctx.fillStyle = P.ink; ctx.fillText(txt, x, y);
}
function cosAneis(ctx, P, T){
  const proj = cosProjetor(T), fs = GF.rotTam + 1;
  const volta = (path, r, rev) => cosVolta(path, proj, r, rev);
  ctx.globalCompositeOperation = 'source-over';
  /* fundo de cada camada: a coroa entre a borda de dentro e a de fora (no miolo, o disco inteiro) */
  if (ANEL.fundo > 0) CAM.forEach((c, k) => {
    if (!c.n || CAM_COR.off[k]) return;
    const pth = new Path2D();
    volta(pth, c.rout, false);
    if (c.rin) volta(pth, c.rin, true);
    ctx.globalAlpha = ANEL.fundo; ctx.fillStyle = CAM_COR.fundo[k] || P.cam[k];
    ctx.fill(pth, 'evenodd');
  });
  /* bordas: traço, espessura, opacidade e cor da camada */
  if (ANEL.traco !== 'nenhum'){
    cosTraco(ctx, ANEL);
    CAM.forEach((c, k) => {
      if (!c.n) return;
      ctx.strokeStyle = CAM_COR.anel[k] || P.edgeFlat;
      for (const r of c.rin ? [c.rin, c.rout] : [c.rout]){ const pth = new Path2D(); volta(pth, r, false); ctx.stroke(pth); }
    });
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
  ctx.font = '600 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  /* de dentro para fora; anel fino demais para o rótulo caber: ele sobe o necessário para não encostar no de baixo */
  const LH = Math.ceil(fs * 1.35), a = -Math.PI / 2 - Math.atan2(T.st, T.ct);   // desfaz o giro: rótulo sempre no alto da tela
  let yMin = Infinity;
  for (const c of CAM){
    if (!c.n) continue;
    const q = proj(Math.cos(a) * c.rout, Math.sin(a) * c.rout), txt = c.l + ' · ' + nfmt(c.n), y = Math.min(q[1] + 4, yMin - LH);
    yMin = y;
    cosRotulo(ctx, P, txt, q[0], y);
  }
}
/* círculos da vista Projetos: fundo, borda e o nome do projeto no alto de cada um (sempre no alto da tela) */
function cosCirculos(ctx, P, T){
  const proj = cosProjetor(T), gs = [...PJC.entries()].filter(([, g]) => g.c);
  const circ = g => { const pth = new Path2D(); cosVolta(pth, proj, g.R, false, g.x - T.cx, g.y - T.cy); return pth; };
  ctx.globalCompositeOperation = 'source-over';
  if (CIR.fundo > 0) for (const [p, g] of gs){
    if (CIR_COR.off[p]) continue;
    ctx.globalAlpha = CIR.fundo; ctx.fillStyle = CIR_COR.fundo[p] || pjCor(p);
    ctx.fill(circ(g));
  }
  if (CIR.traco !== 'nenhum'){
    cosTraco(ctx, CIR);
    for (const [p, g] of gs){ ctx.strokeStyle = CIR_COR.anel[p] || pjCor(p); ctx.stroke(circ(g)); }
    ctx.setLineDash([]); ctx.lineCap = 'butt';
  }
  const fs = GF.rotTam + 1, a = -Math.PI / 2 - Math.atan2(T.st, T.ct);
  ctx.font = '600 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  /* do maior para o menor; cada rótulo tenta dentro do topo, acima do círculo e abaixo dele, e fica no primeiro lugar
     livre (círculos pequenos juntos não empilham nomes); sem lugar, sai (o nome aparece ao passar sobre os docs) */
  const LH = Math.ceil(fs * 1.35), feitos = [];
  const livre = (x0, y0, x1, y1) => feitos.every(r => x1 < r[0] || x0 > r[2] || y1 < r[1] || y0 > r[3]);
  for (const [p, g] of gs.sort((u, v) => v[1].c - u[1].c)){
    const txt = pjNome(p) + ' · ' + nfmt(g.c), w = ctx.measureText(txt).width / 2 + 3;
    const topo = proj(g.x - T.cx + Math.cos(a) * g.R, g.y - T.cy + Math.sin(a) * g.R);
    const base = proj(g.x - T.cx - Math.cos(a) * g.R, g.y - T.cy - Math.sin(a) * g.R);
    for (const [x, y] of [[topo[0], topo[1] + 4], [topo[0], topo[1] - LH - 2], [base[0], base[1] + 4]]){
      if (!livre(x - w, y, x + w, y + LH)) continue;
      feitos.push([x - w, y, x + w, y + LH]);
      cosRotulo(ctx, P, txt, x, y);
      break;
    }
  }
}
function cosLabels(ctx, P, focus, nb){
  if (GF.rot === 'nenhum' || (GF.rot === 'foco' && !focus)) return;
  const fs = GF.rotTam, LH = Math.ceil(fs * 1.25), CW = 6, cols = Math.ceil(gW / CW) + 2, rows = Math.ceil(gH / CW) + 2;
  if (!cosGrid || cosGrid.length !== cols * rows) cosGrid = new Uint8Array(cols * rows); else cosGrid.fill(0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = '500 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  const put = (n, force) => {      // force = o próprio foco: nome inteiro e sem disputar espaço
    if (n.px == null || !gVis[n.i]) return false;
    const txt = force || n.lab.length <= 42 ? n.lab : n.lab.slice(0, 40) + '…';
    if (n._lwF !== fs || n._lwT !== txt){ n._lw = ctx.measureText(txt).width; n._lwF = fs; n._lwT = txt; }
    const w = n._lw + 4, sx = n.px, sy = n.py + n.pr + 3;
    const x0 = sx - w / 2, x1 = sx + w / 2, y1 = sy + LH;
    if (x1 < 0 || x0 > gW || y1 < 0 || sy > gH) return false;
    const c0 = Math.max(0, Math.floor(x0 / CW)), c1 = Math.min(cols - 1, Math.floor(x1 / CW));
    const r0 = Math.max(0, Math.floor(sy / CW)), r1 = Math.min(rows - 1, Math.floor(y1 / CW));
    if (!force) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (cosGrid[r * cols + c]) return false;
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) cosGrid[r * cols + c] = 1;
    ctx.globalAlpha = 1;
    ctx.lineWidth = 3.5; ctx.strokeStyle = P.sp0; ctx.strokeText(txt, sx, sy);
    ctx.fillStyle = P.ink; ctx.fillText(txt, sx, sy);
    return true;
  };
  if (focus){
    put(focus, true);
    if (cosNb.id !== focus.id || cosNb.v !== G)
      cosNb = {id:focus.id, v:G, list:[...nb].map(j => G.nodes[j]).sort((a, b) => b.pagerank - a.pagerank)};
    let c = 0;
    for (const m of cosNb.list){ if (c >= 40) break; if (put(m, false)) c++; }
    return;
  }
  const k = gTf.k, cap = Math.min(150, Math.round(25 * Math.max(1, Math.pow(k / (COS.kFit || k), 2))));
  let c = 0;
  for (const n of G.byPr){
    if (c >= cap) break;
    if (n.orf || !gVis[n.i]) continue;
    if (put(n, false)) c++;
  }
}
function cosPick(ev){
  if (!gCv) return null;
  const src = ev.touches ? (ev.touches[0] || ev.changedTouches[0]) : ev;
  if (!src || typeof d3 === 'undefined') return null;
  const m = d3.pointer(src, gCv), mx = m[0], my = m[1];
  let best = null, bd = Infinity;
  for (const n of gVN){
    if (n.px == null || !gVis[n.i]) continue;
    const dx = n.px - mx, dy = n.py - my, d2 = dx * dx + dy * dy, rr = Math.max(n.pr * 1.6 + 2, 7);
    if (d2 > rr * rr) continue;
    if (!best || d2 < bd - 4 || (Math.abs(d2 - bd) <= 4 && n.sz > best.sz)){ best = n; bd = d2; }
  }
  return best;
}
function cosCenter(n){
  if (!gZoom || !gW || n.sx == null) return;
  gAutoFit = false;
  const k = Math.max(gTf.k, 0.9);
  const t = d3.zoomIdentity.translate(gW / 2 - n.sx * k, gH / 2 - n.sy * k).scale(k);
  d3.select(gCv).transition().duration(RM ? 0 : 600).call(gZoom.transform, t);
}
function cosFit(){
  if (!gZoom || !gVN.length || !gW) return;
  const pts = gVN.filter(n => n.x != null);
  if (!pts.length) return;
  const X = n => n.sx != null ? n.sx : n.x, Y = n => n.sy != null ? n.sy : n.y;
  const q = (arr, p) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(p * (arr.length - 1))))];
  const xs = pts.map(X).sort((a, b) => a - b), ys = pts.map(Y).sort((a, b) => a - b);
  let x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98);
  const camR = gEmCamadas() && CAM.length ? Math.max(...CAM.map(c => c.rout)) * 1.04 : 0;
  if (camR){                                   // camadas: o anel de fora entra inteiro no quadro
    x0 = Math.min(x0, -camR); x1 = Math.max(x1, camR); y0 = Math.min(y0, -camR); y1 = Math.max(y1, camR);
  }
  if (gEmProjetos()){                           // projetos: os círculos entram inteiros no quadro
    const cx = COS.cx || 0, cy = COS.cy || 0;
    for (const g of PJC.values()){
      if (!g.c) continue;
      const e = (Math.hypot(g.x - cx, g.y - cy) + g.R) * 1.04;
      x0 = Math.min(x0, cx - e); x1 = Math.max(x1, cx + e); y0 = Math.min(y0, cy - e); y1 = Math.max(y1, cy + e);
    }
  }
  if (COS.Rh && pts.some(n => n.orf)){         // o anel dos órfãos entra inteiro no quadro
    const e = COS.Rh * 1.1;
    x0 = Math.min(x0, COS.cx - e); x1 = Math.max(x1, COS.cx + e); y0 = Math.min(y0, COS.cy - e); y1 = Math.max(y1, COS.cy + e);
  }
  const pad = 60, w = Math.max(40, x1 - x0), hh = Math.max(40, y1 - y0);
  const k = Math.max(0.05, Math.min(2, Math.min((gW - 2 * pad) / w, (gH - 2 * pad) / hh)));
  const t = d3.zoomIdentity.translate(gW / 2 - (x0 + x1) / 2 * k, gH / 2 - (y0 + y1) / 2 * k).scale(k);
  COS.kFit = k;   // zoom do enquadramento: base da quantidade de rótulos
  d3.select(gCv).transition().duration(RM ? 0 : 500).call(gZoom.transform, t);
}

/* ════════════════ aba Grafo (universo + legenda lateral) e página Specs (abertas por etapa) ════════════════ */
/* a aba Grafo monta o motor no #p-grafo (oculto) e a página única adota só o mapa e o painel do nó:
   um código de grafo só, com as mesmas atualizações ao vivo */
const FC = {q:''};
/* kanban da página Specs, na ordem do fluxo; estudos, guias e "sem status" não são etapa: ficam fora (contados) */
const SA = {arq: (() => { try { return localStorage.getItem('vault-panel:kanban-arquivadas') === '1'; } catch (e) { return false; } })()};
const F_GROUPS = [
  {k:'nao', st:'rascunho', l:'Não iniciadas', um:'não iniciada', varios:'não iniciadas', f:s => !s.arquivada && (s.status === 'rascunho' || s.status === 'aprovada')},
  {k:'dev', st:'em-desenvolvimento', l:'Em desenvolvimento', um:'em desenvolvimento', varios:'em desenvolvimento', f:s => !s.arquivada && s.status === 'em-desenvolvimento'},
  {k:'fim', st:'implementada', l:'Finalizadas', um:'finalizada', varios:'finalizadas', f:s => s.arquivada ? SA.arq : s.status === 'implementada'}];
let fUI = null;
/* seção "Camadas" das configurações (só na vista Camadas): traço, espessura e opacidade do anel, opacidade do fundo e,
   por camada, cor do anel, cor do fundo e fundo ligado/desligado */
/* seção de aparência dos anéis (Camadas) ou dos círculos (Projetos): traço, espessura e opacidade da borda, opacidade
   do fundo e a grade de cores. o = {titulo, A (valores), PAD (padrão), K (chaves), rot (rótulos e dicas), box (grade
   de cores), cores (redesenha a grade), limpa (cores de volta ao padrão), dicaPadrao, visivel} */
function aneisSec(o){
  const row = (label, title, min, max, val, step, fmt, on) => {
    const out = h('output', {class:'gfval'}, fmt(val));
    const inp = h('input', {type:'range', min:String(min), max:String(max), step:String(step), value:String(val), 'aria-label':label, 'aria-valuetext':fmt(val)});
    inp.addEventListener('input', () => { const v = +inp.value; out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); on(v); });
    const r = h('label', {class:'tlrow', title:title}, h('span', null, label), inp, out);
    r._set = v => { inp.value = String(v); out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); };
    return r;
  };
  const A = o.A, salva = (k, v) => prefSet('vault-panel:' + o.K[k], v);
  const pct = v => Math.round(v * 100) + '%', x2 = v => v.toFixed(2).replace('.', ',');
  const traco = () => seg('Traço', [{v:'tracejado', l:'Traços'}, {v:'pontilhado', l:'Pontos'}, {v:'continuo', l:'Linha'}, {v:'nenhum', l:'Sem'}], A.traco,
    v => { A.traco = v; salva('traco', v); cosRequest(); });
  const rEsp = row(o.rot.esp[0], o.rot.esp[1], 0.5, 4, A.esp, 0.25, x2, v => { A.esp = v; salva('esp', v); cosRequest(); });
  const rOp = row(o.rot.op[0], o.rot.op[1], 0.1, 1, A.op, 0.05, pct, v => { A.op = v; salva('op', v); cosRequest(); });
  const rFundo = row(o.rot.fundo[0], o.rot.fundo[1], 0, 0.6, A.fundo, 0.01, pct, v => { A.fundo = v; salva('fundo', v); cosRequest(); });
  const segBox = h('div', {class:'tlgrid'});
  segBox.appendChild(traco());
  const sec = h('section', {class:'gfsec', 'aria-label':o.titulo, hidden: !o.visivel || null}, h('h3', null, o.titulo),
    segBox, h('div', {class:'tlgrid'}, rEsp, rOp, rFundo), o.box,
    h('button', {type:'button', class:'btn gfreset', title:o.dicaPadrao,
      onclick: () => {
        Object.assign(A, o.PAD);
        Object.values(o.K).forEach(k => { try { localStorage.removeItem('vault-panel:' + k); } catch (e) {} });
        o.limpa();
        segBox.replaceChildren(traco()); rEsp._set(A.esp); rOp._set(A.op); rFundo._set(A.fundo);
        o.cores(true); cosRequest();
      }}, ico('rotate-ccw'), 'Padrão'));
  o.cores(true);
  return sec;
}
function camSec(){
  gUI.camCores = h('div', {class:'camcores', role:'group', 'aria-label':'Cores de cada camada'});
  return aneisSec({titulo:'Camadas', A:ANEL, PAD:ANEL_PADRAO, K:ANEL_K, box:gUI.camCores, cores:camCoresRender, visivel: GF.vista === 'camadas',
    rot:{esp:['Espessura do anel', 'Grossura da borda de cada camada'], op:['Opacidade do anel', 'Quanto a borda aparece sobre o mapa'],
         fundo:['Fundo das camadas', 'Opacidade do fundo de cada camada (0 % = sem fundo)']},
    dicaPadrao:'Volta traço, espessura, opacidades e cores das camadas ao padrão',
    limpa: () => { for (let i = 0; i < 5; i++){ CAM_COR.anel[i] = null; CAM_COR.fundo[i] = null; CAM_COR.off[i] = false; } }});
}
function cirSec(){
  gUI.cirCores = h('div', {class:'camcores', role:'group', 'aria-label':'Cores do círculo de cada projeto'});
  return aneisSec({titulo:'Círculos', A:CIR, PAD:CIR_PADRAO, K:CIR_K, box:gUI.cirCores, cores:cirCoresRender, visivel: GF.vista === 'projetos',
    rot:{esp:['Espessura do círculo', 'Grossura da borda do círculo de cada projeto'], op:['Opacidade do círculo', 'Quanto a borda aparece sobre o mapa'],
         fundo:['Fundo dos círculos', 'Opacidade do fundo de cada círculo (0 % = sem fundo)']},
    dicaPadrao:'Volta traço, espessura, opacidades e cores dos círculos ao padrão',
    limpa: () => { for (const k of ['anel', 'fundo', 'off']) for (const p of Object.keys(CIR_COR[k])) delete CIR_COR[k][p]; }});
}
/* grade de cores (anéis ou círculos): nome, cor da borda, cor do fundo e olho do fundo; sem escolha, a amostra mostra
   o padrão (contorno tracejado = automático). itens = [{key, l, anel, fundo}] (anel/fundo = a cor automática) */
function coresGrade(box, itens, COR, salva, redesenha){
  box.replaceChildren(h('span'), h('span', {class:'cab'}, 'Borda'), h('span', {class:'cab'}, 'Fundo'), h('span'));
  for (const it of itens){
    const k = it.key;
    const cor = (tipo, auto, nome) => h('input', {type:'color', class:'lgcor' + (COR[tipo][k] ? '' : ' auto') + (tipo === 'fundo' && COR.off[k] ? ' off' : ''),
      value: COR[tipo][k] || auto, title: COR[tipo][k] ? 'Trocar a cor ' + nome + ' de ' + it.l : 'Cor ' + nome + ' de ' + it.l + ' (padrão) — clique para escolher outra',
      'aria-label':'Cor ' + nome + ' de ' + it.l,
      oninput: e => { COR[tipo][k] = e.target.value; e.target.classList.remove('auto'); salva(); cosRequest(); }});
    const on = !COR.off[k];
    box.append(h('span', {class:'nm', title:it.l}, it.l), cor('anel', it.anel, 'da borda'), cor('fundo', it.fundo, 'do fundo'),
      h('button', {type:'button', class:'lgeye', 'aria-pressed':String(on), 'aria-label':'Fundo de ' + it.l,
        title: on ? 'Esconder o fundo de ' + it.l : 'Mostrar o fundo de ' + it.l,
        onclick: () => { COR.off[k] = on; salva(); redesenha(true); cosRequest(); }}, ico(on ? 'eye' : 'eye-off')));
  }
}
/* projetos visíveis, do maior para o menor; sem mudança na lista nem pedido (força), a grade fica (um seletor de cor
   aberto fecharia) */
function cirCoresRender(forca){
  if (!gUI || !gUI.cirCores) return;
  const cnt = new Map();
  for (const n of gVN) if (n.projeto) cnt.set(n.projeto, (cnt.get(n.projeto) || 0) + 1);
  const ps = [...cnt.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'pt-BR')).map(e => e[0]);
  const sig = ps.join('|');
  if (!forca && gUI.cirCores._sig === sig) return;
  gUI.cirCores._sig = sig;
  coresGrade(gUI.cirCores, ps.map(p => ({key:p, l:pjNome(p), anel:pjCor(p), fundo:pjCor(p)})), CIR_COR, cirCorSave, cirCoresRender);
}
/* grade de cores por camada; sem escolha, a amostra mostra o padrão do tema (contorno tracejado = automático) */
function camCoresRender(){
  if (!gUI || !gUI.camCores) return;
  COS.pal = null;
  const P = cosPalette();
  coresGrade(gUI.camCores, CAMADAS.map((c, k) => ({key:k, l:c.l, anel:P.edgeFlat, fundo:P.cam[k]})), CAM_COR, camCorSave, camCoresRender);
}
/* seção "Tela" do painel lateral (como a do Obsidian): aparência e desenho; as forças ficam na caixa do mapa */
function telaSec(){
  const row = (label, title, min, max, val, step, fmt, on) => {
    const out = h('output', {class:'gfval'}, fmt(val));
    const inp = h('input', {type:'range', min:String(min), max:String(max), step:String(step), value:String(val), 'aria-label':label, 'aria-valuetext':fmt(val)});
    inp.addEventListener('input', () => { const v = +inp.value; out.textContent = fmt(v); inp.setAttribute('aria-valuetext', fmt(v)); on(v); });
    return h('label', {class:'tlrow', title:title}, h('span', null, label), inp, out);
  };
  const x2 = v => v.toFixed(2).replace('.', ','), pct = v => Math.round(v * 100) + '%';
  const guarda = (k, v) => { try { localStorage.setItem(k, String(v)); } catch (e) {} };
  return h('section', {class:'gfsec', 'aria-label':'Tela'}, h('h3', null, 'Tela'),
    h('div', {class:'tlgrid'},
    seg('Vista', [{v:'livre', l:'Livre'}, {v:'camadas', l:'Camadas'}, {v:'projetos', l:'Projetos'}], GF.vista,
      v => {
        GF.vista = v; guarda('vault-panel:vista', v);
        if (gUI.camSec) gUI.camSec.hidden = v !== 'camadas';
        if (gUI.cirSec) gUI.cirSec.hidden = v !== 'projetos';
        gVistaForcas(); COS.n = 0; gApply(0.9, true);
      }),
    seg('Aparência', [{v:'estrelas', l:'Estrelas'}, {v:'pontos', l:'Pontos'}], GF.apar,
      v => { GF.apar = v; guarda('vault-panel:aparencia', v); cosRequest(); }),
    seg('Rótulos', [{v:'nenhum', l:'Sem'}, {v:'foco', l:'No foco'}, {v:'principais', l:'Principais'}], GF.rot,
      v => { GF.rot = v; guarda('vault-panel:rotulos', v); cosRequest(); }),
      row('Tamanho dos nós', 'Multiplica o tamanho de cada nó (em Pontos, o tamanho segue o número de ligações, como no Obsidian)',
        0.3, 4, GF.tam, 0.05, x2, v => { GF.tam = v; guarda('vault-panel:tamanho-nos', v); cosRequest(); }),
      row('Tamanho dos rótulos', 'Tamanho do texto dos nomes no mapa', 8, 20, GF.rotTam, 1, v => v + ' px',
        v => { GF.rotTam = v; guarda('vault-panel:rotulos-tam', v); cosRequest(); }),
      row('Grossura dos links', 'Espessura das ligações no estado normal (as do doc sob o ponteiro ou selecionado não mudam)', 0.2, 5, GF.gross, 0.05, x2,
        v => { GF.gross = v; guarda('vault-panel:grossura-links', v); cosRequest(); }),
      row('Luminosidade', 'Brilho das estrelas, dos filamentos e do fundo', 0.2, 2, LUZ, 0.01, pct,
        v => { LUZ = v; prefSet('vault-panel:luz', Math.round(v * 100)); cosRequest(); }),
      row('Movimento', 'Velocidade do giro, do balanço, da respiração e da cintilação (0 % = parado)', 0, 2, MOV, 0.01, pct,
        v => { MOV = v; prefSet('vault-panel:mov', Math.round(v * 100)); cosRequest(); })),
    gUI.pinAll = h('button', {type:'button', class:'btn tlpin', hidden:true, onclick: pinTodos}, ico('rotate-ccw'), h('span')));
}
/* bolinha de cor dos anexos (linha "Anexos" da seção Mostrar): padrão = cor do projeto, até alguém escolher */
function corAnexo(){
  const auto = !PC.__anexos;
  return h('input', {type:'color', class:'lgcor' + (auto ? ' auto' : ''), value: PC.__anexos || '#a0c93f', 'data-f':'c:__anexos',
    title: auto ? 'Anexos na cor do projeto (padrão) — clique para dar uma cor própria' : 'Trocar a cor dos anexos',
    'aria-label':'Cor dos anexos', oninput: e => pcTrocar('__anexos', e.target.value), onchange: () => gLegendRender()});
}
/* busca do universo (combobox): até 8 docs mais centrais (PageRank) que casam com todas as palavras */
function cosBusca(){
  const st = {res: [], k: -1};
  const lista = h('ul', {class:'fres', id:'fres', role:'listbox', 'aria-label':'Docs encontrados', hidden:true});
  const inp = h('input', {type:'search', placeholder:'Buscar doc no mapa…', 'aria-label':'Buscar doc no mapa', role:'combobox',
    'aria-controls':'fres', 'aria-expanded':'false', 'aria-autocomplete':'list', autocomplete:'off'});
  const abre = on => { lista.hidden = !on; inp.setAttribute('aria-expanded', String(on)); };
  const acende = n => { if (gHover !== n){ gHover = n; cosRequest(); } };
  const marca = k => {
    st.k = k;
    [...lista.children].forEach((li, j) => li.setAttribute('aria-selected', String(j === k)));
    acende(st.res[k] || null);
  };
  const escolhe = n => { abre(false); gHover = null; gRevelar(n); };
  const desenha = () => {
    const words = fold(inp.value).split(/\s+/).filter(Boolean);
    st.res = words.length && G ? G.byPr.filter(n => words.every(w => n._hay.includes(w))).slice(0, 8) : [];
    st.k = -1;
    lista.replaceChildren(...(words.length && !st.res.length ? [h('li', {class:'vazio'}, 'Nenhum doc com esse nome')]
      : st.res.map((n, j) => h('li', {role:'option', 'aria-selected':'false', onmouseenter: () => marca(j),
          onmousedown: e => { e.preventDefault(); escolhe(n); }},
        grpSwatch(n), h('span', {class:'t', title:n.id}, n.lab), h('span', {class:'m'}, kindL(n))))));
    abre(words.length > 0);
    if (!st.res.includes(gHover)) acende(null);
  };
  inp.addEventListener('input', debounce(desenha, 100));
  inp.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){
      if (!st.res.length) return;
      e.preventDefault();
      marca((st.k + (e.key === 'ArrowDown' ? 1 : st.res.length - 1) + (st.k < 0 && e.key === 'ArrowUp' ? 1 : 0)) % st.res.length);
    } else if (e.key === 'Enter'){
      const n = st.res[Math.max(0, st.k)];
      if (n){ e.preventDefault(); escolhe(n); }
    } else if (e.key === 'Escape' && !lista.hidden){ e.preventDefault(); abre(false); acende(null); }
  });
  inp.addEventListener('focus', () => { if (inp.value.trim()) desenha(); });
  inp.addEventListener('blur', () => setTimeout(() => { abre(false); if (st.res.includes(gHover)) acende(null); }, 120));
  return h('div', {class:'fbusca', role:'search'}, inp, lista);
}
/* leva o doc à tela: desfaz o que o esconde (isolamento, projeto oculto, ADR órfão, anexo, recorte), seleciona e
   centraliza — o centro espera um quadro, porque um nó que estava oculto ainda não tem posição na tela */
function gRevelar(n){
  n = (G && G.byId.get(n.id)) || n;
  if (!gVis[n.i]){
    if (ISO.length) ISO.length = 0;
    if (n.projeto && PJ_OFF.has(n.projeto)){ PJ_OFF.delete(n.projeto); pjSave(); }
    if (gIsOrphanAdr(n) && !GF.orfaos){ GF.orfaos = true; prefSet('vault-panel:adrs-orfaos', 1); if (gUI.orfBox) gUI.orfBox.checked = true; }
    if (n.tipo === 'anexo' && !GF.anexos){ GF.anexos = true; prefSet('vault-panel:anexos', 1); }
    if (GF.q || GF.tipo || GF.area || GF.conj) gClearFilters(); else gApply(0.3, true);
    gAutoFit = false;
  }
  gSelect(n.id);
  requestAnimationFrame(() => requestAnimationFrame(() => gCenter(n)));
}
/* temas: Noite (padrão), Papel, Planta, Névoa, Grafite; aplicado no <head> antes de pintar, escolhido no menu do pé da lateral */
const TEMAS = [{id:'escuro', nome:'Noite'}, {id:'claro', nome:'Papel'}, {id:'planta', nome:'Planta'}, {id:'nevoa', nome:'Névoa'}, {id:'grafite', nome:'Grafite'}];
/* textura = o padrão sobre o fundo; cada tema guarda a sua (padrão: Noite e Grafite liso, Papel e Planta quadriculado, Névoa pontos) */
const TEXTURAS = [{id:'quadriculado', nome:'Quadriculado'}, {id:'grade', nome:'Grade'}, {id:'pontos', nome:'Pontos'},
  {id:'diagonais', nome:'Diagonais'}, {id:'linho', nome:'Linho'}, {id:'granulado', nome:'Granulado'}, {id:'liso', nome:'Liso'}];
const TEX_PADRAO = {escuro:'liso', claro:'quadriculado', planta:'quadriculado', nevoa:'pontos', grafite:'liso'};
function temaAtual(){ return document.documentElement.dataset.tema || 'escuro'; }
function temaPlano(){ return temaAtual() !== 'escuro'; }
function texturaDe(t){
  let x = null;
  try { x = localStorage.getItem('vault-panel:textura:' + t); } catch (e) {}
  return TEXTURAS.some(o => o.id === x) ? x : TEX_PADRAO[t];
}
const temaBtn = document.getElementById('tema-btn'), temaMenu = document.getElementById('tema-menu');
function temaBotao(){
  const t = TEMAS.find(x => x.id === temaAtual()) || TEMAS[0], x = TEXTURAS.find(o => o.id === document.documentElement.dataset.textura);
  temaBtn.replaceChildren(ico('palette'), h('span', null, 'Tema'));
  temaBtn.title = 'Tema: ' + t.nome + (x ? ' · textura: ' + x.nome : '');
  temaBtn.setAttribute('aria-label', temaBtn.title);
}
function temaAplicar(id){
  if (id === 'escuro') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = id;
  document.documentElement.dataset.textura = texturaDe(id);
  try { localStorage.setItem('vault-panel:tema', id); } catch (e) {}
  COS.pal = null; COS.sky = null; COS.spr.clear(); VIS_CACHE.clear();
  if (G) G.nodes.forEach(n => { n._c = null; });
  temaBotao(); camCoresRender(); cirCoresRender(true); cosRequest();
}
function texturaAplicar(x){
  document.documentElement.dataset.textura = x;
  try { localStorage.setItem('vault-panel:textura:' + temaAtual(), x); } catch (e) {}
  temaBotao();
}
function temaFechar(foco){
  if (temaMenu.hidden) return;
  temaMenu.hidden = true; temaBtn.setAttribute('aria-expanded', 'false');
  document.removeEventListener('pointerdown', temaFora, true);
  if (foco) temaBtn.focus({preventScroll:true});
}
function temaFora(e){ if (!temaMenu.contains(e.target) && !temaBtn.contains(e.target)) temaFechar(false); }
/* o menu fica aberto ao escolher (para comparar); Esc, Tab ou clique fora fecham */
function temaMenuRender(foco){
  const at = temaAtual(), ax = document.documentElement.dataset.textura;
  const item = (k, o, on, sw, pick) => h('button', {type:'button', role:'menuitemradio', 'aria-checked':String(on), 'data-k':k + ':' + o.id,
    onclick: () => { pick(o.id); temaMenuRender(k + ':' + o.id); }}, sw, o.nome);
  temaMenu.replaceChildren(
    h('div', {class:'tmgrp', role:'group', 'aria-label':'Tema'}, h('h3', {'aria-hidden':'true'}, 'Tema'),
      ...TEMAS.map(t => item('t', t, t.id === at, h('span', {class:'tsw', 'data-t':t.id, 'aria-hidden':'true'}), temaAplicar))),
    h('div', {class:'tmgrp', role:'group', 'aria-label':'Textura'}, h('h3', {'aria-hidden':'true'}, 'Textura'),
      ...TEXTURAS.map(x => item('x', x, x.id === ax, h('span', {class:'txsw', 'data-x':x.id, 'aria-hidden':'true'}), texturaAplicar))));
  const alvo = (foco && temaMenu.querySelector('[data-k="' + foco + '"]')) || temaMenu.querySelector('[aria-checked="true"]') || temaMenu.querySelector('button');
  alvo.focus({preventScroll:true});
}
function temaAbrir(){
  temaMenu.hidden = false; temaBtn.setAttribute('aria-expanded', 'true');
  temaMenuRender(null);
  document.addEventListener('pointerdown', temaFora, true);
}
temaBtn.addEventListener('click', () => temaMenu.hidden ? temaAbrir() : temaFechar(true));
temaMenu.addEventListener('keydown', e => {
  const bs = [...temaMenu.querySelectorAll('button')], i = bs.indexOf(document.activeElement);
  if (e.key === 'Escape' || e.key === 'Tab'){ e.preventDefault(); temaFechar(true); }
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length].focus(); }
  else if (e.key === 'Home' || e.key === 'End'){ e.preventDefault(); bs[e.key === 'Home' ? 0 : bs.length - 1].focus(); }
});
temaBotao();
/* tela cheia (some o menu, a moldura e a lateral; pede também a tela cheia do navegador) e lateral recolhida (guardada) */
const TELA = {cheia:false, recolhida: (() => { try { return localStorage.getItem('vault-panel:lateral-recolhida') === '1'; } catch (e) { return false; } })()};
function telaBotoes(){
  if (!gUI) return;
  if (gUI.cheia){
    const t = TELA.cheia ? 'Sair da tela cheia (Esc)' : 'Tela cheia';
    gUI.cheia.replaceChildren(ico(TELA.cheia ? 'minimize' : 'maximize'));
    gUI.cheia.title = t; gUI.cheia.setAttribute('aria-label', t); gUI.cheia.setAttribute('aria-pressed', String(TELA.cheia));
  }
  if (gUI.lateral){
    const t = TELA.recolhida ? 'Mostrar a coluna lateral' : 'Recolher a coluna lateral';
    gUI.lateral.replaceChildren(ico(TELA.recolhida ? 'panel-left-open' : 'panel-left-close'));
    gUI.lateral.title = t; gUI.lateral.setAttribute('aria-label', t); gUI.lateral.setAttribute('aria-expanded', String(!TELA.recolhida));
  }
}
function telaCheia(on){
  TELA.cheia = !!on;
  document.documentElement.classList.toggle('tela-cheia', TELA.cheia);
  const de = document.documentElement;
  if (TELA.cheia && !document.fullscreenElement && de.requestFullscreen) de.requestFullscreen().catch(() => {});
  if (!TELA.cheia && document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {});
  telaBotoes();
}
function lateralRecolher(on){
  TELA.recolhida = !!on;
  const f = document.getElementById('foco');
  if (f) f.classList.toggle('recolhida', TELA.recolhida);
  try { localStorage.setItem('vault-panel:lateral-recolhida', TELA.recolhida ? '1' : '0'); } catch (e) {}
  telaBotoes();
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && TELA.cheia) telaCheia(false); });
document.addEventListener('keydown', e => {   // Esc sai da tela cheia quando o navegador não entrou nela (gaveta aberta tem prioridade)
  if (e.key !== 'Escape' || !TELA.cheia || document.fullscreenElement || document.documentElement.classList.contains('noscroll')) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  telaCheia(false);
});
function renderFoco(){
  if (!fUI){
    const col = h('aside', {class:'fcol', id:'f-lateral', 'aria-label':'Legenda do mapa'});
    /* engrenagem copiada do geomarketing (app/geo/web/src/painel/TituloDaEngrenagem.tsx), mesmo desenho */
    const gsvg = sv('svg', {class:'marca__engrenagem', viewBox:'0 0 24 24', width:'22', height:'22', 'aria-hidden':'true', focusable:'false'});
    gsvg.appendChild(sv('path', {fill:'currentColor', d:'M19.14 12.94a7.43 7.43 0 0 0 .05-.94 7.43 7.43 0 0 0-.05-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.63-.94l-.36-2.54A.5.5 0 0 0 13.9 2h-3.8a.5.5 0 0 0-.49.42l-.36 2.54c-.59.24-1.13.56-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.48a.5.5 0 0 0 .12.64l2.03 1.58a7.43 7.43 0 0 0 0 1.88l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.38 1.04.7 1.63.94l.36 2.54a.5.5 0 0 0 .49.42h3.8a.5.5 0 0 0 .49-.42l.36-2.54c.59-.24 1.13-.56 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z'}));
    const htxt = h('span', {class:'marca__texto'}, 'AI Second Brain'), h1 = h('h1', {class:'marca__titulo', 'aria-busy':'false'}, htxt);
    const gear = h('button', {type:'button', class:'marca__botao', 'aria-label':'Configurações', title:'Configurações do grafo: filtros, tela e forças',
      'aria-controls':'g-config', 'aria-expanded':'false', onclick: () => { if (gUI && gUI.cfgSet) gUI.cfgSet(gUI.force.hidden); }}, gsvg);
    const head = h('div', {class:'fhead marca'}, h1, gear);
    fUI = {col:col, head:head, h1:h1, htxt:htxt, gear:gear, gsvg:gsvg, sub:h('p', {class:'fsub'}), busca:cosBusca(), leg:h('div', {class:'lg'}), map:h('div', {class:'fmap'})};
    col.append(head, fUI.sub, fUI.busca, fUI.leg);
    document.getElementById('p-grafo').replaceChildren(h('div', {id:'foco', class: TELA.recolhida ? 'recolhida' : null}, col, fUI.map));
  }
  placeLive(); engSync();
  if (!GR){ fUI.sub.textContent = ''; fUI.leg.replaceChildren(h('p', {class:'empty'}, 'A legenda aparece quando o grafo terminar de montar.')); }
  fGraphInit();
}
function fGraphInit(){
  if (!GR){ gEmptyRender(fUI.map); return; }
  if (!gUI){
    /* o motor monta no contêiner oculto (tamanho 0): parte do tamanho da área do mapa para o zoom inicial */
    const r = fUI.map.getBoundingClientRect();
    gW = r.width; gH = r.height; gDpr = window.devicePixelRatio || 1;
    if (!gTf && HAS_D3) gTf = d3.zoomIdentity.translate(gW / 2, gH / 2).scale(0.35);
    renderGrafo();
    if (!gUI) return;
  }
  if (gUI.wrap.parentNode !== fUI.map) fUI.map.replaceChildren(gUI.wrap, gUI.panel);
  gSize(); gPanelRender(); gLegendRender(); gDraw();
}
function fPassa(s){
  if (!FC.q) return true;
  const q = fold(FC.q);
  return fold(s.titulo).indexOf(q) >= 0 || fold(s.slug).indexOf(q) >= 0;
}
let saUI = null;
function renderAbertas(){
  const host = document.getElementById('v-kanban');
  if (!saUI){
    host.replaceChildren();
    const arq = h('input', {type:'checkbox', onchange: e => {
      SA.arq = e.target.checked;
      try { localStorage.setItem('vault-panel:kanban-arquivadas', SA.arq ? '1' : '0'); } catch (err) {}
      saRender();
    }});
    arq.checked = SA.arq;
    saUI = {count: h('span', {class:'count', 'aria-live':'polite'}), board: h('div', {class:'saboard'})};
    host.append(h('div', {class:'filters'}, searchEl('Filtrar specs…', FC.q, v => { FC.q = v; saRender(); }),
        h('label', {class:'chk'}, arq, 'Incluir arquivadas em Finalizadas'), saUI.count),
      saUI.board,
      h('p', {class:'caption'}, 'Clique numa spec para ver o andamento; o botão ', ico('orbit'), ' leva até ela no grafo.'));
  }
  saRender();
}
function saRender(){
  if (!saUI) return;
  const ord = (a, b) => pctOf(b) - pctOf(a) || (a.dias_parada || 0) - (b.dias_parada || 0) || a.titulo.localeCompare(b.titulo, 'pt-BR');
  const recente = (a, b) => String(b.arquivado_em || b.ultima_atividade || '').localeCompare(String(a.arquivado_em || a.ultima_atividade || '')) ||
    a.titulo.localeCompare(b.titulo, 'pt-BR');
  const grupos = F_GROUPS.map(g => ({g:g, todas:D.specs.filter(g.f)}))
    .map(x => ({g:x.g, n:x.todas.length, rows:x.todas.filter(fPassa).sort(x.g.k === 'fim' ? recente : ord)}));
  const fora = D.specs.filter(s => !s.arquivada && !F_GROUPS.some(g => g.f(s)));
  const nEst = fora.filter(s => s.status === 'estudo' || s.status === 'guia').length, nSem = fora.length - nEst;
  const nArq = D.specs.filter(s => s.arquivada).length;
  saUI.count.textContent = grupos.map(x => plural(x.n, x.g.um, x.g.varios)).join(' · ') +
    (!SA.arq && nArq ? ' (+' + nfmt(nArq) + ' arquivadas)' : '') +
    (fora.length ? ' · fora do quadro: ' + [nEst ? plural(nEst, 'estudo ou guia', 'estudos e guias') : null, nSem ? plural(nSem, 'sem status', 'sem status') : null].filter(Boolean).join(', ') : '');
  saUI.board.replaceChildren(...grupos.map(x => {
    const sec = h('section', {class:'sacol', 'aria-label':x.g.l},
      h('h2', null, swatch(x.g.st), x.g.l, h('span', {class:'cnt'}, nfmt(x.rows.length))));
    if (!x.rows.length) sec.appendChild(h('p', {class:'empty'}, FC.q ? 'Nada casa com o filtro.' : 'Nenhuma.'));
    x.rows.forEach(s => sec.appendChild(saItem(s)));
    return sec;
  }));
}
function saItem(s){
  const gid = specGid(s.slug), noGrafo = !(G && G.byId.has(gid)), p = s.andamento_pct, t = shortTitle(s.titulo);
  return h('div', {class:'fitem'},
    h('button', {type:'button', class:'fpick', title:'Andamento da spec', onclick: e => openSpec(s.slug, e.currentTarget)},
      h('span', {class:'ft'}, t),
      h('span', {class:'fmeta'},
        p == null ? h('span', {class:'dim'}, s.arquivada ? 'arquivada' : 'sem estimativa') :
          h('span', {class:'fbar', role:'img', 'aria-label':p + '% de andamento'}, h('span', {style:'width:' + Math.max(2, p) + '%'})),
        p == null ? null : h('span', {class:'fp'}, (s.andamento_fonte === '_INDEX' ? '~' : '') + p + '%'),
        s.arquivada && p != null ? h('span', {class:'dim'}, 'arquivada') : null,
        h('span', {class:'fd' + (s.parada ? ' warn' : ''), title: s.dias_parada == null ? null : 'Sem atividade há ' + s.dias_parada + ' dias'},
          s.dias_parada == null ? '' : (s.dias_parada === 0 ? 'hoje' : s.dias_parada + ' d')))),
    h('button', {type:'button', class:'btn ic fmore', disabled: noGrafo || null, 'aria-label':'Ver ' + t + ' no grafo',
      title: noGrafo ? 'Esta spec ainda não está no grafo' : 'Ver no grafo',
      onclick: () => { show('grafo'); gSelect(gid, {center:true}); }}, ico('orbit')));
}

/* ════════════════ abas, cabeçalho e rodapé ════════════════ */
const TABS = [{id:'grafo', l:'Grafo do vault', c:'Grafo', i:'orbit', f:renderFoco},
              {id:'specs', l:'Specs', c:'Specs', i:'square-kanban', f:renderSpecsPage},
              {id:'linha', l:'Linha do tempo', c:'Linha', i:'chart-gantt', f:renderLinha},
              {id:'adrs', l:'ADRs', c:'ADRs', i:'scroll-text', f:renderAdrs},
              {id:'notas', l:'Anotações', c:'Notas', i:'notebook-pen', f:renderNotas}];
let active = 'specs';
const nav = document.getElementById('tabs');
TABS.forEach((t, i) => {
  // item do menu: ícone + rótulo curto; o nome acessível (e a dica) é o longo
  const b = h('button', {type:'button', role:'tab', id:'tab-' + t.id, 'aria-controls':'p-' + t.id, 'aria-label':t.l, title:t.l, onclick: () => show(t.id)},
    ico(t.i), h('span', {'aria-hidden':'true'}, t.c));
  b.addEventListener('keydown', e => {
    const nx = e.key === 'ArrowDown' || e.key === 'ArrowRight', pv = e.key === 'ArrowUp' || e.key === 'ArrowLeft';
    if (!nx && !pv) return;
    e.preventDefault();
    const j = (i + (nx ? 1 : TABS.length - 1)) % TABS.length;
    show(TABS[j].id); document.getElementById('tab-' + TABS[j].id).focus();
  });
  nav.appendChild(b);
});
function show(id){
  if (!TABS.some(t => t.id === id)) id = 'grafo';
  if (active === 'grafo' && id !== 'grafo') gPause();
  active = id; hideTip();
  PANEL.classList.toggle('is-uni', id === 'grafo');  // antes de desenhar: o tamanho do mapa depende disso
  TABS.forEach(t => {
    const b = document.getElementById('tab-' + t.id);
    b.setAttribute('aria-selected', String(t.id === id)); b.tabIndex = t.id === id ? 0 : -1;
    document.getElementById('p-' + t.id).hidden = t.id !== id;
  });
  TABS.find(t => t.id === id).f();
  placeLive();
  try { history.replaceState(null, '', '#' + id); } catch (e) {}
}
addEventListener('hashchange', () => { const id = (location.hash || '').slice(1); if (id && id !== active) show(id); });
const foot = document.getElementById('foot');
/* título = seletor de projeto (ao vivo): specs, ADRs e anotações do projeto escolhido; o grafo segue o vault inteiro */
const BASE_PROJ = D.projeto || '';
let PROJ = (() => { try { return localStorage.getItem('vault-panel:projeto') || ''; } catch (e) { return ''; } })();
const projSel = document.getElementById('proj');
function projUrl(){ return 'data.json' + (PROJ && PROJ !== BASE_PROJ ? '?projeto=' + encodeURIComponent(PROJ) : ''); }
function projFill(){
  const lista = D.projetos && D.projetos.length ? D.projetos : [D.projeto || ''], cur = D.projeto || BASE_PROJ;
  projSel.replaceChildren(...lista.map(p => h('option', {value:p, selected: p === cur || null}, p)));
  projSel.value = cur;
  projSel.disabled = !(BOOT.modo === 'ao-vivo' && /^https?:$/.test(location.protocol)) || lista.length < 2;
  document.title = 'Andamento do ' + cur;
}
projSel.addEventListener('change', () => {
  PROJ = projSel.value;
  try { localStorage.setItem('vault-panel:projeto', PROJ); } catch (e) {}
  liveFetch('s', true);
});
function drawChrome(){
  projFill();
  const R = D.resumo, gen = D.gerado_em || '';
  document.getElementById('lead').textContent =
    nfmt(R.specs_abertas) + ' specs abertas · ' + nfmt(R.specs_arquivadas) + ' arquivadas · ' + nfmt(R.adrs_total) + ' ADRs · ' +
    plural(R.notas_total, 'anotação', 'anotações') + (R.notas_pendencias ? ' (+' + plural(R.notas_pendencias, 'marcador', 'marcadores') + ' de pendências)' : '') +
    ' — gerado em ' + br(gen.slice(0, 10)) + ' às ' + gen.slice(11, 16);
  foot.replaceChildren();
  foot.appendChild(h('p', null, 'Gerado em ' + br(gen.slice(0, 10)) + ' às ' + gen.slice(11, 16) + ' (' + D.fuso + ') em ' +
    String(D.tempo_s).replace('.', ',') + ' s' + (D.com_historico ? '' : ' · sem histórico git (modo --no-history)') + '.'));
  if (R.git_erros && R.git_erros.length)
    foot.appendChild(h('p', null, h('b', null, 'Atenção: '), R.git_erros.length + ' chamada(s) ao git falharam e o histórico está incompleto (' +
      R.git_erros.slice(0, 3).join(' · ') + ').'));
  foot.appendChild(h('p', null, 'Fontes: ', h('code', null, D.fontes.vault), ' (01_Specs, 00_Context/_INDEX.md, 02_Memory/ADR-*, 02_Memory/_inbox, 04_Anotações)',
    D.com_historico ? [' · histórico das specs: ', h('code', null, D.fontes.historico_specs), ' e ', h('code', null, D.fontes.historico_vault),
      ' · notas já consolidadas: ', h('code', null, D.fontes.inbox_git)]
      : ' · sem histórico git (só o projeto principal tem a cópia do vault no repo)',
    ' · grafo: ', h('code', null, 'vault_graph.py'), '.'));
  foot.appendChild(h('p', null, 'Ao vivo: ', h('code', null, './vault-panel.sh open'), ' (servidor local em 127.0.0.1, atualiza sozinho). Retrato: ',
    h('code', null, 'python3 vault_status.py'), ' na raiz de ', h('code', null, D.fontes.repo),
    ' (', h('code', null, '--no-history'), ' e ', h('code', null, '--no-graph'), ' = modos rápidos; ', h('code', null, '--json CAMINHO'), ' exporta o modelo de dados).'));
}

/* ════════════════ ao vivo (servidor local, SSE) × retrato (arquivo) ════════════════ */
const LIVE = BOOT.modo === 'ao-vivo' && /^https?:$/.test(location.protocol) && typeof EventSource === 'function';
const liveEl = document.getElementById('live');
const liveHome = liveEl.parentNode;
/* o indicador ao vivo fica no cabeçalho; na aba Grafo (sem cabeçalho), no topo da coluna das specs */
function placeLive(){
  const dest = active === 'grafo' && fUI ? fUI.map : liveHome;   // aba Grafo: sobre o mapa, canto inferior direito
  if (liveEl.parentNode !== dest) dest.appendChild(liveEl);
}
/* engrenagem do cabeçalho = indicador de ocupado, cópia do TituloDaEngrenagem do geomarketing do bi19
   (app/geo/web/src/painel/TituloDaEngrenagem.tsx + puxarTitulo.ts): gira no sentido horário e enrola uma linha
   invisível que puxa o título até ele sumir atrás dela, letra por letra; sumida a última, inverte e devolve. Ocupado
   acabou no meio: inverte de onde está (nunca salta). Movimento reduzido: parada. Ocupado = buscando dados, grafo
   montando ou recalculando, ou sem contato com o servidor */
const ENG = {p:{avanco:0, sentido:0}, raf:null, oc:false, perc:0};
const ENG_PERNA_MS = 1200, ENG_CARRETEL_PX = 8, ENG_SUMICO = 0.3;   // perna = puxar ou devolver; sumiço = fração do ícone
function engOcupado(){
  return !!(busy.s || busy.g || GR_EST === 'pendente' || GR_EST === 'recalculando' || (LIVE && liveConn !== 'ao-vivo'));
}
function engProximo(a, dt, oc){
  let avanco = a.avanco, sentido = a.sentido;
  if (sentido === 0){ if (!oc) return a; sentido = 1; }
  if (sentido === 1 && !oc) sentido = -1;          // interrompido: devolve de onde está
  avanco += sentido * dt / ENG_PERNA_MS;
  if (avanco >= 1) return {avanco:1, sentido:-1};  // sumiu a última letra: inverte
  if (avanco <= 0) return {avanco:0, sentido: oc ? 1 : 0};
  return {avanco, sentido};
}
function engSync(){
  ENG.oc = engOcupado();
  if (!fUI || !fUI.h1) return;
  const h1 = fUI.h1, span = fUI.htxt, svg = fUI.gsvg;
  h1.setAttribute('aria-busy', String(ENG.oc));
  if (!ENG.oc || ENG.raf !== null || RM || !h1.getClientRects().length) return;   // lateral oculta: liga quando voltar
  const ic = svg.getBoundingClientRect(), sumico = ic.left + ic.width * ENG_SUMICO;
  ENG.perc = Math.max(0, sumico - span.getBoundingClientRect().left);
  h1.style.clipPath = 'inset(-4px ' + (-(sumico - h1.getBoundingClientRect().right)) + 'px -4px 0)';
  let antes = performance.now();
  const passo = agora => {
    const dt = Math.min(agora - antes, 50);   // aba em segundo plano não dá salto
    antes = agora;
    ENG.p = engProximo(ENG.p, dt, ENG.oc);
    const a = ENG.p.avanco, d = a * a * (3 - 2 * a) * ENG.perc;   // partida e chegada suaves
    span.style.transform = 'translateX(' + d + 'px)';
    svg.style.transform = 'rotate(' + (d / ENG_CARRETEL_PX * 180 / Math.PI) + 'deg)';
    if (ENG.p.sentido === 0){ ENG.raf = null; span.style.transform = svg.style.transform = h1.style.clipPath = ''; return; }
    ENG.raf = requestAnimationFrame(passo);
  };
  ENG.raf = requestAnimationFrame(passo);
}
let liveConn = LIVE ? 'conectando' : 'retrato', es = null, lastMsg = 0, lastV = null, flashT = null;
const busy = {s:false, g:false}, again = {s:false, g:false};
function agoTxt(iso){
  const sec = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  if (!isFinite(sec)) return '';
  if (sec < 60) return 'há ' + sec + ' s';
  const m = Math.floor(sec / 60);
  if (m < 60) return 'há ' + m + ' min';
  const hh = Math.floor(m / 60);
  return 'há ' + hh + ' h' + (m % 60 ? ' ' + (m % 60) + ' min' : '');
}
/* estado do indicador (cabeçalho e topo da gaveta): "atualizado há Xs" enquanto a mudança é recente;
   depois "sem mudanças há X" — reconstrução que não mudou nada não gera versão, e o servidor segue conferindo */
function liveState(){
  const gen = D.gerado_em || '';
  const quando = br(gen.slice(0, 10)) + ' ' + gen.slice(11, 19);
  if (!LIVE)
    return {cls:'off', title:'Retrato (arquivo estático): os dados são de ' + br(gen.slice(0, 10)) + ' ' + gen.slice(11, 16) +
      '. Para o painel ao vivo, rode na raiz do repo: ./vault-panel.sh open',
      kids: () => [h('span', null, 'retrato de ' + br(gen.slice(0, 10)) + ' ' + gen.slice(11, 16) + ' — para ao vivo: ', h('code', null, './vault-panel.sh open'))]};
  if (liveConn === 'ao-vivo'){
    const erro = lastV && lastV.status_erro;
    const idade = (Date.now() - Date.parse(gen)) / 1000;
    const contato = lastMsg ? Math.max(0, Math.round((Date.now() - lastMsg) / 1000)) : null;
    const txt = erro ? 'ao vivo · falha ao atualizar' : 'ao vivo · ' + (idade < 60 ? 'atualizado ' : 'sem mudanças ') + agoTxt(gen);
    return {cls: erro ? 'wait' : 'on',
      title: (erro ? 'A última reconstrução falhou (' + erro + ') — o painel mostra os dados anteriores; veja ./vault-panel.sh status. ' : '') +
        'Última mudança nos dados: ' + quando + '. O servidor local confere o vault a cada 2 s (varredura completa a cada 60 s)' +
        (contato != null ? '; último contato há ' + contato + ' s.' : '.'),
      kids: () => [h('span', null, txt)]};
  }
  return {cls:'wait', title:'Sem contato com o servidor local; tentando de novo. Para subir: ./vault-panel.sh start',
    kids: () => [h('span', null, liveConn === 'conectando' ? 'conectando…' : 'reconectando…')]};
}
function liveRender(){
  const st = liveState();
  for (const el of [liveEl, drLiveEl]){
    if (!el) continue;
    el.className = 'live ' + st.cls + (flashT ? ' flash' : '');
    el.title = st.title;
    el.replaceChildren(h('span', {class:'ld', 'aria-hidden':'true'}), ...st.kids());
  }
  engSync();
}
function liveFlash(){
  clearTimeout(flashT);
  flashT = setTimeout(() => { flashT = null; liveEl.classList.remove('flash'); if (drLiveEl) drLiveEl.classList.remove('flash'); }, 1400);
  liveEl.classList.add('flash'); if (drLiveEl) drLiveEl.classList.add('flash');
}
function liveCheck(){
  const v = lastV;
  if (!v) return;
  if (v.instancia !== D.instancia || v.versao_status !== D.versao) liveFetch('s');
  if (v.versao_grafo > 0 && (!GR || v.instancia !== GR.instancia || v.versao_grafo !== GR.versao)) liveFetch('g');
}
async function liveFetch(k, force){
  if (busy[k]){ again[k] = true; return; }
  busy[k] = true; engSync();
  try {
    const r = await fetch(k === 's' ? projUrl() : 'graph.json', {cache:'no-store'});
    if (r.ok){
      const data = await r.json();
      /* outro projeto: o servidor devolve o mesmo modelo enquanto nada muda — só redesenha se mudou */
      const novo = k !== 's' || force || data.gerado_em !== D.gerado_em || data.projeto !== D.projeto;
      if (k === 's'){ if (novo) applyStatus(data); } else applyGraph(data);
      if (novo && (k === 's' || active === 'grafo')) liveFlash();
      liveRender();
    }
  } catch (e) { /* servidor caiu no meio: o EventSource reconecta e o próximo aviso tenta de novo */ }
  finally { busy[k] = false; engSync(); if (again[k]){ again[k] = false; liveCheck(); } }
}
function onVersao(v){
  lastV = v; lastMsg = Date.now();
  liveConn = 'ao-vivo';
  if (v.grafo_estado !== GR_EST || (v.grafo_msg || '') !== (GR_MSG || '')){ GR_EST = v.grafo_estado; GR_MSG = v.grafo_msg || ''; if (GR) gStateRender(); else if (active === 'grafo') renderFoco(); }
  liveCheck();
  liveRender();
}
function liveConnect(){
  if (es){ try { es.close(); } catch (e) {} }
  es = new EventSource('events');
  es.addEventListener('versao', ev => { let v = null; try { v = JSON.parse(ev.data); } catch (e) {} if (v) onVersao(v); });
  es.addEventListener('ping', () => { lastMsg = Date.now(); if (liveConn !== 'ao-vivo'){ liveConn = 'ao-vivo'; liveRender(); }
    if (PROJ && PROJ !== BASE_PROJ) liveFetch('s'); });   // outro projeto: confere a cada ping (o aviso de versão é do principal)
  es.onerror = () => {
    if (liveConn !== 'reconectando'){ liveConn = 'reconectando'; liveRender(); }
    if (es.readyState === 2) setTimeout(liveConnect, 3000);     // CLOSED: o navegador desistiu — recria
  };
}
/* dados novos: troca D e redesenha preservando aba, filtros, busca, ordenação, gaveta aberta e rolagem */
function applyStatus(nd){
  const sy = PANEL.scrollTop;
  const drScroll = drawerEls ? drawerEls[1].scrollTop : 0;
  const drFocus = drFocusKey();
  D = nd; indexData(); drawChrome();
  specsStale = true;
  if (active === 'grafo') gPanelRender();
  else TABS.find(t => t.id === active).f();
  if (drawerSlug){
    if (SPEC.has(drawerSlug)) openSpec(drawerSlug, drawerOpener, {scroll: drScroll, focus: drFocus});
    else closeDrawer(true);
  }
  PANEL.scrollTop = sy;
}
/* altura do cabeçalho sticky → --hdr-h (scroll-margin dos saltos por scrollIntoView); 0 quando ele é estático (celular) */
const hdrEl = document.querySelector('header.top');
function hdrMeasure(){
  const sticky = getComputedStyle(hdrEl).position === 'sticky';
  document.documentElement.style.setProperty('--hdr-h', (sticky ? Math.ceil(hdrEl.getBoundingClientRect().height) : 0) + 'px');
}
if (typeof ResizeObserver === 'function') new ResizeObserver(hdrMeasure).observe(hdrEl);
indexData();
if (GR) gBuild();
drawChrome();
liveRender();
hdrMeasure();
if (LIVE){
  liveConnect();
  setInterval(() => {
    if (lastMsg && Date.now() - lastMsg > 45000){ lastMsg = Date.now(); liveConn = 'reconectando'; liveConnect(); }   // conexão muda (sem ping)
    liveRender();
  }, 1000);
}
addEventListener('resize', debounce(() => {
  hdrMeasure();
  if (active === 'linha') drawTimeline();
  else if (active === 'adrs') drawAdrs();
  else if (active === 'notas') drawNotas();
  else if (active === 'grafo'){ gSize(); gDraw(); }
  drawDrawerCharts();
}, 160));
show((location.hash || '').slice(1) || 'grafo');
if (LIVE && PROJ && PROJ !== BASE_PROJ) liveFetch('s', true);   // abre no projeto que a pessoa escolheu da última vez
})();
