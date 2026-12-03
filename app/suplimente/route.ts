import { PAGINA_HTML } from './pagina'

// Cântarul suplimentelor: pagină publică, separată de restul platformei.
export const dynamic = 'force-static'

export function GET() {
  return new Response(PAGINA_HTML, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
