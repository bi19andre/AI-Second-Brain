// Datas-calendário "AAAA-MM-DD" (já locais de São Paulo, vindas do servidor), tratadas em UTC: sem fuso no meio.
export function pd(s: string): Date { const a = s.split('-'); return new Date(Date.UTC(+a[0], +a[1] - 1, +a[2])) }
export function ds(d: Date): string { return d.toISOString().slice(0, 10) }
export function addD(d: Date, n: number): Date { return new Date(d.getTime() + n * 86400000) }
/** segunda-feira da semana de s */
export function segunda(s: string): string { const d = pd(s); return ds(addD(d, -((d.getUTCDay() + 6) % 7))) }
/** dias de a até b (b − a) */
export function dias(a: string, b: string): number { return Math.round((pd(b).getTime() - pd(a).getTime()) / 86400000) }
/** 2026-12-04 → 04/12/2026; vazio → — */
export function br(s?: string | null): string { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4) : '—' }
/** 2026-12-04 → 04/12; vazio → — */
export function brc(s?: string | null): string { return s ? s.slice(8, 10) + '/' + s.slice(5, 7) : '—' }
export const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
