CREATE TABLE "zone_conchylicole" (
	"code" varchar(32) PRIMARY KEY NOT NULL,
	"nom" text NOT NULL,
	"nom_normalise" text NOT NULL,
	"departement" varchar(3),
	"classement_g1" varchar(8),
	"classement_g2" varchar(8),
	"classement_g3" varchar(8),
	"arrete" text,
	"arrete_url" text,
	"geometrie" jsonb
);
