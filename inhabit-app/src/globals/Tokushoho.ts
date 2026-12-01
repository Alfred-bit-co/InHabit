import type { Field, FieldAccess, GlobalConfig } from 'payload'
import { anyone, isAdmin, isAdminUser } from '../access'

const TODO = 'À compléter'

/**
 * Valeur « communiquée sur demande » : masquée pour tout le monde sauf l'administrateur.
 * Le contrôle est fait sur le champ lui-même, car le global est lisible publiquement :
 * cacher la valeur seulement sur la page la laisserait visible dans /api/globals/tokushoho.
 */
const hiddenWhen =
  (flag: string): FieldAccess =>
  ({ req, doc }) =>
    isAdminUser(req.user) || (doc as Record<string, unknown> | undefined)?.[flag] !== true

/** Un champ + sa case « sur demande ». */
const onRequest = (name: string, label: string): Field[] => [
  {
    name,
    type: 'textarea',
    label,
    defaultValue: TODO,
    access: { read: hiddenWhen(`${name}OnRequest`) },
    admin: { rows: 2 },
  },
  {
    name: `${name}OnRequest`,
    type: 'checkbox',
    label: 'Afficher « communiqué sans délai sur demande » au lieu de la valeur',
    defaultValue: false,
  },
]

const text = (name: string, label: string, description?: string): Field => ({
  name,
  type: 'textarea',
  label,
  defaultValue: TODO,
  admin: { rows: 2, description },
})

/** Mentions obligatoires de la loi japonaise sur la vente à distance (特定商取引法), affichées sur /tokushoho. */
export const Tokushoho: GlobalConfig = {
  slug: 'tokushoho',
  label: 'Mentions de vente (Japon)',
  admin: {
    group: 'Réglages',
    hideAPIURL: true,
    components: {
      elements: {
        Description: {
          path: '/components/admin/Description#Description',
          clientProps: {
            text: 'Page légale japonaise « 特定商取引法に基づく表記 », demandée par Stripe Japon et affichée sur /tokushoho. Remplacez chaque « À compléter » avant d’ouvrir les paiements.',
          },
        },
      },
    },
  },
  access: { read: anyone, update: isAdmin },
  fields: [
    ...onRequest('legalName', 'Nom légal du vendeur (販売業者)'),
    ...onRequest('address', 'Adresse (所在地)'),
    ...onRequest('phone', 'Téléphone (電話番号)'),
    {
      name: 'email',
      type: 'email',
      label: 'Email (メールアドレス)',
      admin: { description: 'Vide = « À compléter » sur la page.' },
    },
    { name: 'manager', type: 'text', label: 'Responsable de l’activité (運営統括責任者)', defaultValue: TODO },
    text('price', 'Prix (販売価格)', 'Prix TTC, taxe de consommation incluse.'),
    text('extraFees', 'Frais supplémentaires (商品代金以外の必要料金)', 'Par exemple : livraison, frais de connexion.'),
    text('paymentMethods', 'Moyens de paiement (支払方法)'),
    text('paymentTiming', 'Moment du paiement (支払時期)'),
    text('delivery', 'Délai de livraison (引渡時期)'),
    text('returnsDefective', 'Annulation et retours : produit défectueux (不良品の場合)'),
    text('returnsOther', 'Annulation et retours : produit non défectueux (不良品以外の場合)'),
    text('requirements', 'Environnement requis (動作環境)', 'Par exemple : navigateur récent pour la liseuse.'),
    {
      name: 'supportHours',
      type: 'text',
      label: 'Heures de support (サポート受付時間), facultatif',
      admin: { description: 'Vide = la ligne n’apparaît pas.' },
    },
  ],
}
