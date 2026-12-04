// Utilitários já tipados (etapa 4b do ADR-096): o legado só os importa.
import { h, add, sv } from '../ui/dom';
import { ico } from '../ui/icons';
import { warnIcon } from '../ui/status';
import { hideTip } from '../ui/tooltip';
import '../ui/controls';
import { br } from '../lib/datas';
import { nfmt, plural, debounce } from '../lib/texto';
// Dados e modo ao vivo (etapa 4c): bindings vivos, trocados só pelos setters dos módulos.
import { LIVE } from '../data/boot';
import { D, ADR, setStatus } from '../data/status';
import { GR, GR_EST, GR_MSG, setGrafo, specGid } from '../data/grafo';
import { PROJ, BASE_PROJ, setProj } from '../data/projeto';
import { registrar as liveRegistrar, iniciar as liveIniciar, buscar as liveFetch } from '../data/aoVivo';
// Grafo (etapa 4d.1–2): configuração, modelo e recorte, forças, fixados.
import { prefSet } from '../lib/prefs';
import { GF } from '../graph/config';
import { gIsOrphanAdr } from '../graph/modelo';
import '../graph/forcas';
import { PIN, pinSave } from '../graph/fixados';
// Painéis em React (etapa 4e): ilhas montadas nos contêineres das abas.
import '../lib/obsidian';
import { ilhaDeNotas, ilhaDeAdrs, ilhaDeLinha, ilhaDeSpecs, ilhaDoNo, ilhaDaLegenda, ilhaDasConfiguracoes, ilhaDasFerramentas, ilhaDoIsolamento, ilhaDaBusca } from '../panels/ilhas';
import { criarDica, criarAlvo } from '../panels/sobreOMapa';
import { montarCabecalho, medirCabecalho } from '../panels/Cabecalho';
import { montarIndicadorAoVivo, avisarAoVivo, piscarAoVivo } from '../panels/AoVivo';
import { definirEngrenagem, engSync } from '../panels/engrenagem';
import { TELA } from '../ui/tela';
import '../lib/pacote';
import { comNome } from '../graph/comunidades';
import { montarMenuDeTema } from '../panels/Tema';
import { abrirSpec as abrirSpecNaGaveta, abrirMetodo as abrirMetodoNaGaveta, fecharGaveta, specDaGaveta } from '../panels/Gaveta';
// Motor do mapa (etapa 4d.3): estado, recorte aplicado, simulação, zoom, arraste e ponteiro.
import { GTOUCH, RM, G, gSim, gSel, gVis, gVN, gVL, ISO, setAutoFit, selecionarNo, tamanhoInicial, gBuild, gApply, forcasDaVista, gKick, gPause, gResume, gSize, iniciarCanvas, registrarMotor } from '../graph/motor';
// Universo 3D e cores dos projetos (etapa 4d.4): o desenho, o laço de quadros, o ponteiro na tela girada e o enquadramento.
import { PC, PJ_OFF, pcCor, pcSaveSoon, pjSave, pcLimpar, pcPadrao } from '../graph/cores';
import { definirHostDaPaleta, temaMudou, recentrar, cosRequest, cosCenter, cosFit } from '../graph/universo';
(function(){
'use strict';
const PANEL = document.getElementById('panel');     // quem rola é o painel (moldura do bi19), não a janela

/* ════════════════ aba 1 — specs: kanban e tabela (panels/Specs.tsx) ════════════════ */
let specsRender = null;
function renderSpecsPage(){
  if (!specsRender) specsRender = ilhaDeSpecs(document.getElementById('p-specs'));
  specsRender({specs: D.specs, regras: D.regras, abrirSpec: openSpec,
    foraDoGrafo: slug => !(G && G.byId.has(specGid(slug))),
    verNoGrafo: slug => { show('grafo'); gSelect(specGid(slug), {center:true}); }});
}

/* ── gavetas da spec e do Método (panels/Gaveta.tsx) ── */
function openSpec(slug, opener, keep){
  const gid = specGid(slug);
  abrirSpecNaGaveta(slug, opener || null, {aoVivo: LIVE,
    verNoGrafo: G && G.byId.has(gid) ? () => { fecharGaveta(true); show('grafo'); gSelect(gid, {center:true}); } : null}, !!keep);
}
function abrirMetodo(secao, opener){
  const M = (GR && GR.metricas) || {}, C = M.comunidades || [], PT = M.pontes || [];
  const nome = id => { const n = G && G.byId.get(id); return n ? n.lab : id; };
  const p0 = PT[0];
  abrirMetodoNaGaveta({quando: hhmm(GR && GR.gerado_em), comunidades: C.length,
    maiores: C.slice(0, 5).map(c => comNome(c.id) + ' (' + nfmt(c.n) + ')').join(', '),
    ponte: p0 ? {nome: nome(p0.id), pc: p0.pc, comunidades: p0.comunidades} : null}, secao, opener || null);
}

/* ════════════════ aba 2 — linha do tempo (panels/Linha.tsx) ════════════════ */
let linhaRender = null;
function renderLinha(){
  if (!linhaRender) linhaRender = ilhaDeLinha(document.getElementById('p-linha'));
  hideTip();
  linhaRender({specs: D.specs, historicoInicio: D.resumo.historico_inicio, abrirSpec: openSpec});
}

/* recarrega as opções de um <select> preservando a escolha (se a opção sumiu, ela fica, marcada) */
/* ════════════════ aba 3 — ADRs (panels/Adrs.tsx) ════════════════ */
let adrsRender = null;
function renderAdrs(){
  if (!adrsRender) adrsRender = ilhaDeAdrs(document.getElementById('p-adrs'));
  hideTip();
  adrsRender({adrs: D.adrs, abrirSpec: openSpec});
}

/* ════════════════ aba 4 — anotações (panels/Notas.tsx) ════════════════ */
let notasRender = null;
function renderNotas(){
  if (!notasRender) notasRender = ilhaDeNotas(document.getElementById('p-notas'));
  hideTip();
  notasRender({notas: D.notas, abrirSpec: openSpec});
}

/* ════════════════ aba 5 — grafo do vault ════════════════ */
/* Cor = grupo de tipo de doc. Mapa de força = forma "dispersão": qualquer par de nós pode encostar, então só
   3 matizes categóricas (validadas todos-contra-todos, claro e escuro) + cinza "outros"; o tipo fino fica no
   filtro, na dica e no painel. Em construção = anel de status (aviso) com rótulo na legenda; arquivado =
   contorno vazio (forma, não só cor). */
/* a aba Grafo mostra o UNIVERSO (vault inteiro, todos os projetos); sem ele, o grafo do projeto principal: data/grafo.ts */
/* universo (página única): luminosidade 20–200 % e movimento 0–200 % (0 = parado) */
/* liga/desliga a força das camadas na simulação (o centro do Obsidian sai: a força radial já segura o disco) */
function gVistaForcas(){
  if (!gSim) return;
  forcasDaVista();
}
let gUI = null;   /* painéis do mapa; o estado do motor está em graph/motor.ts */
/* fixar/soltar: o anel dos órfãos fica fora da física, então órfão não fixa */
function pinToggle(n){
  if (!n || n.orf) return;
  if (PIN.has(n.id)){ PIN.delete(n.id); n.fx = null; n.fy = null; }
  else { PIN.set(n.id, [n.x, n.y]); n.fx = n.x; n.fy = n.y; }
  pinSave(); cfgRedesenha(); gPanelRender(); gKick(0.08); cosRequest();
}
function pinTodos(){
  for (const id of PIN.keys()){ const n = G && G.byId.get(id); if (n){ n.fx = null; n.fy = null; } }
  PIN.clear(); pinSave(); cfgRedesenha(); gPanelRender(); gKick(0.2); cosRequest();
}
function gIsoRender(){
  if (!gUI || !gUI.iso) return;
  const id = ISO[ISO.length - 1], n = id && G ? G.byId.get(id) : null;
  gUI.iso.hidden = !n;
  if (n) gUI.isoRender(n, LIVE, gIsoBack);
}
function gIsoPush(id){
  if (ISO[ISO.length - 1] === id) return;
  ISO.push(id);
  recentrar();     // recalcula o centro do universo já no próximo quadro
  gApply(0.5, true); gSelect(id);
  setTimeout(cosFit, RM ? 0 : 700);   // enquadra cedo; o fim da simulação enquadra de novo
}
function gIsoBack(){
  if (!ISO.length) return;
  ISO.pop();
  recentrar();
  gApply(0.4, true);
  if (ISO.length) gSelect(ISO[ISO.length - 1]);
  setTimeout(cosFit, RM ? 0 : 700);
}
/* seleção: painel de detalhe + foco no mapa; opt.center = veio de uma lista (centraliza e rola até o mapa) */
function gSelect(id, opt){
  selecionarNo(id);
  gPanelRender();
  if (opt && opt.center && gSel){
    const n = G.byId.get(gSel);
    if (gVis[n.i]) cosCenter(n);
  }
  cosRequest();
}
function gClearFilters(){
  GF.q = ''; GF.tipo = ''; GF.area = ''; GF.conj = '';
  gApply(0.3, true);
}
const ACOES_DO_NO = {
  selecionar: (id, centralizar) => centralizar ? gSelect(id, {center:true}) : gSelect(id),
  isolarComunidade: c => comIsolar(c), abrirMetodo: (secao, el) => abrirMetodo(secao, el), abrirSpec: (slug, el) => openSpec(slug, el),
  centralizar: n => cosCenter(n), fixar: n => pinToggle(n),
  mostrarNoMapa: n => {
    if (n.projeto && PJ_OFF.has(n.projeto)) pjToggle(n.projeto, true);
    gClearFilters();
    if (gIsOrphanAdr(n) && !GF.orfaos){ GF.orfaos = true; gApply(0.3); }
    gSelect(n.id, {center:true});
  },
};
function gPanelRender(){
  if (!gUI) return;
  const n = gSel && G ? G.byId.get(gSel) : null;
  gUI.panel.hidden = !n;
  if (!gUI.noRender) gUI.noRender = ilhaDoNo(gUI.panel);
  gUI.noRender(n || null, ACOES_DO_NO);
}

/* ── cartões de métrica (clicáveis: recortam o mapa e listam) ── */
/* legenda do universo, no painel lateral: uma linha por projeto — olho (mostra/oculta), bolinha (a cor do projeto,
   clique para trocar), nome e quantas estrelas ele põe no mapa (o ADR que ninguém cita fica fora, como no mapa) */
/* seções da lateral (Projetos, Comunidades, Pontes): colapsáveis e sempre fechadas quando a página monta; o que a
   pessoa abre fica aberto nesta visita (a legenda é redesenhada a cada mudança e não pode fechar sozinha) */
/* ── legenda lateral do universo e seção Filtros (panels/Legenda.tsx) ── */
const ACOES_DA_LEGENDA = {
  mostrarProjeto: (p, on) => pjToggle(p, on), mostrarTodos: () => pjTodos(), trocarCor: (p, c) => pcTrocar(p, c), coresPadrao: () => pcRestaurar(),
  corPor: v => corPor(v), isolarComunidade: c => comIsolar(c), revelar: n => gRevelar(n), abrirMetodo: (secao, el) => abrirMetodo(secao, el),
  filtro: (k, on) => {
    if (k === 'anexos'){ GF.anexos = on; prefSet('vault-panel:anexos', on ? 1 : 0); gApply(0.3, true); }
    else if (k === 'orfaos'){ GF.orfaos = on; prefSet('vault-panel:adrs-orfaos', on ? 1 : 0); gApply(0.3, true); }
    else { GF.cit = on; prefSet('vault-panel:citacoes', on ? 1 : 0); gApply(0.8, true); }
  },
};
const ACOES_DAS_CONFIGURACOES = {
  minimizar: () => gUI.cfgSet(false),
  vista: v => {
    GF.vista = v; try { localStorage.setItem('vault-panel:vista', v); } catch (e) {}
    gVistaForcas(); recentrar(); gApply(0.9, true);
  },
  soltarFixados: () => pinTodos(),
  filtros: ACOES_DA_LEGENDA,
};
const ACOES_DAS_FERRAMENTAS = {
  configuracoes: () => gUI.cfgSet(gUI.force.hidden),
  cfgAberta: () => !!(gUI && gUI.force && !gUI.force.hidden),
};
/* caixa Configurações (filtros, tela, camadas, círculos, forças): redesenhar = chamar de novo */
function cfgRedesenha(){ if (gUI && gUI.cfgRender) gUI.cfgRender(ACOES_DAS_CONFIGURACOES); }
function legendaLateral(){
  if (!fUI.legRender) fUI.legRender = ilhaDaLegenda(fUI.leg);
  fUI.legRender(ACOES_DA_LEGENDA);
}
function cosLegend(){
  if (!fUI || !fUI.leg || !G) return;
  fUI.sub.textContent = plural(gVN.length, 'estrela', 'estrelas') + ' no mapa · ' + plural(gVL.length, 'ligação', 'ligações');
  legendaLateral();
  cfgRedesenha();
}
function gLegendRender(){
  if (gUI) cosLegend();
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
}
function hhmm(iso){ return iso ? br(iso.slice(0, 10)).slice(0, 5) + ' ' + iso.slice(11, 16) : '—'; }
/* tudo que depende do modelo do grafo (chamado ao montar e a cada versão nova) */
function gFill(alpha){
  gLegendRender(); gStateRender(); gPanelRender();
  gApply(alpha, false);
}
function gEmptyRender(host){
  const msg = GR_EST === 'indisponivel' || GR_EST === 'erro' ? (GR_MSG || 'Grafo indisponível.')
    : GR_EST === 'ausente' ? 'Este retrato foi gerado sem o grafo (--no-graph). Rode "python3 vault_status.py" sem --no-graph, ou abra o painel ao vivo: ./vault-panel.sh open'
    : 'Recalculando o grafo… (a primeira montagem leva alguns segundos)';
  host.replaceChildren(h('div', {class:'card'}, h('h2', null, 'AI Second Brain'), h('p', {class:'empty'}, msg)));
}
function renderGrafo(){
  if (!GR) return;
  if (!G) gBuild();
  if (!gUI){
    gUI = {};
    gUI.wrap = h('div', {class:'gwrap'});
    gUI.canvas = h('canvas', {role:'img', 'aria-label':'Mapa de força do vault: cada nó é um doc e cada aresta um link. A busca da lateral encontra qualquer doc do mapa e o painel de detalhe lista as ligações dele.'});
    gUI.msg = h('div', {class:'gmsg', hidden:true, role:'status'});
    gUI.dica = criarDica(GTOUCH);
    gUI.alvo = criarAlvo();
    const cfgAberto = (() => {
      try { const v = localStorage.getItem('vault-panel:config-aberta'); return v == null ? !matchMedia('(max-width: 760px)').matches : v === '1'; }
      catch (e) { return true; }
    })();
    /* quem abre as configurações é a engrenagem do cabeçalho da lateral (fUI.gear); sobre o mapa fica só a reserva,
       visível com a lateral recolhida ou em tela cheia (CSS .gcfg-reserva) */
    const gear = fUI && fUI.gear;
    if (gear) gear.setAttribute('aria-expanded', String(cfgAberto));
    const cfgSet = open => {
      gUI.force.hidden = !open; gUI.toolsRender(ACOES_DAS_FERRAMENTAS);
      if (gear) gear.setAttribute('aria-expanded', String(open));
      gUI.wrap.classList.toggle('cfg-aberta', open);   // aberta: os botões sobre o grafo saem
      try { localStorage.setItem('vault-panel:config-aberta', open ? '1' : '0'); } catch (e) {}
      if (open) gUI.force.querySelector('.gfhead .btn').focus({preventScroll:true});
      else (gear && gear.getClientRects().length ? gear : gUI.tools.querySelector('.gcfg-reserva')).focus({preventScroll:true});
    };
    gUI.cfgSet = cfgSet;
    gUI.force = h('div', {class:'gforce', id:'g-config', role:'region', 'aria-label':'Configurações do grafo', hidden: !cfgAberto || null});
    gUI.tools = h('div', {class:'gtools'});
    gUI.toolsRender = ilhaDasFerramentas(gUI.tools);
    gUI.toolsRender(ACOES_DAS_FERRAMENTAS);
    gUI.cfgRender = ilhaDasConfiguracoes(gUI.force);
    cfgRedesenha();
    gUI.iso = h('div', {class:'giso', role:'status', hidden:true});
    gUI.isoRender = ilhaDoIsolamento(gUI.iso);
    gUI.wrap.append(gUI.canvas, gUI.msg, gUI.dica.el, gUI.tools, gUI.force, gUI.alvo.el, gUI.iso);
    gUI.wrap.classList.toggle('cfg-aberta', cfgAberto);
    gUI.panel = h('aside', {class:'gpanel', 'aria-label':'Detalhe do nó selecionado'});
    iniciarCanvas(gUI.canvas, gUI.wrap);
    gFill(1);
  } else gPanelRender();     // o botão "Ver andamento da spec" depende do status, que pode ter mudado com a aba oculta
  gResume();
}
function applyGraph(ng){
  const sy = PANEL.scrollTop, prevSig = G ? G.sig : null;
  setGrafo(ng);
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
/* cores dos projetos e projetos desligados: graph/cores.ts; o desenho: graph/universo.ts. Aqui, o que mexe na tela */
function pjToggle(p, on){ if (on) PJ_OFF.delete(p); else PJ_OFF.add(p); pjSave(); gApply(0.3, true); }
function pjTodos(){ PJ_OFF.clear(); pjSave(); gApply(0.3, true); }
/* troca de cor: repinta as estrelas sem redesenhar a legenda (o seletor de cor aberto fecharia) */
function pcMudou(){ if (G) G.nodes.forEach(n => { n._c = null; }); pcSaveSoon(); gPanelRender(); cfgRedesenha(); cosRequest(); }
function pcTrocar(p, c){ c = pcCor(c); if (!c) return; if (c === pcPadrao(p)) delete PC[p]; else PC[p] = c; pcMudou(); }
function pcRestaurar(){ pcLimpar(); pcMudou(); gLegendRender(); }
function corPor(v){ GF.cor = v; prefSet('vault-panel:cor-por', v); if (G) G.nodes.forEach(n => { n._c = null; }); gLegendRender(); gPanelRender(); cosRequest(); }
function comIsolar(c){
  GF.com = GF.com === c ? null : c;
  recentrar();
  gApply(0.4, true); setTimeout(cosFit, RM ? 0 : 700);
}

/* ════════════════ aba Grafo (universo + legenda lateral) ════════════════ */
/* a aba Grafo monta o motor no #p-grafo (oculto) e a página única adota só o mapa e o painel do nó:
   um código de grafo só, com as mesmas atualizações ao vivo */
let fUI = null;
/* seção "Camadas" das configurações (só na vista Camadas): traço, espessura e opacidade do anel, opacidade do fundo e,
   por camada, cor do anel, cor do fundo e fundo ligado/desligado */
/* seção de aparência dos anéis (Camadas) ou dos círculos (Projetos): traço, espessura e opacidade da borda, opacidade
   do fundo e a grade de cores. o = {titulo, A (valores), PAD (padrão), K (chaves), rot (rótulos e dicas), box (grade
   de cores), cores (redesenha a grade), limpa (cores de volta ao padrão), dicaPadrao, visivel} */
/* leva o doc à tela: desfaz o que o esconde (isolamento, projeto oculto, ADR órfão, anexo, recorte), seleciona e
   centraliza — o centro espera um quadro, porque um nó que estava oculto ainda não tem posição na tela */
function gRevelar(n){
  n = (G && G.byId.get(n.id)) || n;
  if (!gVis[n.i]){
    if (ISO.length) ISO.length = 0;
    if (n.projeto && PJ_OFF.has(n.projeto)){ PJ_OFF.delete(n.projeto); pjSave(); }
    if (gIsOrphanAdr(n) && !GF.orfaos){ GF.orfaos = true; prefSet('vault-panel:adrs-orfaos', 1); }
    if (n.tipo === 'anexo' && !GF.anexos){ GF.anexos = true; prefSet('vault-panel:anexos', 1); }
    if (GF.q || GF.tipo || GF.area || GF.conj) gClearFilters(); else gApply(0.3, true);
    setAutoFit(false);
  }
  gSelect(n.id);
  requestAnimationFrame(() => requestAnimationFrame(() => cosCenter(n)));
}
/* menu de tema (panels/Tema.tsx): ao trocar, redesenha o que pinta pelo tema */
montarMenuDeTema(() => { temaMudou(); if (G) G.nodes.forEach(n => { n._c = null; }); cfgRedesenha(); cosRequest(); });
/* tela cheia (some o menu, a moldura e a lateral; pede também a tela cheia do navegador) e lateral recolhida (guardada) */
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
    fUI = {col:col, head:head, gear:gear, sub:h('p', {class:'fsub'}), busca:h('div', {class:'fbusca', role:'search'}), leg:h('div', {class:'lg'}), map:h('div', {class:'fmap'})};
    ilhaDaBusca(fUI.busca)(n => gRevelar(n));
    definirEngrenagem({h1, texto: htxt, icone: gsvg});
    definirHostDaPaleta(fUI.map);   // o tema pode mudar os tokens de cor no contêiner do mapa
    col.append(head, fUI.sub, fUI.busca, fUI.leg);
    document.getElementById('p-grafo').replaceChildren(h('div', {id:'foco', class: TELA.recolhida ? 'recolhida' : null}, col, fUI.map));
  }
  placeLive(); engSync();
  if (!GR){ fUI.sub.textContent = ''; legendaLateral(); }
  fGraphInit();
}
function fGraphInit(){
  if (!GR){ gEmptyRender(fUI.map); return; }
  if (!gUI){
    /* o motor monta no contêiner oculto (tamanho 0): parte do tamanho da área do mapa para o zoom inicial */
    const r = fUI.map.getBoundingClientRect();
    tamanhoInicial(r.width, r.height);
    renderGrafo();
    if (!gUI) return;
  }
  if (gUI.wrap.parentNode !== fUI.map) fUI.map.replaceChildren(gUI.wrap, gUI.panel);
  gSize(); gPanelRender(); gLegendRender(); cosRequest();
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
/* cabeçalho (seletor de projeto e resumo) e rodapé: panels/Cabecalho.tsx */
const cabecalho = montarCabecalho(p => { setProj(p); liveFetch('s', true); });
function drawChrome(){ cabecalho(); }

/* ════════════════ ao vivo (servidor local, SSE) × retrato (arquivo) ════════════════ */
const liveEl = document.getElementById('live');
const liveHome = liveEl.parentNode;
montarIndicadorAoVivo(liveEl);   // panels/AoVivo.tsx: o mesmo indicador vai no topo da gaveta da spec
/* o indicador ao vivo fica no cabeçalho; na aba Grafo (sem cabeçalho), no topo da coluna das specs */
function placeLive(){
  const dest = active === 'grafo' && fUI ? fUI.map : liveHome;   // aba Grafo: sobre o mapa, canto inferior direito
  if (liveEl.parentNode !== dest) dest.appendChild(liveEl);
}
function liveRender(){ avisarAoVivo(); engSync(); }
/* dados novos: troca D e redesenha preservando aba, filtros, busca, ordenação, gaveta aberta e rolagem */
function applyStatus(nd){
  const sy = PANEL.scrollTop;
  setStatus(nd); drawChrome();
  if (active === 'grafo') gPanelRender();
  else TABS.find(t => t.id === active).f();
  const dsl = specDaGaveta();   // gaveta da spec aberta: redesenha no lugar (rolagem e foco ficam)
  if (dsl) openSpec(dsl, null, true);
  PANEL.scrollTop = sy;
}
liveRegistrar({
  aplicarStatus: applyStatus,
  aplicarGrafo: applyGraph,
  estadoDoGrafoMudou: () => { if (GR) gStateRender(); else if (active === 'grafo') renderFoco(); },
  piscar: k => { if (k === 's' || active === 'grafo') piscarAoVivo(); },
  mudou: liveRender,
  ocupacaoMudou: engSync,
});
registrarMotor({
  abaAberta: () => active === 'grafo',
  aoRecortar: () => { cfgRedesenha(); gLegendRender(); gIsoRender(); },
  selecionar: id => gSelect(id), fixar: pinToggle, dica: () => { if (gUI) gUI.dica.mostrar(); }, alvoDeSoltar: st => { if (gUI) gUI.alvo.estado(st); }, sobreOAlvo: src => !!(gUI && gUI.alvo.sobre(src)), isolar: gIsoPush,
});
if (GR) gBuild();
drawChrome();
liveRender();
medirCabecalho();
if (LIVE) liveIniciar();
addEventListener('resize', debounce(() => {
  medirCabecalho();
  if (active === 'grafo'){ gSize(); cosRequest(); }
}, 160));
show((location.hash || '').slice(1) || 'grafo');
if (LIVE && PROJ && PROJ !== BASE_PROJ) liveFetch('s', true);   // abre no projeto que a pessoa escolheu da última vez
})();
