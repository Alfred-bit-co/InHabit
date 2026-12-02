import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import type { Member } from '@/payload-types'
import { canReadBook } from './memberProducts'
import { getPayloadClient } from './payload'

/** Membre connecté (compte lecteur du site), ou null. Un administrateur n'est pas un membre. */
export const getMember = cache(async (): Promise<Member | null> => {
  const payload = await getPayloadClient()
  try {
    const { user } = await payload.auth({ headers: await headers() })
    if (user && user.collection === 'members') return user as Member
  } catch {
    /* jeton invalide ou expiré */
  }
  return null
})

/** Pour les pages de l'espace membre : renvoie vers la connexion si besoin. */
export async function requireMember(next = '/espace-membre'): Promise<Member> {
  const member = await getMember()
  if (!member) redirect(`/espace-membre/connexion?suite=${encodeURIComponent(next)}`)
  return member
}

/** Page de paiement de la lecture en ligne (éditions numériques du livre). */
export const SUBSCRIBE_PATH = '/espace-membre/abonnement'

/**
 * Pour les pages de LECTURE du livre : il faut être connecté ET pouvoir lire le livre
 * (accès payé et validé, ou livre offert à tous dans l'admin). Sinon : page de paiement.
 * Les autres pages de l'espace membre sont ouvertes à tout membre connecté (requireMember).
 */
export async function requireSubscriber(next = '/espace-membre'): Promise<Member> {
  const member = await requireMember(next)
  if (!(await canReadBook(member))) redirect(SUBSCRIBE_PATH)
  return member
}

/** Membre connecté qui peut lire le livre, ou null (pour les actions et routes de lecture). */
export async function getSubscriber(): Promise<Member | null> {
  const member = await getMember()
  return member && (await canReadBook(member)) ? member : null
}

/**
 * N'accepte qu'un chemin interne pour la redirection après connexion.
 * Refuse « //site » et « /\site » (lus comme une autre adresse par les navigateurs) et les caractères de contrôle,
 * y compris après simplification du chemin (« /..//site » devient « //site »).
 */
export const safeNext = (value: unknown, fallback = '/espace-membre') => {
  const v = String(value ?? '')
  if (!v.startsWith('/') || v.startsWith('//') || /[\\\u0000-\u001f]/.test(v)) return fallback
  const base = 'http://interne.invalid'
  if (!URL.canParse(v, base)) return fallback
  const url = new URL(v, base)
  return url.origin === base && !url.pathname.startsWith('//') ? v : fallback
}

export const firstName = (m: Pick<Member, 'name' | 'email'>) =>
  (m.name || '').trim().split(/\s+/)[0] || m.email.split('@')[0]
