import { describe, expect, it } from 'vitest'
import { computePreorder, salePrice } from '../../src/lib/preorder'

const H = 3_600_000
const T0 = Date.parse('2026-12-16T08:00:00Z')

describe('prix de précommande', () => {
  it('applique la remise en centimes, sans erreur d’arrondi', () => {
    expect(salePrice(39.99, 25)).toBe(29.99)
    expect(salePrice(29, 25)).toBe(21.75)
    expect(salePrice(27000, 25)).toBe(20250)
  })
})

describe('compte à rebours de précommande', () => {
  const base = { active: true, durationHours: 48, regularPrice: 39.99, discountPercent: 25 }

  it('est inactif tant que l’offre n’est pas lancée', () => {
    const o = computePreorder({ ...base, active: false, startedAt: null }, T0)
    expect(o.live).toBe(false)
    expect(o.started).toBe(false)
  })

  it('est en cours pendant la durée choisie, puis se termine', () => {
    const c = { ...base, startedAt: new Date(T0).toISOString() }
    expect(computePreorder(c, T0 + 1 * H).live).toBe(true)
    expect(computePreorder(c, T0 + 47 * H).live).toBe(true)
    expect(computePreorder(c, T0 + 48 * H + 1).live).toBe(false)
    expect(computePreorder(c, T0 + 49 * H).scheduled).toBe(false)
  })

  it('peut être programmé à une date future', () => {
    const c = { ...base, startedAt: new Date(T0 + 5 * H).toISOString() }
    const avant = computePreorder(c, T0)
    expect(avant.live).toBe(false)
    expect(avant.scheduled).toBe(true)
    expect(computePreorder(c, T0 + 6 * H).live).toBe(true)
  })
})
