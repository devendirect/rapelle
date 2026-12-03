CREATE TYPE "public"."type_lot" AS ENUM('precis', 'tous', 'liste', 'prefixe', 'suffixe', 'plage', 'periode', 'description', 'absent');--> statement-breakpoint
ALTER TABLE "produit_rappele" ALTER COLUMN "lot" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "plages_vin" text[];--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "type_lot" "type_lot" DEFAULT 'absent' NOT NULL;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "lot_motifs" text[];--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "periode_debut" date;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "periode_fin" date;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "reference" text;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "gtin_magasin" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "produit_rappele" ADD COLUMN "date_limite_fin" date;