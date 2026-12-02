import { APIError, type CollectionAfterChangeHook, type CollectionBeforeChangeHook, type CollectionConfig } from 'payload'
import { adminOnly, isAdminUser } from '../access'
import { afterResponse, getAdminEmail, safeSend } from '../hooks/notify'
import { emailTable, escapeHtml } from '../lib/escape'
import { CURRENCIES, formatMoney } from '../lib/payments/money'
import { validateOrder } from '../lib/payments/orders'

export const ORDER_STATUS = [
  { label: 'En attente de paiement', value: 'en-attente' },
  { label: 'Payée — à valider par vous', value: 'a-valider' },
  { label: 'Payée', value: 'payee' },
  { label: 'Échouée', value: 'echouee' },
  { label: 'Expirée / abandonnée', value: 'expiree' },
  { label: 'Remboursée', value: 'remboursee' },
] as const

export const ORDER_PRODUCTS = [
  { label: 'Livre CONCEPT', value: 'livre' },
  { label: 'Accompagnement CONCEPT', value: 'accompagnement' },
  { label: 'Produit de l’espace membre', value: 'produit-membre' },
] as const

const signature = '<p style="font-family:Arial,sans-serif;color:#888">— InHabit_Archi</p>'

const p = (text: string) => `<p style="font-family:Arial,sans-serif">${text}</p>`

/** Délai annoncé au membre avant la validation de son paiement (réglage de l'espace membre). */
async function validationDelay(req: Parameters<CollectionAfterChangeHook>[0]['req']) {
  try {
    const space = await req.payload.findGlobal({ slug: 'member-space', depth: 0, req })
    return space.validationDelay?.trim() || '2 à 3 jours'
  } catch {
    return '2 à 3 jours'
  }
}

/**
 * Emails des commandes :
 * - payée, accès ouvert tout de suite : reçu au client + notification à l'administrateur ;
 * - payée, à valider : reçu au client (« vérification sous 2 à 3 jours ») + demande de validation à l'administrateur ;
 * - validée par l'administrateur : « votre accès est ouvert » au client.
 */
const paidMail: CollectionAfterChangeHook = async ({ doc, previousDoc, req }) => {
  const before = previousDoc?.status
  if (doc.status === before || (doc.status !== 'payee' && doc.status !== 'a-valider')) return doc
  const total = formatMoney(doc.amount, doc.currency)
  const site = (process.env.NEXT_PUBLIC_SERVER_URL || '').replace(/\/$/, '')
  const space = `<a href="${site}/espace-membre">${site}/espace-membre</a>`
  const hello = p(`Bonjour${doc.customerName ? ` ${escapeHtml(doc.customerName)}` : ''},`)
  const opensAccess = doc.grantsBookAccess || doc.memberProduct
  const adminEmail = await getAdminEmail(req)
  const details = emailTable([
    ['Référence', doc.reference],
    ['Produit', doc.label],
    ['Montant', total],
    ['Client', doc.customerName],
    ['Email', doc.email],
    ['Livraison', doc.shippingAddress],
  ])

  // Validée par l'administrateur : seul le client est prévenu
  if (before === 'a-valider' && doc.status === 'payee') {
    await afterResponse(() =>
      safeSend(req, {
        to: doc.email,
        subject: `Votre paiement est validé — ${doc.label}`,
        html: `${hello}${p(`Votre paiement pour <strong>${escapeHtml(doc.label)}</strong> (référence ${escapeHtml(doc.reference)}) a été vérifié et validé.`)}${p(`Votre accès est ouvert dans votre espace membre : ${space}.`)}${signature}`,
      }),
    )
    return doc
  }

  const toValidate = doc.status === 'a-valider'
  const delay = toValidate ? await validationDelay(req) : ''
  const clientLine = toValidate
    ? p(`Votre paiement doit maintenant être vérifié et validé par l’administrateur : comptez <strong>${escapeHtml(delay)} maximum</strong>. Vous recevrez un email dès que votre accès sera ouvert.`)
    : opensAccess
      ? p(`Votre accès est ouvert dans votre espace membre : ${space} (connectez-vous avec votre compte).`)
      : ''
  const adminUrl = `${site}/admin/collections/orders/${doc.id}`
  // Envoyés en parallèle, après la réponse : la page « Merci » s'affiche sans attendre les emails
  await afterResponse(() =>
    Promise.all([
      safeSend(req, {
        to: doc.email,
        subject: toValidate ? `Paiement reçu, en cours de vérification — ${doc.label}` : `Votre paiement est confirmé — ${doc.label}`,
        html: `${hello}${p(`Merci ! Votre paiement de <strong>${escapeHtml(total)}</strong> pour <strong>${escapeHtml(doc.label)}</strong> est bien reçu (référence ${escapeHtml(doc.reference)}).`)}${clientLine}${signature}`,
      }),
      safeSend(req, {
        to: adminEmail,
        subject: toValidate ? `[InHabit] Paiement à valider — ${doc.label}` : `[InHabit] Nouveau paiement — ${doc.label}`,
        html: toValidate
          ? `${p(`Un membre a payé. Vérifiez le paiement puis validez-le pour ouvrir son accès : <a href="${adminUrl}">ouvrir la commande</a> (bouton « Valider le paiement »).`)}${details}`
          : details,
      }),
    ]),
  )
  return doc
}

/** « À valider » → « Payée » uniquement par le bouton (qui ouvre aussi l'accès). */
const guardValidation: CollectionBeforeChangeHook = ({ data, originalDoc, operation, context }) => {
  if (operation !== 'update' || context.validating) return data
  if (originalDoc?.status === 'a-valider' && data.status && data.status !== 'a-valider' && data.status !== 'remboursee') {
    throw new APIError('Pour valider ce paiement, utilisez le bouton « Valider le paiement » : il ouvre aussi l’accès du membre.', 400, undefined, true)
  }
  return data
}

export const Orders: CollectionConfig = {
  slug: 'orders',
  labels: { singular: 'Commande', plural: 'Commandes' },
  defaultSort: '-createdAt',
  admin: {
    group: 'Ventes & membres',
    useAsTitle: 'reference',
    defaultColumns: ['reference', 'label', 'amount', 'status', 'email', 'createdAt'],
    hideAPIURL: true,
    components: {
      Description: {
        path: '/components/admin/Description#Description',
        clientProps: {
          text: 'Les paiements par carte faits sur le site. Le statut est posé automatiquement par le prestataire de paiement. « Payée — à valider par vous » : vérifiez le paiement, puis cliquez sur « Valider le paiement » dans la commande pour ouvrir l’accès du membre (il reçoit un email). Pour rembourser un client, faites-le dans Stripe : un remboursement total passe la commande en « Remboursée » et retire l’accès qu’elle avait ouvert ; un remboursement partiel ajoute seulement une note.',
        },
      },
    },
  },
  access: adminOnly,
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'reference', type: 'text', label: 'Référence', required: true, unique: true, index: true, admin: { readOnly: true } },
        {
          name: 'status',
          type: 'select',
          label: 'Statut',
          required: true,
          defaultValue: 'en-attente',
          options: [...ORDER_STATUS],
          index: true,
        },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'product', type: 'select', label: 'Produit', required: true, options: [...ORDER_PRODUCTS] },
        { name: 'label', type: 'text', label: 'Libellé', required: true },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'amount', type: 'number', label: 'Montant', required: true, min: 0, admin: { readOnly: true } },
        { name: 'currency', type: 'select', label: 'Devise', required: true, defaultValue: 'eur', options: [...CURRENCIES], admin: { readOnly: true } },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'email', type: 'email', label: 'Email du client', index: true },
        { name: 'customerName', type: 'text', label: 'Nom du client' },
      ],
    },
    { name: 'shippingAddress', type: 'textarea', label: 'Adresse de livraison (livre papier)' },
    {
      name: 'grantsBookAccess',
      type: 'checkbox',
      label: 'Donne accès à la lecture en ligne',
      defaultValue: false,
      admin: { readOnly: true },
    },
    {
      name: 'accessDays',
      type: 'number',
      label: 'Durée de l’accès (jours, vide = à vie)',
      admin: { readOnly: true, condition: (data) => Boolean(data?.grantsBookAccess) },
    },
    { name: 'editionId', type: 'text', admin: { hidden: true } },
    {
      name: 'memberProduct',
      type: 'relationship',
      relationTo: 'member-products',
      label: 'Produit de l’espace membre',
      admin: { readOnly: true, condition: (data) => Boolean(data?.memberProduct) },
    },
    {
      // Bouton « Valider le paiement » (commandes « à valider »)
      name: 'validation',
      type: 'ui',
      admin: {
        position: 'sidebar',
        components: { Field: '/components/admin/ValidateOrder#ValidateOrder' },
      },
    },
    {
      name: 'member',
      type: 'relationship',
      relationTo: 'members',
      label: 'Compte membre',
      admin: { position: 'sidebar' },
    },
    {
      name: 'coachingBooking',
      type: 'relationship',
      relationTo: 'coaching-bookings',
      label: 'Réservation d’accompagnement',
      admin: { position: 'sidebar' },
    },
    {
      type: 'collapsible',
      label: 'Détails techniques du paiement',
      admin: { initCollapsed: true, position: 'sidebar' },
      fields: [
        { name: 'provider', type: 'text', label: 'Prestataire', defaultValue: 'stripe', admin: { readOnly: true } },
        { name: 'providerSessionId', type: 'text', label: 'Session de paiement', index: true, admin: { readOnly: true } },
        { name: 'providerPaymentId', type: 'text', label: 'Identifiant du paiement', admin: { readOnly: true } },
        { name: 'paidAt', type: 'date', label: 'Payée le', admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } } },
        {
          name: 'accessGrantedAt',
          type: 'date',
          label: 'Accès ouvert le',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        { name: 'refundedAmount', type: 'number', label: 'Montant remboursé', admin: { readOnly: true } },
        {
          name: 'refundedAt',
          type: 'date',
          label: 'Remboursée en totalité le',
          admin: { readOnly: true, date: { pickerAppearance: 'dayAndTime' } },
        },
        {
          // « aucun », « vie » ou date de fin : sert à retirer seulement l'accès de cette commande si elle est remboursée
          name: 'accessBefore',
          type: 'text',
          label: 'Accès du membre avant cet achat',
          admin: { readOnly: true },
        },
      ],
    },
    {
      name: 'note',
      type: 'textarea',
      label: 'Note interne',
      admin: { position: 'sidebar' },
    },
  ],
  hooks: { beforeChange: [guardValidation], afterChange: [paidMail] },
  endpoints: [
    {
      // Validation d'un paiement par l'administrateur (bouton de la commande)
      path: '/:id/valider',
      method: 'post',
      handler: async (req) => {
        if (!isAdminUser(req.user)) return Response.json({ error: 'Réservé à l’administrateur' }, { status: 403 })
        const id = String(req.routeParams?.id ?? '')
        if (!/^\d+$/.test(id)) return Response.json({ error: 'Commande inconnue' }, { status: 404 })
        try {
          const result = await validateOrder(req.payload, id)
          if (!result.ok) return Response.json({ error: result.error }, { status: 409 })
          return Response.json({ ok: true })
        } catch (err) {
          console.error('[paiement] validation', err)
          return Response.json({ error: 'La validation a échoué, réessayez.' }, { status: 500 })
        }
      },
    },
  ],
}
