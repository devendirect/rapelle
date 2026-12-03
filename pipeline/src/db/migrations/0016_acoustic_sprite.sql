CREATE TABLE "produit_off" (
	"gtin" varchar(14) PRIMARY KEY NOT NULL,
	"nom" text,
	"nom_generique" text,
	"marque" text,
	"quantite" text,
	"image" text,
	"categories" text[],
	"allergenes" text[],
	"traces" text[],
	"ingredients" text,
	"codes_emballeur" text[],
	"maj_source" timestamp with time zone,
	"charge_a" timestamp with time zone DEFAULT now() NOT NULL
);
