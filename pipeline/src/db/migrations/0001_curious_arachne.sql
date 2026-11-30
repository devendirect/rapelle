DROP INDEX "fiche_snapshot_fiche_id_observe_a_idx";--> statement-breakpoint
ALTER TABLE "marque_alias" ALTER COLUMN "valeur_brute" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "enseigne_alias" ALTER COLUMN "valeur_brute" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "risque_alias" ALTER COLUMN "valeur_brute" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "triage" ALTER COLUMN "valeur_brute" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "contenu_hash" char(64) NOT NULL;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "nb_reapparues" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "nb_erreurs" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "erreur" text;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "champs_inconnus" text[];--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "champs_disparus" text[];--> statement-breakpoint
CREATE INDEX "fiche_snapshot_fiche_id_id_idx" ON "fiche_snapshot" USING btree ("fiche_id","id" desc);--> statement-breakpoint
CREATE INDEX "triage_axe_occurrences_idx" ON "triage" USING btree ("type_axe","nb_occurrences" desc);