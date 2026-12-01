import { sql } from '@payloadcms/db-postgres'
import type { Payload, PayloadRequest } from 'payload'

/** À passer comme `req` à chaque appel Payload fait dans la tâche (objet neuf à chaque fois). */
export type Tx = () => Partial<PayloadRequest>

type Db = { execute: (query: unknown) => Promise<{ rows: Record<string, unknown>[] }> }
type PostgresDb = { drizzle: Db; sessions: Record<string, { db: Db } | undefined> }

let localQueue: Promise<unknown> = Promise.resolve()

/**
 * Traite les paiements un par un, en « tout ou rien ».
 *
 * Stripe peut envoyer deux fois le même événement, en même temps que le client revient
 * sur /paiement/merci. Sans verrou, deux traitements liraient « en attente » ensemble
 * et prolongeraient deux fois l'accès.
 *
 * - Postgres (en ligne) : une transaction + un verrou partagé par tous les serveurs.
 *   Le verrou disparaît avec la transaction (compatible avec le « pooler » Supabase).
 *   En cas d'erreur, tout est annulé et Stripe renverra l'événement.
 * - SQLite (en local, un seul serveur) : une simple file d'attente.
 */
export async function withPaymentLock<T>(payload: Payload, task: (tx: Tx) => Promise<T>): Promise<T> {
  const transactionID = await payload.db.beginTransaction()

  if (!transactionID) {
    const run = localQueue.then(() => task(() => ({})))
    localQueue = run.catch(() => undefined)
    return run
  }

  const postgres = payload.db as unknown as PostgresDb
  try {
    const session = postgres.sessions[String(transactionID)]
    if (!session) throw new Error('Transaction de paiement introuvable')
    // Attente limitée : au-delà, erreur 500 et Stripe réessaie plus tard
    await session.db.execute(sql`SET LOCAL lock_timeout = '10s'`)
    await session.db.execute(sql`SELECT pg_advisory_xact_lock(hashtext('inhabit-paiements'))`)
    const { rows } = await session.db.execute(sql`SELECT txid_current()::text AS id`)
    const result = await task(() => ({ transactionID }))
    await payload.db.commitTransaction(transactionID)
    // Payload ignore une erreur au moment de valider (connexion coupée…) : on vérifie auprès
    // de Postgres, sinon Stripe croirait le paiement enregistré et ne le renverrait pas.
    const check = await postgres.drizzle.execute(sql`SELECT txid_status(${rows[0].id}::bigint) AS status`)
    if (check.rows[0]?.status !== 'committed') throw new Error('Paiement non enregistré')
    return result
  } catch (err) {
    await payload.db.rollbackTransaction(transactionID)
    throw err
  }
}
