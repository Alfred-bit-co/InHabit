import type { Payload } from 'payload'
import { canReadFile, readerKey, readFileRange, scramble, verifyReaderToken } from '@/lib/bookFile'
import { escapeHtml } from '@/lib/escape'
import { getSubscriber } from '@/lib/member'
import { getPayloadClient } from '@/lib/payload'
import { consume, DAY } from '@/lib/rateLimit'
import type { Member } from '@/payload-types'

export const dynamic = 'force-dynamic'

/** Taille maximale d'un morceau : le fichier entier n'est jamais envoyé d'un coup. */
const MAX_CHUNK = 512 * 1024

/** Taille des morceaux demandés par la liseuse (rangeChunkSize de PdfReader). */
const READER_CHUNK = 256 * 1024

/**
 * Lecture du livre sur 24 h, en nombre de morceaux :
 * - au-delà de 1,5 fois le livre, l'administrateur reçoit une alerte (copie probable) ;
 * - au-delà de 4 fois le livre (+ une marge), la liseuse est mise en pause jusqu'au lendemain.
 * Un lecteur normal ne lit qu'une partie du livre par jour : la liseuse ne charge que les pages affichées.
 */
const readingQuota = (filesize: number) => {
  const book = Math.ceil(filesize / READER_CHUNK)
  return { alertAt: Math.ceil(book * 1.5) + 20, max: book * 4 + 50 }
}

async function alertAdmin(payload: Payload, member: Member) {
  try {
    const settings = await payload.findGlobal({ slug: 'site-settings', depth: 0 })
    const to = settings?.notificationEmail || process.env.ADMIN_EMAIL
    if (!to) return
    const site = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
    await payload.sendEmail({
      to,
      subject: '[InHabit] Lecture inhabituelle du livre PDF',
      html: `<p style="font-family:Arial,sans-serif">Le membre <strong>${escapeHtml(member.name || '')} &lt;${escapeHtml(member.email)}&gt;</strong> a chargé en 24 heures plus de 1,5 fois le livre complet dans la liseuse. Cela peut indiquer une tentative de copie du PDF.</p><p style="font-family:Arial,sans-serif">Au-delà de 4 fois, la liseuse se met en pause pour ce compte jusqu’au lendemain. Vous pouvez retirer son accès dans sa fiche : <a href="${site}/admin/collections/members/${member.id}">ouvrir la fiche du membre</a>.</p>`,
    })
  } catch (err) {
    console.error('[livre] alerte de lecture', err)
  }
}

const deny = (status: number, msg: string) =>
  new Response(msg, { status, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } })

/**
 * Morceaux brouillés du livre PDF, pour la liseuse uniquement.
 * Refuse : visiteur non connecté, membre sans accès, jeton absent/expiré,
 * ouverture directe dans un onglet, demande sans plage d'octets ou trop grande.
 */
export async function GET(request: Request) {
  const member = await getSubscriber()
  if (!member) return deny(401, 'Abonnement requis')

  // Uniquement depuis la liseuse (fetch), jamais en ouvrant l'adresse dans un onglet
  const dest = request.headers.get('sec-fetch-dest')
  if (dest && dest !== 'empty') return deny(403, 'Accès réservé à la liseuse')

  const token = request.headers.get('x-inhabit-reader') || ''
  const verified = verifyReaderToken(token, member.id)
  if (!verified) return deny(403, 'Session de lecture expirée : rechargez la page')

  const payload = await getPayloadClient()
  const file = await payload.findByID({ collection: 'book-files', id: verified.fileId, depth: 0, disableErrors: true })
  if (!file || !file.filesize || !(await canReadFile(member, file))) return deny(403, 'Accès non autorisé')

  // Quota de lecture sur 24 h (alerte puis pause) : limite la copie complète du PDF
  const quota = readingQuota(file.filesize)
  const reading = await consume(payload, 'pdf', String(member.id), [{ max: quota.max, windowMs: DAY }])
  if (!reading.ok) return deny(429, 'Limite de lecture atteinte pour aujourd’hui')
  if (reading.count === quota.alertAt) {
    console.warn('[livre] lecture inhabituelle, membre', member.id)
    await alertAdmin(payload, member)
  }

  const match = /^bytes=(\d+)-(\d+)$/.exec(request.headers.get('range') || '')
  if (!match) return deny(416, 'Plage requise')
  const start = Number(match[1])
  const end = Math.min(Number(match[2]), file.filesize - 1, start + MAX_CHUNK - 1)
  if (start > end) return deny(416, 'Plage invalide')

  try {
    const chunk = scramble(await readFileRange(file, start, end), readerKey(token), start)
    return new Response(Buffer.from(chunk), {
      status: 206,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Range': `bytes ${start}-${start + chunk.length - 1}/${file.filesize}`,
        'Cache-Control': 'private, no-store, max-age=0',
        'X-Robots-Tag': 'noindex',
        'X-Content-Type-Options': 'nosniff',
      },
    })
  } catch (err) {
    console.error('[livre] lecture du fichier', err)
    return deny(500, 'Lecture impossible')
  }
}
