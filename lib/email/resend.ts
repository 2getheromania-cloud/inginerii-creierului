import { Resend } from 'resend'

const FROM = 'Inginerii Creierului <noreply@ingineriicreierului.ro>'

function client() {
  return new Resend(process.env.RESEND_API_KEY)
}

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL ?? 'https://app.ingineriicreierului.ro'
}

export async function sendMagicLinkEmail(email: string, link: string) {
  return client().emails.send({
    from: FROM,
    to: email,
    subject: 'Intră în contul tău — Inginerii Creierului',
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#166534">Bun venit înapoi!</h2>
        <p>Click pe butonul de mai jos pentru a te autentifica:</p>
        <a href="${link}" style="display:inline-block;background:#16a34a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Autentifică-te
        </a>
        <p style="color:#6b7280;font-size:13px">Link-ul expiră în 1 oră. Dacă nu ai solicitat acest link, ignoră acest email.</p>
      </div>`,
  })
}

export async function sendDailyReminder(email: string, name: string) {
  return client().emails.send({
    from: FROM,
    to: email,
    subject: '⏰ Reminder: completează raportul de azi',
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#166534">Salut, ${name || 'cursant'}!</h2>
        <p>Nu ai completat încă raportul zilnic de astăzi. Acordă 2 minute pentru a-ți monitoriza progresul.</p>
        <a href="${appUrl()}/dashboard" style="display:inline-block;background:#16a34a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Completează raportul
        </a>
      </div>`,
  })
}

const SLIDER_LABELS_RO: Record<string, string> = {
  energie:        'Energie',
  somn:           'Calitate somn',
  stres:          'Nivel stres',
  stare_generala: 'Stare generală',
  productivitate: 'Productivitate',
  digestie:       'Digestie',
  claritate:      'Claritate mentală',
  dispozitie:     'Dispoziție emoțională',
}

export async function sendWeeklySummary(
  email: string,
  name: string,
  week: number,
  avgSliders: Record<string, number>,
  completedDays: number
) {
  const sliderRows = Object.entries(avgSliders)
    .map(([k, v]) => {
      const label = SLIDER_LABELS_RO[k] ?? k
      // La stres, un număr mic e bun
      const bun = k === 'stres' ? v <= 4 : v >= 7
      const mediu = k === 'stres' ? v <= 6 : v >= 5
      const color = bun ? '#16a34a' : mediu ? '#d97706' : '#dc2626'
      return `<tr>
        <td style="padding:6px 8px;color:#374151">${label}</td>
        <td style="padding:6px 8px;font-weight:700;color:${color}">${v.toFixed(1)}/10</td>
      </tr>`
    })
    .join('')

  return client().emails.send({
    from: FROM,
    to: email,
    subject: `📊 Rezumat săptămâna ${week} — Inginerii Creierului`,
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#166534">Rezumat săptămâna ${week}</h2>
        <p>Salut, ${name || 'cursant'}! Iată cum a decurs săptămâna ta:</p>
        <p><strong>Zile raportate:</strong> ${completedDays}/7</p>
        <h3>Medii indicatori</h3>
        <table style="border-collapse:collapse;width:100%">${sliderRows}</table>
        <a href="${appUrl()}/istoric" style="display:inline-block;background:#16a34a;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Vezi istoricul complet
        </a>
      </div>`,
  })
}

export async function sendInactivityAlert(
  adminEmail: string,
  cursantName: string,
  cursantEmail: string,
  daysMissed: number
) {
  return client().emails.send({
    from: FROM,
    to: adminEmail,
    subject: `⚠️ Inactivitate: ${cursantName || cursantEmail} (${daysMissed} zile)`,
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#dc2626">Alertă inactivitate</h2>
        <p><strong>${cursantName || cursantEmail}</strong> nu a raportat în ultimele <strong>${daysMissed} zile</strong>.</p>
        <p>Email: ${cursantEmail}</p>
        <a href="${appUrl()}/admin" style="display:inline-block;background:#dc2626;color:#fff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Vezi în admin
        </a>
      </div>`,
  })
}

export async function sendPrivateChatNotification(
  toEmail: string,
  toName: string | null,
  fromName: string,
  preview: string,
) {
  const short = preview.slice(0, 120) + (preview.length > 120 ? '...' : '')
  return client().emails.send({
    from: FROM,
    to: toEmail,
    subject: 'Ai un mesaj nou în Inginerii Creierului',
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <h2 style="color:#166534">Mesaj nou de la ${fromName}</h2>
        <p>Salut, ${toName || 'utilizator'}!</p>
        <blockquote style="border-left:3px solid #16a34a;padding-left:12px;color:#374151;font-style:italic;margin:16px 0">
          "${short}"
        </blockquote>
        <a href="${appUrl()}/mesaje" style="display:inline-block;background:#16a34a;color:#fff;padding:12px 24px;border-radius:8px;text-decoration:none;font-weight:600;margin:16px 0">
          Deschide conversația
        </a>
        <p style="color:#9ca3af;font-size:12px;margin-top:24px">
          Primești acest email deoarece ai un mesaj necitit în Inginerii Creierului.
        </p>
      </div>`,
  })
}

export async function sendManualNotification(email: string, subject: string, message: string) {
  return client().emails.send({
    from: FROM,
    to: email,
    subject,
    html: `
      <div style="font-family:Inter,sans-serif;max-width:480px;margin:0 auto;padding:32px">
        <div style="white-space:pre-wrap">${message.replace(/\n/g, '<br>')}</div>
        <hr style="margin:24px 0;border-color:#e5e7eb">
        <p style="color:#6b7280;font-size:13px">— Echipa Inginerii Creierului</p>
      </div>`,
  })
}

/**
 * Rezultatele celor 5 teste, trimise de pe pagina publică.
 *
 * Textul vine de la un participant, deci se scapă înainte de a intra în HTML:
 * altfel un nume cu paranteze unghiulare ar strica mesajul din inbox.
 */
export async function sendRezultateTeste(email: string, cine: string, rezumat: string) {
  const scapa = (t: string) =>
    t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return client().emails.send({
    from: FROM,
    to: email,
    subject: `Teste completate — ${cine}`,
    html: `
      <div style="font-family:Inter,sans-serif;max-width:560px;margin:0 auto;padding:32px">
        <h2 style="color:#166534;margin:0 0 8px">${scapa(cine)} a completat testele</h2>
        <p style="color:#6b7280;font-size:14px;margin:0 0 20px">
          Rezultatul e și în tablă, în lista „Rezultate prospecți (înainte de 1:1)".
        </p>
        <pre style="white-space:pre-wrap;font-family:inherit;font-size:14px;line-height:1.6;background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:16px;margin:0">${scapa(rezumat)}</pre>
        <p style="margin:20px 0 0">
          <a href="${appUrl()}/admin/tabla" style="color:#166534">Deschide tabla</a>
        </p>
      </div>`,
  })
}
