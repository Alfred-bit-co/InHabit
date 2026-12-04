import type { Payload } from 'payload'

/**
 * Accès automatique au livre pour l'administrateur.
 *
 * Un compte membre qui porte le même email qu'un compte administrateur reçoit
 * l'accès à vie au livre, SANS paiement.
 *
 * À n'appeler QUE lorsque la personne a prouvé qu'elle possède cet email :
 * - connexion Google (Google a vérifié l'adresse) ;
 * - lien « Mot de passe oublié » reçu dans cette boîte mail.
 * L'inscription par email ne vérifie pas l'adresse : sans cette preuve, n'importe
 * qui pourrait créer un compte avec l'email (public) de l'administrateur.
 *
 * Renvoie true si l'accès vient d'être accordé : l'appelant doit alors fermer les
 * autres sessions du compte, au cas où quelqu'un d'autre l'aurait créé avant.
 */
export async function grantAdminReaderAccess(payload: Payload, memberId: number, email: string): Promise<boolean> {
  const normalized = email.trim().toLowerCase()
  if (!normalized) return false

  const admins = await payload.count({ collection: 'users', where: { email: { equals: normalized } } })
  if (!admins.totalDocs) return false

  // Déjà lecteur à vie : rien à changer (et on ne ferme pas ses autres sessions)
  const member = await payload.findByID({ collection: 'members', id: memberId, depth: 0 })
  if (member.bookAccess && !member.bookAccessUntil) return false

  await payload.update({
    collection: 'members',
    id: memberId,
    data: { bookAccess: true, bookAccessUntil: null },
    depth: 0,
  })
  return true
}
