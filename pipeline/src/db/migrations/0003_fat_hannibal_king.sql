CREATE TYPE "public"."zone_resolution" AS ENUM('france_entiere', 'departements', 'partielle', 'liste_jointe', 'non_resolue', 'absente');--> statement-breakpoint
ALTER TYPE "public"."triage_axe" ADD VALUE 'zone';--> statement-breakpoint
CREATE TABLE "departement" (
	"code" varchar(3) PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	"region_code" varchar(3) NOT NULL,
	CONSTRAINT "departement_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "fiche_departement" (
	"fiche_id" integer NOT NULL,
	"departement_code" varchar(3) NOT NULL,
	CONSTRAINT "fiche_departement_fiche_id_departement_code_pk" PRIMARY KEY("fiche_id","departement_code")
);
--> statement-breakpoint
CREATE TABLE "region" (
	"code" varchar(3) PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"slug" varchar(255) NOT NULL,
	CONSTRAINT "region_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "zone_alias" (
	"valeur_brute" text NOT NULL,
	"departement_code" varchar(3) NOT NULL,
	CONSTRAINT "zone_alias_valeur_brute_departement_code_pk" PRIMARY KEY("valeur_brute","departement_code")
);
--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "vente_france_entiere" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "zone_resolution" "zone_resolution" DEFAULT 'absente' NOT NULL;--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "empreinte_derivation" varchar(40) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "nb_rederivees" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "ingestion_run" ADD COLUMN "nb_closes" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "departement" ADD CONSTRAINT "departement_region_code_region_code_fk" FOREIGN KEY ("region_code") REFERENCES "public"."region"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_departement" ADD CONSTRAINT "fiche_departement_fiche_id_fiche_id_fk" FOREIGN KEY ("fiche_id") REFERENCES "public"."fiche"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fiche_departement" ADD CONSTRAINT "fiche_departement_departement_code_departement_code_fk" FOREIGN KEY ("departement_code") REFERENCES "public"."departement"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "zone_alias" ADD CONSTRAINT "zone_alias_departement_code_departement_code_fk" FOREIGN KEY ("departement_code") REFERENCES "public"."departement"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fiche_departement_departement_idx" ON "fiche_departement" USING btree ("departement_code");--> statement-breakpoint
CREATE INDEX "fiche_vente_france_entiere_idx" ON "fiche" USING btree ("vente_france_entiere");