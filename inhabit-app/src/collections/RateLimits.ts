import type { CollectionConfig } from 'payload'

/**
 * Compteurs anti-abus (connexions, mots de passe oubliés, formulaires, liseuse).
 * Une ligne = une tentative. La clé ne contient jamais l'adresse IP ni l'email en clair :
 * seulement une empreinte (voir lib/rateLimit.ts). Les lignes de plus de 2 jours sont effacées.
 * Invisible dans l'admin, illisible par l'API : seul le serveur s'en sert.
 */
export const RateLimits: CollectionConfig = {
  slug: 'rate-limits',
  labels: { singular: 'Compteur anti-abus', plural: 'Compteurs anti-abus' },
  admin: { hidden: true },
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [{ name: 'key', type: 'text', required: true, index: true }],
}
