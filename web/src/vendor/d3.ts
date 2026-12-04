// d3 só com o que o painel usa (8 submódulos, por import: sem CDN). O JS antigo (src/legacy/panel.js) lê o
// global window.d3; o código novo importa direto dos submódulos. Sai quando o legacy acabar.
import { max } from 'd3-array'
import { drag } from 'd3-drag'
import { forceLink, forceManyBody, forceRadial, forceSimulation, forceX, forceY } from 'd3-force'
import { scaleBand, scaleLinear, scalePoint, scaleUtc } from 'd3-scale'
import { pointer, select } from 'd3-selection'
import { area, curveMonotoneX, curveStepAfter, line } from 'd3-shape'
import { utcMonday, utcMonth } from 'd3-time'
import { zoom, zoomIdentity } from 'd3-zoom'

const biblioteca = {
  max, drag, forceLink, forceManyBody, forceRadial, forceSimulation, forceX, forceY,
  scaleBand, scaleLinear, scalePoint, scaleUtc, pointer, select, area, curveMonotoneX, curveStepAfter, line,
  utcMonday, utcMonth, zoom, zoomIdentity,
}

export const d3 = biblioteca

declare global {
  interface Window { d3: typeof biblioteca }
  // o legado usa o nome solto (d3.select…): é a mesma window.d3
  var d3: typeof biblioteca
}
window.d3 = d3
