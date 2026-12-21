import { describe, expect, it } from 'vitest'
import { checkRate, HP_FIELD, looksLikeBot, TIMER_FIELD } from '../../src/lib/antiSpam'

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

describe('plafond d’envois', () => {
  const fake = (byEmail: number, all: number) =>
    ({
      count: async ({ where }: { where: { and?: unknown[] } }) => ({ totalDocs: where.and ? byEmail : all }),
    }) as never

  it('accepte un envoi normal', async () => {
    expect(await checkRate(fake(0, 3), 'contact-messages', 'a@b.co')).toBe('ok')
  })
  it('bloque la même adresse email après 3 envois en 10 minutes', async () => {
    expect(await checkRate(fake(3, 3), 'contact-messages', 'a@b.co')).toBe('email')
  })
  it('bloque tout le monde au-delà du plafond global', async () => {
    expect(await checkRate(fake(0, 40), 'contact-messages', 'a@b.co')).toBe('global')
  })
  it('sans email, seul le plafond global compte', async () => {
    expect(await checkRate(fake(99, 5), 'topic-suggestions', '')).toBe('ok')
  })
})
