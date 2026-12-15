import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "payload"."enum_book_preorders_status" AS ENUM('nouvelle', 'contactee', 'confirmee', 'annulee');
  CREATE TYPE "payload"."enum_preorder_campaign_currency" AS ENUM('eur', 'xof', 'usd', 'jpy');
  CREATE TABLE "payload"."book_preorders" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"last_name" varchar NOT NULL,
  	"first_name" varchar NOT NULL,
  	"phone" varchar NOT NULL,
  	"email" varchar NOT NULL,
  	"quantity" numeric NOT NULL,
  	"regular_price" numeric,
  	"discount_percent" numeric,
  	"unit_price" numeric,
  	"total" numeric,
  	"currency" varchar DEFAULT 'eur',
  	"status" "payload"."enum_book_preorders_status" DEFAULT 'nouvelle' NOT NULL,
  	"note" varchar,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."preorder_campaign" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"active" boolean DEFAULT false,
  	"restart" boolean DEFAULT false,
  	"duration_hours" numeric DEFAULT 48 NOT NULL,
  	"started_at" timestamp(3) with time zone,
  	"regular_price" numeric DEFAULT 39.99 NOT NULL,
  	"discount_percent" numeric DEFAULT 25 NOT NULL,
  	"currency" "payload"."enum_preorder_campaign_currency" DEFAULT 'eur',
  	"eyebrow" varchar DEFAULT 'Précommande · Livre CONCEPT',
  	"button_label" varchar DEFAULT 'Avoir CONCEPT à −25 %',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN "book_preorders_id" integer;
  CREATE INDEX "book_preorders_updated_at_idx" ON "payload"."book_preorders" USING btree ("updated_at");
  CREATE INDEX "book_preorders_created_at_idx" ON "payload"."book_preorders" USING btree ("created_at");
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_book_preorders_fk" FOREIGN KEY ("book_preorders_id") REFERENCES "payload"."book_preorders"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "payload_locked_documents_rels_book_preorders_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("book_preorders_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."book_preorders" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."preorder_campaign" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "payload"."book_preorders" CASCADE;
  DROP TABLE "payload"."preorder_campaign" CASCADE;
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_book_preorders_fk";
  
  DROP INDEX "payload"."payload_locked_documents_rels_book_preorders_id_idx";
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN "book_preorders_id";
  DROP TYPE "payload"."enum_book_preorders_status";
  DROP TYPE "payload"."enum_preorder_campaign_currency";`)
}
