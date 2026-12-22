import { describe, expect, it } from 'vitest'
import { checkRate, confirmationsPaused, HP_FIELD, looksLikeBot, TIMER_FIELD } from '../../src/lib/antiSpam'
import { clientIp, consume } from '../../src/lib/rateLimit'

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}

describe('détection de robots', () => {
  const now = 1_800_000_000_000
  it('laisse passer un humain', () => {
    expect(looksLikeBot(form({ [HP_FIELD]: '', [TIMER_FIELD]: String(now - 8000) }), now)).toBeNull()
  })
  it('laisse passer si le minuteur est absent (JavaScript coupé)', () => {
    expect(looksLikeBot(form({}), now)).toBeNull()
  })
  it('repère le champ piège rempli', () => {
    expect(looksLikeBot(form({ [HP_FIELD]: 'http://spam' }), now)).toBe('champ-piege')
  })
  it('repère un envoi trop rapide', () => {
    expect(looksLikeBot(form({ [TIMER_FIELD]: String(now - 300) }), now)).toBe('trop-rapide')
  })
  it('ne prend pas pour un robot un téléphone dont l’horloge est en avance', () => {
    expect(looksLikeBot(form({ [TIMER_FIELD]: String(now + 5 * 60_000) }), now)).toBeNull()
  })
  it('n’utilise plus un nom de champ rempli par l’autofill', () => {
    expect(HP_FIELD).not.toMatch(/website|url|site|email|phone|name/i)
  })
})

/**
 * Faux Payload : `byEmail` envois récents de la même adresse dans le formulaire, `all` au total ;
 * les compteurs par adresse IP (collection rate-limits) sont gardés en mémoire.
 */
const fakePayload = (byEmail = 0, all = 0) => {
  const rows: { key: string; createdAt: number }[] = []
  return {
    rows,
    count: async ({ collection, where }: { collection: string; where: { and?: { key?: { equals: string }; createdAt?: { greater_than: string } }[] } }) => {
      if (collection !== 'rate-limits') return { totalDocs: where.and ? byEmail : all }
      const key = where.and?.find((c) => c.key)?.key?.equals
      const since = Date.parse(where.and?.find((c) => c.createdAt)?.createdAt?.greater_than ?? '0')
      return { totalDocs: rows.filter((r) => r.key === key && r.createdAt > since).length }
    },
    create: async ({ data }: { data: { key: string } }) => {
      rows.push({ key: data.key, createdAt: now })
      return data
    },
    delete: async () => ({ docs: [] }),
  }
}
const now = 1_800_000_000_000

describe('plafond d’envois', () => {
  it('accepte un envoi normal', async () => {
    expect(await checkRate(fakePayload(0, 3) as never, 'contact-messages', 'a@b.co', '1.2.3.4', 3, now)).toBe('ok')
  })
  it('bloque la même adresse email après 3 envois en 10 minutes', async () => {
    expect(await checkRate(fakePayload(3, 3) as never, 'contact-messages', 'a@b.co', '1.2.3.4', 3, now)).toBe('email')
  })
  it('bloque une même adresse IP qui change d’email à chaque envoi', async () => {
    const p = fakePayload() as never
    const verdicts = []
    for (let i = 0; i < 6; i++) verdicts.push(await checkRate(p, 'contact-messages', `robot${i}@spam.co`, '6.6.6.6', 3, now))
    expect(verdicts).toEqual(['ok', 'ok', 'ok', 'ok', 'ok', 'ip'])
  })
  it('ne bloque pas les autres visiteurs quand un robot atteint sa limite', async () => {
    const p = fakePayload() as never
    for (let i = 0; i < 10; i++) await checkRate(p, 'contact-messages', `robot${i}@spam.co`, '6.6.6.6', 3, now)
    expect(await checkRate(p, 'contact-messages', 'vrai@client.fr', '7.7.7.7', 3, now)).toBe('ok')
  })
  it('limite les réservations de rendez-vous à 2 par jour et par adresse IP', async () => {
    const p = fakePayload() as never
    const verdicts = []
    for (let i = 0; i < 3; i++) verdicts.push(await checkRate(p, 'appointments', `r${i}@spam.co`, '6.6.6.6', 3, now))
    expect(verdicts).toEqual(['ok', 'ok', 'ip'])
  })
  it('n’applique pas de limite par IP quand l’adresse est inconnue (scripts)', async () => {
    const p = fakePayload() as never
    for (let i = 0; i < 10; i++) expect(await checkRate(p, 'appointments', `r${i}@x.co`, '', 3, now)).toBe('ok')
  })
  it('suspend les accusés de réception au-delà de 40 envois en 10 minutes', async () => {
    expect(await confirmationsPaused(fakePayload(0, 39) as never, 'contact-messages', now)).toBe(false)
    expect(await confirmationsPaused(fakePayload(0, 40) as never, 'contact-messages', now)).toBe(true)
  })
})

describe('limiteur par adresse IP', () => {
  it('ne garde jamais l’adresse IP en clair', async () => {
    const p = fakePayload()
    await consume(p as never, 'login', '203.0.113.9', [{ max: 5, windowMs: 60_000 }], now)
    expect(p.rows[0].key).not.toContain('203.0.113.9')
  })
  it('lit l’adresse IP posée par l’hébergeur', () => {
    expect(clientIp(new Headers({ 'x-real-ip': '1.1.1.1', 'x-forwarded-for': '2.2.2.2' }))).toBe('1.1.1.1')
    expect(clientIp(new Headers({ 'x-forwarded-for': '2.2.2.2, 10.0.0.1' }))).toBe('2.2.2.2')
    expect(clientIp(new Headers())).toBe('')
  })
})
