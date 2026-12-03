CREATE TABLE "alerte_europe" (
	"numero" varchar(32) PRIMARY KEY NOT NULL,
	"publie_le" date,
	"categorie" text,
	"produit" text,
	"marque" text,
	"nom" text,
	"modeles" text,
	"lots" text,
	"codes_barres" text[],
	"risque" text,
	"danger" text,
	"mesures" text,
	"pays_notifiant" text,
	"pays_origine" text,
	"niveau" text,
	"image" text,
	"lien" text
);
--> statement-breakpoint
CREATE TABLE "rapport_safety_gate" (
	"reference" varchar(32) PRIMARY KEY NOT NULL,
	"charge_a" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "alerte_europe_codes_barres_idx" ON "alerte_europe" USING gin ("codes_barres");