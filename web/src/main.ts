// Entrada do painel (ADR-096). O JS antigo ainda roda inteiro de src/legacy/panel.js e migra para TS/TSX por
// área na etapa 4. A ordem dos imports importa: o d3 precisa estar em window.d3 antes do legacy rodar.
import './styles/panel.css'
import './vendor/d3'
import './legacy/panel.js'
