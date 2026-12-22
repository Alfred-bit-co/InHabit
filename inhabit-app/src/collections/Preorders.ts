import type { CollectionAfterChangeHook, CollectionConfig } from 'payload'
import { adminOnly } from '../access'
import { notifyOnCreate, safeSend } from '../hooks/notify'
import { emailTable, escapeHtml } from '../lib/escape'
import { formatMoney } from '../lib/payments/money'
import { siteUrl } from '../lib/payments/provider'

const signature = '<p style="font-family:Arial,sans-serif;color:#888">— InHabit_Archi</p>'

/** Quand l'administrateur passe une précommande en « Confirmée », le client reçoit un email : sa place est gardée. */
const preorderConfirmedMail: CollectionAfterChangeHook = async ({ doc, previousDoc, operation, req, context }) => {
  if (operation !== 'update' || doc.status !== 'confirmee' || previousDoc?.status === 'confirmee') return doc
  if (context.skipStatusMail) return doc
  await safeSend(req, {
    to: doc.email,
    subject: 'Votre précommande du livre CONCEPT est confirmée',
    html: `<p style="font-family:Arial,sans-serif">Bonjour ${escapeHtml(doc.firstName)},</p><p style="font-family:Arial,sans-serif">Bonne nouvelle : votre précommande de <strong>${escapeHtml(String(doc.quantity))} exemplaire(s)</strong> du livre CONCEPT est <strong>confirmée</strong>. Votre place est gardée au tarif de lancement de <strong>${escapeHtml(formatMoney(doc.unitPrice, doc.currency))}</strong> l’unité.</p><p style="font-family:Arial,sans-serif">Nous vous recontacterons dès que le livre sera disponible. En attendant, vous pouvez retrouver le site et votre espace membre ici : <a href="${siteUrl()}/espace-membre">${siteUrl()}/espace-membre</a>.</p><p style="font-family:Arial,sans-serif">Merci de votre confiance !</p>${signature}`,
  })
  return doc
}

/** Demandes de précommande du livre CONCEPT (formulaire de /precommande). */
export const BookPreorders: CollectionConfig = {
  slug: 'book-preorders',
  labels: { singular: 'Précommande du livre', plural: 'Précommandes du livre' },
  defaultSort: '-createdAt',
  admin: {
    group: 'Demandes',
    useAsTitle: 'lastName',
    defaultColumns: ['lastName', 'firstName', 'quantity', 'total', 'status', 'createdAt'],
    hideAPIURL: true,
    components: {
      Description: {
        path: '/components/admin/Description#Description',
        clientProps: {
          text: 'Les demandes de précommande envoyées depuis la page « Précommande ». Contactez la personne, puis passez la demande en « Contactée », « Confirmée » (un email lui annonce que sa place est gardée) ou « Annulée ».',
        },
      },
    },
  },
  access: adminOnly,
  fields: [
    {
      type: 'row',
      fields: [
        { name: 'lastName', type: 'text', label: 'Nom', required: true },
        { name: 'firstName', type: 'text', label: 'Prénom', required: true },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'phone', type: 'text', label: 'Téléphone / WhatsApp', required: true },
        { name: 'email', type: 'email', label: 'Email', required: true },
      ],
    },
    {
      type: 'row',
      fields: [
        { name: 'quantity', type: 'number', label: 'Exemplaires', required: true, min: 1 },
        { name: 'regularPrice', type: 'number', label: 'Prix normal (unité)' },
        { name: 'discountPercent', type: 'number', label: 'Remise (%)' },
        { name: 'unitPrice', type: 'number', label: 'Prix payé (unité)' },
        { name: 'total', type: 'number', label: 'Total' },
      ],
    },
    { name: 'currency', type: 'text', label: 'Devise', defaultValue: 'eur', admin: { position: 'sidebar' } },
    {
      name: 'status',
      type: 'select',
      label: 'Statut',
      required: true,
      defaultValue: 'nouvelle',
      options: [
        { label: 'Nouvelle (à traiter)', value: 'nouvelle' },
        { label: 'Contactée', value: 'contactee' },
        { label: 'Confirmée', value: 'confirmee' },
        { label: 'Annulée', value: 'annulee' },
        { label: 'Suspecte (anti-spam, à vérifier)', value: 'suspecte' },
      ],
      admin: { position: 'sidebar' },
    },
    { name: 'note', type: 'textarea', label: 'Note interne (non visible par le visiteur)', admin: { position: 'sidebar' } },
  ],
  hooks: {
    afterChange: [
      notifyOnCreate(
        'Nouvelle précommande du livre CONCEPT',
        (d) =>
          emailTable([
            ['Nom', d.lastName],
            ['Prénom', d.firstName],
            ['Téléphone', d.phone],
            ['Email', d.email],
            ['Exemplaires', String(d.quantity)],
            ['Prix unitaire', formatMoney(d.unitPrice, d.currency)],
            ['Total', formatMoney(d.total, d.currency)],
          ]),
        (d) => ({
          to: d.email,
          subject: 'Votre précommande du livre CONCEPT',
          html: `<p style="font-family:Arial,sans-serif">Bonjour ${escapeHtml(d.firstName)},</p><p style="font-family:Arial,sans-serif">Nous avons bien reçu votre demande de précommande : <strong>${escapeHtml(String(d.quantity))} exemplaire(s)</strong> du livre CONCEPT au tarif de lancement de <strong>${escapeHtml(formatMoney(d.unitPrice, d.currency))}</strong> l’unité (total : ${escapeHtml(formatMoney(d.total, d.currency))}). Nous vous contactons très prochainement pour finaliser votre commande.</p>${signature}`,
        }),
      ),
      preorderConfirmedMail,
    ],
  },
}
