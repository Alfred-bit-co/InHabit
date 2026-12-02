import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "payload"."enum_member_products_access" AS ENUM('payant', 'gratuit');
  CREATE TYPE "payload"."enum_member_products_kind" AS ENUM('lecture', 'contenu', 'lien');
  CREATE TYPE "payload"."enum_member_products_currency" AS ENUM('eur', 'xof', 'usd', 'jpy');
  ALTER TYPE "payload"."enum_orders_status" ADD VALUE 'a-valider' BEFORE 'payee';
  ALTER TYPE "payload"."enum_orders_product" ADD VALUE 'produit-membre';
  CREATE TABLE "payload"."member_products" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"access" "payload"."enum_member_products_access" DEFAULT 'payant' NOT NULL,
  	"kind" "payload"."enum_member_products_kind" DEFAULT 'contenu' NOT NULL,
  	"summary" varchar,
  	"image_id" integer,
  	"price_amount" numeric,
  	"currency" "payload"."enum_member_products_currency" DEFAULT 'eur',
  	"content" jsonb,
  	"url" varchar,
  	"published" boolean DEFAULT true,
  	"order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "payload"."members_rels" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"order" integer,
  	"parent_id" integer NOT NULL,
  	"path" varchar NOT NULL,
  	"member_products_id" integer
  );
  
  CREATE TABLE "payload"."member_space" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"manual_validation" boolean DEFAULT true,
  	"validation_delay" varchar DEFAULT '2 à 3 jours',
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "payload"."orders" ADD COLUMN "member_product_id" integer;
  ALTER TABLE "payload"."orders" ADD COLUMN "access_granted_at" timestamp(3) with time zone;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD COLUMN "member_products_id" integer;
  ALTER TABLE "payload"."book" ADD COLUMN "preorder_url" varchar DEFAULT 'https://alfred-bit-co.github.io/Concept/';
  ALTER TABLE "payload"."book" ADD COLUMN "cover3d_size" numeric DEFAULT 100;
  ALTER TABLE "payload"."member_products" ADD CONSTRAINT "member_products_image_id_media_id_fk" FOREIGN KEY ("image_id") REFERENCES "payload"."media"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."members_rels" ADD CONSTRAINT "members_rels_parent_fk" FOREIGN KEY ("parent_id") REFERENCES "payload"."members"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "payload"."members_rels" ADD CONSTRAINT "members_rels_member_products_fk" FOREIGN KEY ("member_products_id") REFERENCES "payload"."member_products"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "member_products_image_idx" ON "payload"."member_products" USING btree ("image_id");
  CREATE INDEX "member_products_updated_at_idx" ON "payload"."member_products" USING btree ("updated_at");
  CREATE INDEX "member_products_created_at_idx" ON "payload"."member_products" USING btree ("created_at");
  CREATE INDEX "members_rels_order_idx" ON "payload"."members_rels" USING btree ("order");
  CREATE INDEX "members_rels_parent_idx" ON "payload"."members_rels" USING btree ("parent_id");
  CREATE INDEX "members_rels_path_idx" ON "payload"."members_rels" USING btree ("path");
  CREATE INDEX "members_rels_member_products_id_idx" ON "payload"."members_rels" USING btree ("member_products_id");
  ALTER TABLE "payload"."orders" ADD CONSTRAINT "orders_member_product_id_member_products_id_fk" FOREIGN KEY ("member_product_id") REFERENCES "payload"."member_products"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload"."payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_member_products_fk" FOREIGN KEY ("member_products_id") REFERENCES "payload"."member_products"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "orders_member_product_idx" ON "payload"."orders" USING btree ("member_product_id");
  CREATE INDEX "payload_locked_documents_rels_member_products_id_idx" ON "payload"."payload_locked_documents_rels" USING btree ("member_products_id");`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   ALTER TABLE "payload"."member_products" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."members_rels" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "payload"."member_space" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "payload"."member_products" CASCADE;
  DROP TABLE "payload"."members_rels" CASCADE;
  DROP TABLE "payload"."member_space" CASCADE;
  ALTER TABLE "payload"."orders" DROP CONSTRAINT "orders_member_product_id_member_products_id_fk";
  
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_member_products_fk";
  
  ALTER TABLE "payload"."orders" ALTER COLUMN "status" SET DATA TYPE text;
  ALTER TABLE "payload"."orders" ALTER COLUMN "status" SET DEFAULT 'en-attente'::text;
  DROP TYPE "payload"."enum_orders_status";
  CREATE TYPE "payload"."enum_orders_status" AS ENUM('en-attente', 'payee', 'echouee', 'expiree', 'remboursee');
  ALTER TABLE "payload"."orders" ALTER COLUMN "status" SET DEFAULT 'en-attente'::"payload"."enum_orders_status";
  ALTER TABLE "payload"."orders" ALTER COLUMN "status" SET DATA TYPE "payload"."enum_orders_status" USING "status"::"payload"."enum_orders_status";
  ALTER TABLE "payload"."orders" ALTER COLUMN "product" SET DATA TYPE text;
  DROP TYPE "payload"."enum_orders_product";
  CREATE TYPE "payload"."enum_orders_product" AS ENUM('livre', 'accompagnement');
  ALTER TABLE "payload"."orders" ALTER COLUMN "product" SET DATA TYPE "payload"."enum_orders_product" USING "product"::"payload"."enum_orders_product";
  DROP INDEX "payload"."orders_member_product_idx";
  DROP INDEX "payload"."payload_locked_documents_rels_member_products_id_idx";
  ALTER TABLE "payload"."orders" DROP COLUMN "member_product_id";
  ALTER TABLE "payload"."orders" DROP COLUMN "access_granted_at";
  ALTER TABLE "payload"."payload_locked_documents_rels" DROP COLUMN "member_products_id";
  ALTER TABLE "payload"."book" DROP COLUMN "preorder_url";
  ALTER TABLE "payload"."book" DROP COLUMN "cover3d_size";
  DROP TYPE "payload"."enum_member_products_access";
  DROP TYPE "payload"."enum_member_products_kind";
  DROP TYPE "payload"."enum_member_products_currency";`)
}
