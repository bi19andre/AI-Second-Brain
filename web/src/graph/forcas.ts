// Forças próprias do mapa (além das do d3-force): parede dos anéis (vista Camadas), separação dos projetos (vista
// livre) e círculos dos projetos (vista Projetos). Cada uma lê o estado do recorte por uma função (o motor troca
// os anéis e os círculos a cada recorte, a força continua a mesma).
import type { Force } from 'd3-force'
import { CAM_GAP, CEN_K, GF, REP_K, gEmProjetos, gPlano } from './config'
import { cosHash, type Anel, type Circulo, type LigacaoG, type NoG } from './modelo'

type ForcaG = Force<NoG, LigacaoG>

/* força de cada ligação = a regra do d3 (e do Obsidian): 1 ÷ ligações do nó com MENOS ligações, × o slider.
   Hub com centenas de folhas não engole o mapa; as folhas ficam penduradas em cacho em volta dele */
export function linkStr(l: LigacaoG): number { return GF.lf / Math.max(1, Math.min(l.source.vd || 1, l.target.vd || 1)) }

/** força do centro (forceX/forceY); nas vistas planas, zero: projetos puxam cada círculo inteiro (gForcaCirculos) */
export function gCentroStr(): number { return gPlano() ? 0 : GF.cent * CEN_K }

/* parede dos anéis: a repulsão de milhares de docs vence qualquer força radial, então o limite é duro — se o passo
   levaria o doc para fora do seu anel, a velocidade é cortada para ele parar na borda (o d3 faz assim na colisão) */
export function gParedeCamadas(aneis: () => Anel[]): ForcaG {
  let nodes: NoG[] = []
  const f = (() => {
    const CAM = aneis()
    for (const n of nodes) {
      if (n.fx != null) continue
      const c = CAM[n.cam]
      if (!c) continue
      const px = n.x! + n.vx!, py = n.y! + n.vy!, r = Math.hypot(px, py)
      if (r >= c.rin && r <= c.rout) continue
      const t = r < c.rin ? c.rin + 1 : c.rout - 1
      let ux = px / r, uy = py / r
      if (!(r > 1e-6)) { const a = cosHash(n.id, 93) * 6.2832; ux = Math.cos(a); uy = Math.sin(a) }
      n.vx = ux * t - n.x!; n.vy = uy * t - n.y!
    }
  }) as ForcaG
  f.initialize = ns => { nodes = ns }
  return f
}

/* separação dos projetos: repulsão a mais entre docs de projetos DIFERENTES (a do mesmo projeto não muda), GF.sep ×
   a repulsão de cada doc. Calculada pelo centro de cada projeto — de longe, um projeto empurra como se toda a massa
   estivesse no centro dele (a aproximação do d3) —, então custa N + P² por passo, não N². O empurrão no centro de A
   vale a soma, para cada outro projeto B, de força × docs de B ÷ distância; todo doc de A recebe o mesmo, e o projeto
   se move inteiro, sem se deformar. A força central (que puxa cada doc para o meio) segura o conjunto: o projeto
   pequeno sai da borda do grande e fica em ilha. Distância mínima = o raio dos dois discos: projetos sobrepostos no
   começo não explodem; centros coincidentes se separam numa direção fixa por nome */
export function gForcaProjetos(): ForcaG {
  let nodes: NoG[] = []
  type P = { x: number; y: number; n: number; ax: number; ay: number; r?: number }
  const f = ((alpha: number) => {
    const k = GF.sep * GF.rep * REP_K
    if (!(k > 0) || gPlano()) return   // camadas: raio do anel; projetos: a separação vira folga entre os círculos
    const G_ = new Map<string, P>()
    for (const n of nodes) {
      if (!n.projeto) continue
      let g = G_.get(n.projeto)
      if (!g) G_.set(n.projeto, g = { x: 0, y: 0, n: 0, ax: 0, ay: 0 })
      g.x += n.x!; g.y += n.y!; g.n++
    }
    const gs = [...G_.entries()]
    if (gs.length < 2) return
    for (const [, g] of gs) { g.x /= g.n; g.y /= g.n; g.r = Math.sqrt(g.n) * 12 }
    for (let i = 0; i < gs.length; i++) {
      const [na, a] = gs[i]
      for (let j = i + 1; j < gs.length; j++) {
        const [nb, b] = gs[j]
        let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy
        if (d2 < 1e-6) { const t = cosHash(na + '|' + nb, 97) * 6.2832; dx = Math.cos(t); dy = Math.sin(t); d2 = 1 }
        const d = Math.sqrt(d2), dMin = a.r! + b.r!, q = k * alpha / Math.max(d, dMin) / d
        a.ax += dx * q * b.n; a.ay += dy * q * b.n
        b.ax -= dx * q * a.n; b.ay -= dy * q * a.n
      }
    }
    for (const n of nodes) {
      if (n.fx != null || !n.projeto) continue
      const g = G_.get(n.projeto)!
      n.vx! += g.ax; n.vy! += g.ay
    }
  }) as ForcaG
  f.initialize = ns => { nodes = ns }
  return f
}

/* vista Projetos: cada projeto num círculo próprio. Centro = a média dos docs dele, recalculada a cada passo. Dois
   raios: a parede (Rmax, área ∝ docs do projeto, a densidade dos anéis) só contém — doc sem ligação não foge —, e o
   círculo (R) envolve o que o projeto ocupa de fato (todos os docs, com folga), nunca maior que a parede: projeto
   muito ligado se junta no meio e o círculo acompanha. A parede não depende de R (se dependesse, cortar o passo na
   borda encolheria R, que encolheria a parede, até o projeto virar um ponto). Por passo: (1) círculos sobrepostos se
   afastam (folga CAM_GAP + separação dos projetos), o menor anda mais, como a colisão do d3; (2) a força central puxa
   o projeto inteiro para o meio, e cada doc para o centro do SEU projeto (a mesma força: cada projeto vira um disco do
   Obsidian, e doc solto não fica longe); (3) cada doc anda junto com o seu círculo e não passa da parede */
export function gForcaCirculos(circulos: () => Map<string, Circulo>): ForcaG {
  let nodes: NoG[] = []
  const f = ((alpha: number) => {
    const PJC = circulos()
    if (!gEmProjetos() || !PJC.size) return
    for (const g of PJC.values()) { g.sx = 0; g.sy = 0; g.c = 0; g.vx = 0; g.vy = 0 }
    for (const n of nodes) { const g = n.projeto && PJC.get(n.projeto); if (g) { g.sx! += n.x!; g.sy! += n.y!; g.c++ } }
    const gs = [...PJC.entries()].filter(([, g]) => g.c)
    for (const [, g] of gs) { g.x = g.sx! / g.c; g.y = g.sy! / g.c; g.d2 = [] }
    for (const n of nodes) { const g = n.projeto && PJC.get(n.projeto); if (g && g.c) g.d2!.push((n.x! - g.x) ** 2 + (n.y! - g.y) ** 2) }
    for (const [, g] of gs) {
      g.d2!.sort((a, b) => a - b)
      g.R = Math.min(g.Rmax, Math.sqrt(g.d2![g.d2!.length - 1]) * 1.04 + 14)
      g.d2 = null
    }
    const folga = CAM_GAP + GF.sep * 120
    for (let i = 0; i < gs.length; i++) {
      const [na, a] = gs[i]
      for (let j = i + 1; j < gs.length; j++) {
        const [nb, b] = gs[j]
        let dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy)
        const min = a.R + b.R + folga
        if (d >= min) continue
        if (d < 1e-6) { const t = cosHash(na + '|' + nb, 97) * 6.2832; dx = Math.cos(t); dy = Math.sin(t); d = 1 }
        const o = (min - d) / d * 0.5, wa = b.c / (a.c + b.c)
        a.vx! += dx * o * wa; a.vy! += dy * o * wa
        b.vx! -= dx * o * (1 - wa); b.vy! -= dy * o * (1 - wa)
      }
    }
    const s = GF.cent * CEN_K * alpha
    for (const [, g] of gs) { g.vx! -= g.x * s; g.vy! -= g.y * s }
    for (const n of nodes) {
      const g = n.projeto && PJC.get(n.projeto)
      if (!g || !g.c || n.fx != null) continue
      n.vx! += g.vx! + (g.x - n.x!) * s; n.vy! += g.vy! + (g.y - n.y!) * s
      const cx = g.x + g.vx!, cy = g.y + g.vy!, px = n.x! + n.vx! - cx, py = n.y! + n.vy! - cy, r = Math.hypot(px, py), lim = g.Rmax - 1
      if (r <= lim) continue
      n.vx = cx + px / r * lim - n.x!; n.vy = cy + py / r * lim - n.y!
    }
  }) as ForcaG
  f.initialize = ns => { nodes = ns }
  return f
}
