CREATE TABLE "commune" (
	"code" varchar(5) PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"departement_code" varchar(3) NOT NULL,
	"chef_lieu" varchar(5),
	"longitude" double precision,
	"latitude" double precision
);
--> statement-breakpoint
CREATE TABLE "etablissement" (
	"agrement" varchar(8) PRIMARY KEY NOT NULL,
	"nom" varchar(255) NOT NULL,
	"siret" varchar(14),
	"adresse" text,
	"code_postal" varchar(5),
	"commune_code" varchar(5),
	"commune_nom" varchar(255),
	"activite" text,
	"longitude" double precision,
	"latitude" double precision,
	"charge_a" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fiche" ADD COLUMN "agrements" text[];--> statement-breakpoint
CREATE INDEX "commune_departement_idx" ON "commune" USING btree ("departement_code");--> statement-breakpoint
CREATE INDEX "fiche_agrements_idx" ON "fiche" USING gin ("agrements");