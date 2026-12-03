-- Recherche plein texte du site : insensible aux accents et tolérante aux fautes.
-- unaccent et pg_trgm sont des extensions « de confiance » (PostgreSQL >= 13) :
-- le propriétaire de la base peut les créer sans être superutilisateur.
CREATE EXTENSION IF NOT EXISTS unaccent;--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
-- unaccent() n'est pas IMMUTABLE (il dépend du dictionnaire courant) : cette
-- enveloppe fixe le dictionnaire, ce qui permet de l'utiliser dans un index.
CREATE OR REPLACE FUNCTION sans_accents(text) RETURNS text
  LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT
  AS $$ SELECT lower(public.unaccent('public.unaccent'::regdictionary, $1)) $$;--> statement-breakpoint
-- Texte cherché : libellé, modèles et références, marque. Index trigramme pour
-- les recherches « contient » (ILIKE '%soupe%').
CREATE INDEX IF NOT EXISTS fiche_recherche_trgm_idx ON fiche USING gin (
  sans_accents(coalesce(libelle, '') || ' ' || coalesce(modeles_ou_references, '') || ' ' || coalesce(marque_texte, ''))
  gin_trgm_ops
);
