CREATE TYPE "public"."type_evenement" AS ENUM('creation', 'modification', 'disparition', 'reapparition');--> statement-breakpoint
CREATE TABLE "evenement_fiche" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"fiche_id" integer NOT NULL,
	"type" "type_evenement" NOT NULL,
	"ingestion_run_id" integer NOT NULL,
	"snapshot_id" bigint,
	"survenu_a" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "evenement_fiche" ADD CONSTRAINT "evenement_fiche_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evenement_fiche" ADD CONSTRAINT "evenement_fiche_ingestion_run_id_ingestion_run_id_fk" FOREIGN KEY ("ingestion_run_id") REFERENCES "public"."ingestion_run"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evenement_fiche" ADD CONSTRAINT "evenement_fiche_snapshot_id_fiche_snapshot_id_fk" FOREIGN KEY ("snapshot_id") REFERENCES "public"."fiche_snapshot"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "evenement_fiche_survenu_a_idx" ON "evenement_fiche" USING btree ("survenu_a" desc);--> statement-breakpoint
CREATE INDEX "evenement_fiche_fiche_id_survenu_a_idx" ON "evenement_fiche" USING btree ("fiche_id","survenu_a" desc);