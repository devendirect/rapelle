ALTER TABLE "fiche" ADD COLUMN "distributeurs_liste_jointe" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fiche_enseigne" ADD COLUMN "points_de_vente" text[];