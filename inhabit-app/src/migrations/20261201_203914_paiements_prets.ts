import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   ALTER TYPE "payload"."enum_coaching_bookings_payment_status" ADD VALUE 'remboursee';
  CREATE TABLE "payload"."tokushoho" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"legal_name" varchar DEFAULT 'À compléter',
  	"legal_name_on_request" boolean DEFAULT false,
  	"address" varchar DEFAULT 'À compléter',
  	"address_on_request" boolean DEFAULT false,
  	"phone" varchar DEFAULT 'À compléter',
  	"phone_on_request" boolean DEFAULT false,
  	"email" varchar,
  	"manager" varchar DEFAULT 'À compléter',
  	"price" varchar DEFAULT 'À compléter',
  	"extra_fees" varchar DEFAULT 'À compléter',
  	"payment_methods" varchar DEFAULT 'À compléter',
  	"payment_timing" varchar DEFAULT 'À compléter',
  	"delivery" varchar DEFAULT 'À compléter',
  	"returns_defective" varchar DEFAULT 'À compléter',
  	"returns_other" varchar DEFAULT 'À compléter',
  	"requirements" varchar DEFAULT 'À compléter',
  	"support_hours" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload"."orders" ADD COLUMN "refunded_amount" numeric;
  ALTER TABLE "payload"."orders" ADD COLUMN "refunded_at" timestamp(3) with time zone;
  ALTER TABLE "payload"."orders" ADD COLUMN "access_before" varchar;`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   DROP TABLE "payload"."tokushoho" CASCADE;
  ALTER TABLE "payload"."coaching_bookings" ALTER COLUMN "payment_status" SET DATA TYPE text;
  ALTER TABLE "payload"."coaching_bookings" ALTER COLUMN "payment_status" SET DEFAULT 'non-paye'::text;
  DROP TYPE "payload"."enum_coaching_bookings_payment_status";
  CREATE TYPE "payload"."enum_coaching_bookings_payment_status" AS ENUM('non-paye', 'payee', 'autre');
  ALTER TABLE "payload"."coaching_bookings" ALTER COLUMN "payment_status" SET DEFAULT 'non-paye'::"payload"."enum_coaching_bookings_payment_status";
  ALTER TABLE "payload"."coaching_bookings" ALTER COLUMN "payment_status" SET DATA TYPE "payload"."enum_coaching_bookings_payment_status" USING "payment_status"::"payload"."enum_coaching_bookings_payment_status";
  ALTER TABLE "payload"."orders" DROP COLUMN "refunded_amount";
  ALTER TABLE "payload"."orders" DROP COLUMN "refunded_at";
  ALTER TABLE "payload"."orders" DROP COLUMN "access_before";`)
}
