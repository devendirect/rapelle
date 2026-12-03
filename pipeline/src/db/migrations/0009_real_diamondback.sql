ALTER TABLE "fiche" ADD COLUMN "regions_vente" text[];--> statement-breakpoint
ALTER TABLE "fiche_departement" ADD COLUMN "par_region" boolean DEFAULT false NOT NULL;