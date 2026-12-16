import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "payload"."enum_book_preorders_status" ADD VALUE 'suspecte';`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."book_preorders" ALTER COLUMN "status" SET DATA TYPE text;
  ALTER TABLE "payload"."book_preorders" ALTER COLUMN "status" SET DEFAULT 'nouvelle'::text;
  DROP TYPE "payload"."enum_book_preorders_status";
  CREATE TYPE "payload"."enum_book_preorders_status" AS ENUM('nouvelle', 'contactee', 'confirmee', 'annulee');
  ALTER TABLE "payload"."book_preorders" ALTER COLUMN "status" SET DEFAULT 'nouvelle'::"payload"."enum_book_preorders_status";
  ALTER TABLE "payload"."book_preorders" ALTER COLUMN "status" SET DATA TYPE "payload"."enum_book_preorders_status" USING "status"::"payload"."enum_book_preorders_status";`)
}
