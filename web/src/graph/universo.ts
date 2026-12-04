// Universo 3D: desenha o mapa no canvas do motor (estrelas, filamentos, anéis da vista Camadas, círculos da vista
// Projetos, rótulos), gira e balança o disco num laço próprio de quadros, acha o nó sob o ponteiro na tela girada e
// enquadra. A física continua 2D (motor.ts); a profundidade é só do desenho. Liga-se ao motor ao ser importado.
import { pointer, select } from 'd3-selection'
import 'd3-transition'
import { zoomIdentity } from 'd3-zoom'
import { GR } from '../data/grafo'
import { prefGet } from '../lib/prefs'
import { nfmt } from '../lib/texto'
import { ANEL, CAM_COR, CIR, CIR_COR, GF, gEmCamadas, gEmProjetos, gPlano, type AparenciaDoAnel } from './config'
import { PC, comCor, pjCor, pjNome } from './cores'
import { PIN } from './fixados'
import { cosHash, type NoG } from './modelo'
import {
  CAM, G, PJC, RM, abaDoMapaAberta, gBase, gCtx, gCv, gDpr, gDrag, gH, gHover, gRec, gSel, gSelDim, gTf, gVL, gVN, gVis, gW, gZoom,
  registrarUniverso, setAutoFit,
} from './motor'

/** luminosidade (0,2–2) e movimento (0 = parado, até 2) escolhidos na tela */
export let LUZ = prefGet('vault-panel:luz', 100, 20, 200) / 100
export let MOV = prefGet('vault-panel:mov', 100, 0, 200) / 100
export function setLuz(v: number): void { LUZ = v; cosRequest() }
export function setMov(v: number): void { MOV = v; cosRequest() }

interface Paleta {
  grp: Record<string, string>; rgb: Record<string, [number, number, number]>
  fil: string; warn: string; core: string; sp0: string; sp1: string; flat: string; edgeFlat: string; ink: string; cam: string[]
}

/** estado do laço de quadros e caches do desenho */
const COS = {
  spr: new Map<string, HTMLCanvasElement>(), tv: 0, lastNow: 0, last: 0, dirty: true, raf: 0, n: 0, R: 300, R98: 0, Rh: 0,
  cx: 0, cy: 0, ms: 12, kFit: 0, sky: null as HTMLCanvasElement | null, skyKey: '', pal: null as Paleta | null,
  order: [] as NoG[], orderSrc: null as NoG[] | null, th: 0,
}
const VIS_CACHE = new Map<string, string>()
let hostDaPaleta: Element | null = null

/** elemento cujo CSS dá as cores do universo (o contêiner do mapa: o tema pode mudar os tokens nele) */
export function definirHostDaPaleta(el: Element | null): void { hostDaPaleta = el; COS.pal = null }
/** os tokens de cor mudaram (cores das camadas): relê a paleta no próximo uso */
export function paletaMudou(): void { COS.pal = null }
/** o tema mudou: paleta, céu, brilhos e cores legíveis saem do cache */
export function temaMudou(): void { COS.pal = null; COS.sky = null; COS.spr.clear(); VIS_CACHE.clear() }
/** recalcula o centro e o tamanho do disco já no próximo quadro (o recorte ou a física mudou) */
export function recentrar(): void { COS.n = 0 }
/** tema plano (Papel, Planta, Névoa, Grafite): sem céu nem brilho, discos sólidos */
export function temaPlano(): boolean { return (document.documentElement.dataset.tema || 'escuro') !== 'escuro' }

export function cosRgb(c: string | null | undefined): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec((c || '').trim())
  if (!m) return [200, 210, 255]
  const x = parseInt(m[1], 16)
  return [x >> 16 & 255, x >> 8 & 255, x & 255]
}
/** mistura com branco (t = 0..1) */
export function cosTint(hex: string, t: number): string {
  const [r, g, b] = cosRgb(hex), to = (x: number) => Math.round(x + (255 - x) * t).toString(16).padStart(2, '0')
  return '#' + to(r) + to(g) + to(b)
}
export function cosPalette(): Paleta {
  if (COS.pal) return COS.pal
  const cs = getComputedStyle(hostDaPaleta || document.documentElement), v = (k: string) => cs.getPropertyValue(k).trim()
  const grp: Record<string, string> = { ctx: v('--star-ctx'), spec: v('--star-spec'), adr: v('--star-adr'), mem: v('--star-mem') }
  const rgb: Record<string, [number, number, number]> = {}
  for (const k in grp) rgb[k] = cosRgb(grp[k])
  COS.pal = {
    grp, rgb, fil: v('--filament') || '#8fa8ff', warn: v('--warn') || '#ffb65c', core: v('--star-core') || '#ffffff',
    sp0: v('--space-0') || '#010205', sp1: v('--space-1') || '#070b17',
    flat: v('--pontos-bg') || '#1c232c', edgeFlat: v('--pontos-edge') || '#8a96a3', ink: v('--ink') || '#ecf0f1',
    cam: [1, 2, 3, 4, 5].map(i => v('--cam-' + i) || '#5d6d7e'),
  }   /* o brilho de cada estrela vem de cosSprite(cor), criado sob demanda */
  return COS.pal
}
/* cor legível no espaço: clareia as muito escuras (um azul-marinho escolhido para um projeto, por exemplo) */
export function cosVis(hex: string): string {
  let v = VIS_CACHE.get(hex)
  if (v) return v
  const [r, g, b] = cosRgb(hex), L = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  const [fr, fg, fb] = cosRgb(cosPalette().flat), FL = (0.2126 * fr + 0.7152 * fg + 0.0722 * fb) / 255
  if (temaPlano() && FL > 0.5) {
    const t = L <= 0.5 ? 0 : Math.min(0.6, (L - 0.5) / L + 0.1), to = (x: number) => Math.round(x * (1 - t) + 23 * t).toString(16).padStart(2, '0')
    v = '#' + to(r) + to(g) + to(b)   // fundo claro: mistura com a tinta (#17212B) até sair do fundo
  } else v = L >= 0.42 ? hex : cosTint(hex, Math.min(0.6, (0.42 - L) / (1 - L) + 0.08))
  VIS_CACHE.set(hex, v)
  return v
}
/** cor do doc antes do ajuste de legibilidade: comunidade, anexo (cor própria, se escolhida), projeto ou grupo */
export function cosCorBase(n: NoG): string {
  if (GF.cor === 'comunidade' && n.com != null) return comCor(n.com as number)
  if (GR && 'universo' in GR && GR.universo) return n.tipo === 'anexo' && PC.__anexos ? PC.__anexos : pjCor(n.projeto as string)
  const P = cosPalette(); return P.grp[n.grp] || P.grp.mem
}
export function cosCor(n: NoG): string { return cosVis(cosCorBase(n)) }
function corDe(n: NoG): string { return n._c || (n._c = cosCor(n)) }

function cosSprite(hex: string): HTMLCanvasElement {
  let spr = COS.spr.get(hex)
  if (spr) return spr
  const [r, g, b] = cosRgb(hex), S = 64, cv = document.createElement('canvas')
  cv.width = cv.height = S
  const c = cv.getContext('2d')!, gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  const [cr, cg, cb] = cosRgb(cosTint(hex, 0.55))
  gr.addColorStop(0, 'rgba(' + cr + ',' + cg + ',' + cb + ',1)')        // centro: a cor clareada (não branco)
  gr.addColorStop(0.14, 'rgba(' + r + ',' + g + ',' + b + ',0.95)')
  gr.addColorStop(0.34, 'rgba(' + r + ',' + g + ',' + b + ',0.4)')
  gr.addColorStop(0.62, 'rgba(' + r + ',' + g + ',' + b + ',0.09)')
  gr.addColorStop(1, 'rgba(' + r + ',' + g + ',' + b + ',0)')
  c.fillStyle = gr; c.fillRect(0, 0, S, S)
  COS.spr.set(hex, cv)
  return cv
}

/** profundidade de cada doc: valor estável por id, suavizado pelos vizinhos (formações ficam na mesma camada) */
export function cosDepth(): void {
  if (!G) return
  const M = G, N = M.nodes.length, z = new Float64Array(N), nz = new Float64Array(N)
  M.nodes.forEach(n => { z[n.i] = cosHash(n.id, 7) * 2 - 1 })
  for (let it = 0; it < 6; it++) {
    M.nodes.forEach(n => {
      let sm = 0, c = 0
      M.adj[n.i].forEach(j => { sm += z[j]; c++ })
      nz[n.i] = c ? 0.45 * z[n.i] + 0.55 * sm / c : z[n.i]
    })
    z.set(nz)
  }
  let m = 0, v = 0
  for (let i = 0; i < N; i++) m += z[i]
  m /= N || 1
  for (let i = 0; i < N; i++) v += (z[i] - m) * (z[i] - m)
  const sd = Math.sqrt(v / (N || 1)) || 1
  M.nodes.forEach(n => {
    n.z3 = Math.max(-1.7, Math.min(1.7, (z[n.i] - m) / sd * 0.6))
    const u = cosHash(n.id, 31), w = cosHash(n.id, 57)
    n.cw = { p: u * 6.2832, f1: 0.05 + 0.05 * w, f2: 0.04 + 0.05 * u, f3: 0.6 + 1.2 * w, amp: 2 + 5 * u }
  })
}

function cosSky(cv0: HTMLCanvasElement): HTMLCanvasElement {
  const key = cv0.width + 'x' + cv0.height
  if (COS.sky && COS.skyKey === key) return COS.sky
  const P = cosPalette(), W = cv0.width, H = cv0.height, cv = document.createElement('canvas')
  cv.width = W; cv.height = H
  /* céu neutro, sem nuvens de cor: degradê + vinheta pintados numa tela 8× MENOR, desfocados e ampliados com
     suavização (o desfoque apaga o pontilhado que o Chrome põe em cada degradê) */
  const F = 8, w = Math.max(8, Math.ceil(W / F)), hh = Math.max(8, Math.ceil(H / F)), S = Math.min(w, hh)
  const lo = document.createElement('canvas')
  lo.width = w; lo.height = hh
  const c = lo.getContext('2d')!
  const bg = c.createRadialGradient(w * 0.5, hh * 0.45, 0, w * 0.5, hh * 0.5, Math.hypot(w, hh) * 0.65)
  bg.addColorStop(0, P.sp1); bg.addColorStop(1, P.sp0)
  c.fillStyle = bg; c.fillRect(0, 0, w, hh)
  const [dR, dG, dB] = cosRgb(P.sp0)
  const vg = c.createRadialGradient(w / 2, hh / 2, S * 0.35, w / 2, hh / 2, Math.hypot(w, hh) * 0.62)
  vg.addColorStop(0, 'rgba(' + dR + ',' + dG + ',' + dB + ',0)'); vg.addColorStop(1, 'rgba(' + dR + ',' + dG + ',' + dB + ',0.5)')
  c.fillStyle = vg; c.fillRect(0, 0, w, hh)
  const lo2 = document.createElement('canvas')
  lo2.width = w; lo2.height = hh
  const c2 = lo2.getContext('2d')!
  c2.filter = 'blur(3px)'
  c2.drawImage(lo, 0, 0)
  const o = cv.getContext('2d')!
  o.imageSmoothingEnabled = true; o.imageSmoothingQuality = 'high'
  o.drawImage(lo2, 0, 0, w, hh, 0, 0, W, H)
  COS.sky = cv; COS.skyKey = key
  return cv
}

/** centro e tamanho do disco (desvio-padrão) e a borda do núcleo, sem os órfãos */
function cosStats(): void {
  let sx = 0, sy = 0, c = 0
  for (const n of gVN) { if (n.x == null || n.orf) continue; sx += n.x; sy += n.y!; c++ }
  if (!c) return
  const cx = sx / c, cy = sy / c
  let v = 0
  const d2: number[] = []
  for (const n of gVN) {
    if (n.x == null || n.orf) continue
    const e = (n.x - cx) * (n.x - cx) + (n.y! - cy) * (n.y! - cy)
    v += e; d2.push(e)
  }
  d2.sort((a, b) => a - b)
  if (gEmCamadas()) { COS.cx = 0; COS.cy = 0 }   // camadas: o giro é em torno do centro dos anéis
  else { COS.cx = cx; COS.cy = cy }
  COS.R = Math.max(60, Math.sqrt(v / c))
  COS.R98 = Math.sqrt(d2[Math.floor((d2.length - 1) * 0.95)] || 0)   // borda do núcleo, 95 % (os satélites distantes não empurram o anel)
}

/** pede o próximo quadro */
export function cosRequest(): void { COS.dirty = true; if (!COS.raf) COS.raf = requestAnimationFrame(cosFrame) }
function cosMoving(): boolean { return !RM && !document.hidden && MOV > 0 && abaDoMapaAberta() }
function cosFrame(now: number): void {
  COS.raf = 0
  if (!gCtx || !G || !gTf || !gW) return
  const moving = cosMoving(), every = COS.ms > 26 ? 50 : 33     // ~30 fps; máquina lenta cai para ~20
  if (moving && !COS.dirty && now - COS.last < every) { COS.raf = requestAnimationFrame(cosFrame); return }
  const dt = COS.lastNow ? Math.min(0.25, (now - COS.lastNow) / 1000) : 0   // aba volta do fundo: sem salto
  COS.lastNow = now
  if (moving && !gDrag) COS.tv += dt * MOV   // arrastando: o universo para de girar sob o ponteiro
  COS.last = now; COS.dirty = false
  const a = performance.now()
  cosRender(COS.tv)
  COS.ms = COS.ms * 0.9 + (performance.now() - a) * 0.1
  if (moving) COS.raf = requestAnimationFrame(cosFrame)
}
document.addEventListener('visibilitychange', () => { if (abaDoMapaAberta() && !document.hidden) cosRequest() })

/** giro, balanço e perspectiva do quadro (o mesmo para os docs, os anéis e os círculos) */
interface Giro { cx: number; cy: number; k: number; ct: number; st: number; cyw: number; syw: number; cpt: number; spt: number; breathe: number; D: number }

function cosRender(t: number): void {
  const ctx = gCtx!, cv = gCv!, tf = gTf!, M = G!, P = cosPalette(), k = tf.k, dpr = gDpr
  const PONTOS = GF.apar === 'pontos', CLARO = temaPlano(), LISO = PONTOS || CLARO   // CLARO = tema plano (Papel, Planta, Névoa, Grafite)
  if (!(COS.n++ % 20)) cosStats()
  const R = COS.R, cx = COS.cx, cy = COS.cy, TAU = 6.2832
  /* movimento: giro NO PLANO DA TELA (galáxia vista de cima, 1 volta a cada 5 min) + BALANÇO 3D LIMITADO — inclina até
     ±26° para os lados e ±17° para cima/baixo, em ciclos lentos e diferentes. A física é 2D (como a do Obsidian): o giro
     completo em torno do eixo vertical punha o disco de lado e as formações viravam retas; o balanço nunca chega lá */
  const th = t * TAU / 300, yaw = 0.45 * Math.sin(t * TAU / 170), pitch = 0.30 * Math.sin(t * TAU / 240 + 1.3)
  COS.th = th
  const ct = Math.cos(th), st = Math.sin(th), cyw = Math.cos(yaw), syw = Math.sin(yaw), cpt = Math.cos(pitch), spt = Math.sin(pitch)
  const breathe = 1 + 0.024 * Math.sin(t * TAU / 9)
  const depth = R * 0.95, D = R * 3.2, CAMV = gEmCamadas(), PLANO = gPlano()
  /* anel dos órfãos: logo além da borda do núcleo */
  const Rcore = COS.R98 || R * 2.2
  const Rh = COS.Rh = Rcore * 1.12 + 16   // anel logo além da borda, como no Obsidian
  for (const n of gVN) {
    if (n.x == null) continue
    const w = n.cw || (n.cw = { p: 0, f1: 0.07, f2: 0.06, f3: 1, amp: 3 })
    const r = n.r || 0
    if (n.orf) {
      /* órbita: ângulo e espessura estáveis por doc; 1 volta a cada ~10 min (no Movimento 100 %), velocidades
         um pouco diferentes — o anel "escorre" em vez de girar como peça rígida */
      const o = n.ob || (n.ob = { a: cosHash(n.id, 71) * TAU, r: 1 + (cosHash(n.id, 72) - 0.5) * 0.16, w: 0.85 + 0.3 * cosHash(n.id, 73) })
      const ang = o.a + t * TAU / 600 * o.w, rr = Rh * o.r * breathe
      n.sx = cx + Math.cos(ang) * rr; n.sy = cy + Math.sin(ang) * rr; n.sf = 1; n.sz = 0
      n.px = tf.x + n.sx * k; n.py = tf.y + n.sy * k
      n.pr = (PONTOS ? Math.max(1.6, 2 * k * 1.4) : Math.max(1.1, r * k * 0.5)) * GF.tam   // órfão: PageRank ~0, sem piso o anel some
      n.tw = 0.8 + 0.2 * Math.sin(t * w.f3 + w.p * 2.1)
      continue
    }
    const ox = n.x - cx, oy = n.y! - cy, oz = PLANO ? 0 : (n.z3 || 0) * depth   // camadas/projetos: disco plano, senão a profundidade tira os docs dos anéis e círculos
    const dx = ox * breathe + w.amp * Math.sin(t * w.f1 + w.p)
    const dy = oy * breathe + w.amp * Math.cos(t * w.f2 + w.p * 1.3)
    const dz = oz * breathe
    const x1 = dx * ct - dy * st, y1 = dx * st + dy * ct           // giro no plano
    const x2 = x1 * cyw + dz * syw, z2 = -x1 * syw + dz * cyw      // balanço lateral (limitado)
    const y3 = y1 * cpt - z2 * spt, z3 = y1 * spt + z2 * cpt       // balanço vertical (limitado)
    const f = Math.max(0.6, Math.min(1.6, D / (D - z3)))
    n.sx = cx + x2 * f; n.sy = cy + y3 * f; n.sf = f; n.sz = z3
    n.px = tf.x + n.sx * k; n.py = tf.y + n.sy * k
    /* pontos: raio pelo número de ligações visíveis (como o Obsidian), sem profundidade; estrelas: PageRank × perspectiva */
    n.pr = (PONTOS ? Math.max(1.6, (2 + Math.sqrt(n.vd || 0)) * k * 1.4)
      : CLARO ? Math.max(1.4, r * f * k * 0.8) : Math.max(0.95, r * f * k * 0.62)) * GF.tam   // no Papel não há halo: o disco cresce
    n.tw = 0.8 + 0.2 * Math.sin(t * w.f3 + w.p * 2.1)
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, cv.width, cv.height)
  ctx.globalCompositeOperation = 'source-over'
  /* fundo: estrelas distantes com paralaxe lenta (andam ~1/4 da tela por volta) */
  if (CLARO) { /* nada: canvas transparente sobre o fundo do tema (trama do painel) */ }
  else if (LISO) { ctx.globalAlpha = 1; ctx.fillStyle = P.flat; ctx.fillRect(0, 0, cv.width, cv.height) }   // fundo liso
  else { ctx.globalAlpha = Math.min(1, 0.45 + 0.55 * LUZ); ctx.drawImage(cosSky(cv), 0, 0) }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const T: Giro = { cx, cy, k, ct, st, cyw, syw, cpt, spt, breathe, D }
  if (CAMV) cosAneis(ctx, P, T)
  if (gEmProjetos()) cosCirculos(ctx, P, T)
  const selN = gSel ? M.byId.get(gSel)! : null
  let focus = gHover || (gSelDim ? selN : null)
  if (focus && (!gVis[focus.i] || focus.px == null)) focus = null
  const nb = focus ? M.adj[focus.i] : null
  /* filamentos: 3 faixas de profundidade (longe = mais tênue); linha abaixo de 1 px de dispositivo (caminho rápido) */
  /* filamentos na cor da estrela de ORIGEM (cada região fica tingida pelo seu projeto/área, como no grafo
     nativo), agrupados por (cor, faixa de profundidade): poucas dezenas de strokes por quadro */
  ctx.lineWidth = Math.min(0.7, 0.9 / dpr) * GF.gross
  /* milhares de ligações somam brilho: a linha fica mais tênue quanto mais ligações na tela (como no Obsidian) */
  const lm = Math.max(0.4, Math.min(1, 9000 / Math.max(1, gVL.length)))
  const eb = CLARO ? 0.85 : PONTOS ? 1.3 : 1   // pontos: a ligação cinza aparece um pouco mais; no Papel, o fio de tinta mais ainda
  const BANDA = focus ? [0.025, 0.035, 0.05] : [0.05 * lm * eb, 0.09 * lm * eb, 0.16 * lm * eb]
  const paths = new Map<string, Path2D>()
  for (const l of gVL) {
    const A = l.source, B = l.target
    if (A.px == null || B.px == null) continue
    if (focus && (A === focus || B === focus)) continue
    const fz = (A.sf! + B.sf!) * 0.5, bb = fz < 0.93 ? 0 : fz < 1.08 ? 1 : 2
    const key = (LISO ? P.edgeFlat : corDe(A)) + bb
    let pth = paths.get(key)
    if (!pth) { pth = new Path2D(); paths.set(key, pth) }
    pth.moveTo(A.px, A.py!); pth.lineTo(B.px, B.py!)
  }
  paths.forEach((pth, key) => {
    ctx.globalAlpha = Math.min(1, BANDA[+key.slice(-1)] * LUZ)
    ctx.strokeStyle = key.slice(0, -1)
    ctx.stroke(pth)
  })
  ctx.globalCompositeOperation = CLARO ? 'source-over' : 'lighter'
  if (focus) {
    const fc = corDe(focus)
    ctx.lineWidth = 1.1; ctx.strokeStyle = fc; ctx.globalAlpha = Math.min(1, 0.55 * LUZ)
    ctx.beginPath()
    for (const l of gVL) {
      if (l.source !== focus && l.target !== focus) continue
      ctx.moveTo(l.source.px!, l.source.py!); ctx.lineTo(l.target.px!, l.target.py!)
    }
    ctx.stroke()
    /* pulsos de luz percorrendo as conexões do foco (saem da estrela em foco); no claro, não há luz */
    ctx.fillStyle = P.core
    if (!CLARO) for (const l of gVL) {
      if (l.source !== focus && l.target !== focus) continue
      const o = l.source === focus ? l.target : l.source
      const u = (t * 0.28 + cosHash(o.id, 3)) % 1
      const x = focus.px! + (o.px! - focus.px!) * u, y = focus.py! + (o.py! - focus.py!) * u
      ctx.globalAlpha = Math.min(1, 0.85 * Math.sin(u * Math.PI) * Math.max(0.6, LUZ))
      ctx.beginPath(); ctx.arc(x, y, 1.6, 0, TAU); ctx.fill()
    }
  }
  /* estrelas: de trás para frente (pontos: tinta sólida, sem somar luz) */
  ctx.globalCompositeOperation = LISO ? 'source-over' : 'lighter'
  if (COS.orderSrc !== gVN) { COS.order = gVN.slice(); COS.orderSrc = gVN }   // gApply troca o array quando o recorte muda
  const order = COS.order
  order.sort((p, q) => (p.sz || 0) - (q.sz || 0))
  for (const n of order) {
    if (n.px == null || n.py == null || n.pr == null || !gVis[n.i]) continue
    if (n.px < -40 || n.py < -40 || n.px > gW + 40 || n.py > gH + 40) continue
    const dim = focus && n !== focus && !nb!.has(n.i) ? 0.12 : (!focus && gRec && !gBase[n.i]) ? 0.3 : 1
    const near = Math.max(0.22, Math.min(1, 0.25 + 0.75 * (n.sf! - 0.6) / 1.0))
    const a = near * n.tw! * dim * (n.arquivado ? 0.35 : 1) * LUZ
    if (LISO) {      // círculo sólido e opaco, como o Obsidian; no claro com Estrelas, a profundidade vira opacidade
      ctx.globalAlpha = Math.min(1, dim * (n.arquivado ? 0.35 : 1) * Math.max(0.55, Math.min(1, LUZ)) * (PONTOS ? 1 : 0.5 + 0.5 * near))
      ctx.fillStyle = corDe(n)
      ctx.beginPath(); ctx.arc(n.px, n.py, n.pr, 0, TAU); ctx.fill()
      if (CLARO && n.pr > 2.2) { ctx.lineWidth = 1; ctx.strokeStyle = P.flat; ctx.stroke() }   // fio de papel: separa os vizinhos
    } else {
      const c = corDe(n), spr = cosSprite(c), g = n.pr * 5.2 * (0.8 + 0.2 * LUZ)   // mais luz = halo maior
      ctx.globalAlpha = Math.min(1, a)
      ctx.drawImage(spr, n.px - g / 2, n.py - g / 2, g, g)
      if (n.pr > 2.4 && !n.arquivado) {
        ctx.globalAlpha = Math.min(1, a * 0.8)
        ctx.fillStyle = cosTint(c, 0.6)
        ctx.beginPath(); ctx.arc(n.px, n.py, n.pr * 0.3, 0, TAU); ctx.fill()
      }
    }
    if (n.working && dim === 1) {      // em construção: anel tênue
      ctx.globalAlpha = 0.32 * near
      ctx.strokeStyle = P.warn; ctx.lineWidth = 0.8
      ctx.beginPath(); ctx.arc(n.px, n.py, n.pr + 2.5, 0, TAU); ctx.stroke()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
  if (PIN.size) {      // fixados: anel tracejado
    ctx.setLineDash([2, 2]); ctx.lineWidth = 1; ctx.strokeStyle = P.ink; ctx.globalAlpha = 0.8
    for (const id of PIN.keys()) {
      const n = M.byId.get(id)
      if (!n || n.px == null || !gVis[n.i] || n.orf) continue
      ctx.beginPath(); ctx.arc(n.px, n.py!, n.pr! + 4, 0, TAU); ctx.stroke()
    }
    ctx.setLineDash([])
  }
  if (selN && gVis[selN.i] && selN.px != null) {
    const pul = 0.5 + 0.5 * Math.sin(t * 2.4)
    ctx.globalAlpha = 0.55 + 0.35 * pul
    ctx.strokeStyle = P.core; ctx.lineWidth = 1.4
    ctx.beginPath(); ctx.arc(selN.px, selN.py!, selN.pr! + 6 + 3 * pul, 0, TAU); ctx.stroke()
  }
  cosLabels(ctx, P, focus, nb)
  ctx.globalAlpha = 1
}

/* ponto do plano da física (relativo ao centro do giro) → tela, com o mesmo giro e balanço dos docs (z = 0) */
function cosProjetor(T: Giro): (x: number, y: number) => [number, number] {
  const tf = gTf!
  return (x, y) => {
    const dx = x * T.breathe, dy = y * T.breathe
    const x1 = dx * T.ct - dy * T.st, y1 = dx * T.st + dy * T.ct
    const x2 = x1 * T.cyw, z2 = -x1 * T.syw
    const y3 = y1 * T.cpt - z2 * T.spt, z3 = y1 * T.spt + z2 * T.cpt
    const f = Math.max(0.6, Math.min(1.6, T.D / (T.D - z3)))
    return [tf.x + (T.cx + x2 * f) * T.k, tf.y + (T.cy + y3 * f) * T.k]
  }
}
/* círculo do plano da física projetado (polilinha de 120 lados), centro (ox, oy) relativo ao centro do giro */
function cosVolta(path: Path2D, proj: (x: number, y: number) => [number, number], r: number, rev: boolean, ox = 0, oy = 0): void {
  for (let i = 0; i <= 120; i++) {
    const a = (rev ? 120 - i : i) / 120 * 6.2832, q = proj(ox + Math.cos(a) * r, oy + Math.sin(a) * r)
    if (i) path.lineTo(q[0], q[1]); else path.moveTo(q[0], q[1])
  }
  path.closePath()
}
/* traço da borda (anéis e círculos): tracejado, pontilhado, contínuo; espessura e opacidade */
function cosTraco(ctx: CanvasRenderingContext2D, A: AparenciaDoAnel): void {
  const e = A.esp
  ctx.lineWidth = e
  ctx.lineCap = A.traco === 'pontilhado' ? 'round' : 'butt'
  ctx.setLineDash(A.traco === 'tracejado' ? [3 + 3 * e, 3 + 2 * e] : A.traco === 'pontilhado' ? [0.01, 2 + 3 * e] : [])
  ctx.globalAlpha = Math.min(1, A.op * Math.max(0.6, LUZ))
}
function cosRotulo(ctx: CanvasRenderingContext2D, P: Paleta, txt: string, x: number, y: number): void {
  ctx.globalAlpha = 1
  ctx.lineWidth = 3.5; ctx.strokeStyle = P.sp0; ctx.strokeText(txt, x, y)
  ctx.fillStyle = P.ink; ctx.fillText(txt, x, y)
}
/* vista Camadas: a borda de cada anel (tracejada, na cor das ligações) passa pelo mesmo giro/balanço das estrelas;
   o nome e a contagem da camada ficam no alto do anel, logo dentro da borda de fora */
function cosAneis(ctx: CanvasRenderingContext2D, P: Paleta, T: Giro): void {
  const proj = cosProjetor(T), fs = GF.rotTam + 1
  const volta = (path: Path2D, r: number, rev: boolean) => cosVolta(path, proj, r, rev)
  ctx.globalCompositeOperation = 'source-over'
  /* fundo de cada camada: a coroa entre a borda de dentro e a de fora (no miolo, o disco inteiro) */
  if (ANEL.fundo > 0) CAM.forEach((c, k) => {
    if (!c.n || CAM_COR.off[k]) return
    const pth = new Path2D()
    volta(pth, c.rout, false)
    if (c.rin) volta(pth, c.rin, true)
    ctx.globalAlpha = ANEL.fundo; ctx.fillStyle = CAM_COR.fundo[k] || P.cam[k]
    ctx.fill(pth, 'evenodd')
  })
  /* bordas: traço, espessura, opacidade e cor da camada */
  if (ANEL.traco !== 'nenhum') {
    cosTraco(ctx, ANEL)
    CAM.forEach((c, k) => {
      if (!c.n) return
      ctx.strokeStyle = CAM_COR.anel[k] || P.edgeFlat
      for (const r of c.rin ? [c.rin, c.rout] : [c.rout]) { const pth = new Path2D(); volta(pth, r, false); ctx.stroke(pth) }
    })
    ctx.setLineDash([]); ctx.lineCap = 'butt'
  }
  ctx.font = '600 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'
  /* de dentro para fora; anel fino demais para o rótulo caber: ele sobe o necessário para não encostar no de baixo */
  const LH = Math.ceil(fs * 1.35), a = -Math.PI / 2 - Math.atan2(T.st, T.ct)   // desfaz o giro: rótulo sempre no alto da tela
  let yMin = Infinity
  for (const c of CAM) {
    if (!c.n) continue
    const q = proj(Math.cos(a) * c.rout, Math.sin(a) * c.rout), txt = c.l + ' · ' + nfmt(c.n), y = Math.min(q[1] + 4, yMin - LH)
    yMin = y
    cosRotulo(ctx, P, txt, q[0], y)
  }
}
/* círculos da vista Projetos: fundo, borda e o nome do projeto no alto de cada um (sempre no alto da tela) */
function cosCirculos(ctx: CanvasRenderingContext2D, P: Paleta, T: Giro): void {
  const proj = cosProjetor(T), gs = [...PJC.entries()].filter(([, g]) => g.c)
  const circ = (g: { x: number; y: number; R: number }) => { const pth = new Path2D(); cosVolta(pth, proj, g.R, false, g.x - T.cx, g.y - T.cy); return pth }
  ctx.globalCompositeOperation = 'source-over'
  if (CIR.fundo > 0) for (const [p, g] of gs) {
    if (CIR_COR.off[p]) continue
    ctx.globalAlpha = CIR.fundo; ctx.fillStyle = CIR_COR.fundo[p] || pjCor(p)
    ctx.fill(circ(g))
  }
  if (CIR.traco !== 'nenhum') {
    cosTraco(ctx, CIR)
    for (const [p, g] of gs) { ctx.strokeStyle = CIR_COR.anel[p] || pjCor(p); ctx.stroke(circ(g)) }
    ctx.setLineDash([]); ctx.lineCap = 'butt'
  }
  const fs = GF.rotTam + 1, a = -Math.PI / 2 - Math.atan2(T.st, T.ct)
  ctx.font = '600 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'
  /* do maior para o menor; cada rótulo tenta dentro do topo, acima do círculo e abaixo dele, e fica no primeiro lugar
     livre (círculos pequenos juntos não empilham nomes); sem lugar, sai (o nome aparece ao passar sobre os docs) */
  const LH = Math.ceil(fs * 1.35), feitos: [number, number, number, number][] = []
  const livre = (x0: number, y0: number, x1: number, y1: number) => feitos.every(r => x1 < r[0] || x0 > r[2] || y1 < r[1] || y0 > r[3])
  for (const [p, g] of gs.sort((u, v) => v[1].c - u[1].c)) {
    const txt = pjNome(p) + ' · ' + nfmt(g.c), w = ctx.measureText(txt).width / 2 + 3
    const topo = proj(g.x - T.cx + Math.cos(a) * g.R, g.y - T.cy + Math.sin(a) * g.R)
    const base = proj(g.x - T.cx - Math.cos(a) * g.R, g.y - T.cy - Math.sin(a) * g.R)
    for (const [x, y] of [[topo[0], topo[1] + 4], [topo[0], topo[1] - LH - 2], [base[0], base[1] + 4]]) {
      if (!livre(x - w, y, x + w, y + LH)) continue
      feitos.push([x - w, y, x + w, y + LH])
      cosRotulo(ctx, P, txt, x, y)
      break
    }
  }
}

/* rótulos em px de tela, sob a estrela. Com foco: o foco e os vizinhos mais centrais (só eles). Em "Principais",
   sem foco: os mais centrais por PageRank — 25 no enquadramento, mais conforme o zoom. Grade de ocupação: rótulo
   que encostaria noutro já posto não é desenhado (sem amontoado) */
let cosGrid: Uint8Array | null = null
let cosNb: { id: string | null; v: unknown; list: NoG[] } = { id: null, v: null, list: [] }
function cosLabels(ctx: CanvasRenderingContext2D, P: Paleta, focus: NoG | null, nb: Set<number> | null): void {
  if (GF.rot === 'nenhum' || (GF.rot === 'foco' && !focus)) return
  const M = G!, fs = GF.rotTam, LH = Math.ceil(fs * 1.25), CW = 6, cols = Math.ceil(gW / CW) + 2, rows = Math.ceil(gH / CW) + 2
  if (!cosGrid || cosGrid.length !== cols * rows) cosGrid = new Uint8Array(cols * rows); else cosGrid.fill(0)
  const grid = cosGrid
  ctx.globalCompositeOperation = 'source-over'
  ctx.font = '500 ' + fs + 'px "Google Sans Variable", "Google Sans", system-ui, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round'
  const put = (n: NoG, force: boolean) => {      // force = o próprio foco: nome inteiro e sem disputar espaço
    if (n.px == null || n.py == null || !gVis[n.i]) return false
    const txt = force || n.lab.length <= 42 ? n.lab : n.lab.slice(0, 40) + '…'
    if (n._lwF !== fs || n._lwT !== txt) { n._lw = ctx.measureText(txt).width; n._lwF = fs; n._lwT = txt }
    const w = n._lw! + 4, sx = n.px, sy = n.py + n.pr! + 3
    const x0 = sx - w / 2, x1 = sx + w / 2, y1 = sy + LH
    if (x1 < 0 || x0 > gW || y1 < 0 || sy > gH) return false
    const c0 = Math.max(0, Math.floor(x0 / CW)), c1 = Math.min(cols - 1, Math.floor(x1 / CW))
    const r0 = Math.max(0, Math.floor(sy / CW)), r1 = Math.min(rows - 1, Math.floor(y1 / CW))
    if (!force) for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (grid[r * cols + c]) return false
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) grid[r * cols + c] = 1
    ctx.globalAlpha = 1
    ctx.lineWidth = 3.5; ctx.strokeStyle = P.sp0; ctx.strokeText(txt, sx, sy)
    ctx.fillStyle = P.ink; ctx.fillText(txt, sx, sy)
    return true
  }
  if (focus) {
    put(focus, true)
    if (cosNb.id !== focus.id || cosNb.v !== M)
      cosNb = { id: focus.id, v: M, list: [...nb!].map(j => M.nodes[j]).sort((a, b) => b.pagerank - a.pagerank) }
    let c = 0
    for (const m of cosNb.list) { if (c >= 40) break; if (put(m, false)) c++ }
    return
  }
  const k = gTf!.k, cap = Math.min(150, Math.round(25 * Math.max(1, Math.pow(k / (COS.kFit || k), 2))))
  let c = 0
  for (const n of M.byPr) {
    if (c >= cap) break
    if (n.orf || !gVis[n.i]) continue
    if (put(n, false)) c++
  }
}

/** nó sob o ponteiro, na tela girada: o mais perto dentro do alvo (estrela pequena ganha um alvo mínimo de 7 px) */
export function cosPick(ev: MouseEvent | TouchEvent | PointerEvent): NoG | null {
  if (!gCv) return null
  const src = 'touches' in ev ? (ev.touches[0] || ev.changedTouches[0]) : ev
  if (!src) return null
  const m = pointer(src, gCv), mx = m[0], my = m[1]
  let best: NoG | null = null, bd = Infinity
  for (const n of gVN) {
    if (n.px == null || n.py == null || !gVis[n.i]) continue
    const dx = n.px - mx, dy = n.py - my, d2 = dx * dx + dy * dy, rr = Math.max(n.pr! * 1.6 + 2, 7)
    if (d2 > rr * rr) continue
    if (!best || d2 < bd - 4 || (Math.abs(d2 - bd) <= 4 && n.sz! > best.sz!)) { best = n; bd = d2 }
  }
  return best
}
/** leva o doc ao centro da tela (zoom mínimo 0,9) */
export function cosCenter(n: NoG): void {
  if (!gZoom || !gCv || !gW || n.sx == null) return
  setAutoFit(false)
  const k = Math.max(gTf!.k, 0.9)
  const t = zoomIdentity.translate(gW / 2 - n.sx * k, gH / 2 - n.sy! * k).scale(k)
  select(gCv).transition().duration(RM ? 0 : 600).call(gZoom.transform, t)
}
/** enquadra o recorte (2–98 % dos docs), mais os anéis, os círculos e o anel dos órfãos inteiros */
export function cosFit(): void {
  if (!gZoom || !gCv || !gVN.length || !gW) return
  const pts = gVN.filter(n => n.x != null)
  if (!pts.length) return
  const X = (n: NoG) => n.sx != null ? n.sx : n.x!, Y = (n: NoG) => n.sy != null ? n.sy : n.y!
  const q = (arr: number[], p: number) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(p * (arr.length - 1))))]
  const xs = pts.map(X).sort((a, b) => a - b), ys = pts.map(Y).sort((a, b) => a - b)
  let x0 = q(xs, 0.02), x1 = q(xs, 0.98), y0 = q(ys, 0.02), y1 = q(ys, 0.98)
  const camR = gEmCamadas() && CAM.length ? Math.max(...CAM.map(c => c.rout)) * 1.04 : 0
  if (camR) {                                   // camadas: o anel de fora entra inteiro no quadro
    x0 = Math.min(x0, -camR); x1 = Math.max(x1, camR); y0 = Math.min(y0, -camR); y1 = Math.max(y1, camR)
  }
  if (gEmProjetos()) {                           // projetos: os círculos entram inteiros no quadro
    const cx = COS.cx || 0, cy = COS.cy || 0
    for (const g of PJC.values()) {
      if (!g.c) continue
      const e = (Math.hypot(g.x - cx, g.y - cy) + g.R) * 1.04
      x0 = Math.min(x0, cx - e); x1 = Math.max(x1, cx + e); y0 = Math.min(y0, cy - e); y1 = Math.max(y1, cy + e)
    }
  }
  if (COS.Rh && pts.some(n => n.orf)) {         // o anel dos órfãos entra inteiro no quadro
    const e = COS.Rh * 1.1
    x0 = Math.min(x0, COS.cx - e); x1 = Math.max(x1, COS.cx + e); y0 = Math.min(y0, COS.cy - e); y1 = Math.max(y1, COS.cy + e)
  }
  const pad = 60, w = Math.max(40, x1 - x0), hh = Math.max(40, y1 - y0)
  const k = Math.max(0.05, Math.min(2, Math.min((gW - 2 * pad) / w, (gH - 2 * pad) / hh)))
  const t = zoomIdentity.translate(gW / 2 - (x0 + x1) / 2 * k, gH / 2 - (y0 + y1) / 2 * k).scale(k)
  COS.kFit = k   // zoom do enquadramento: base da quantidade de rótulos
  select(gCv).transition().duration(RM ? 0 : 500).call(gZoom.transform, t)
}

registrarUniverso({ desenhar: cosRequest, escolher: cosPick, enquadrar: cosFit, giro: () => COS.th, aoMontar: cosDepth })
