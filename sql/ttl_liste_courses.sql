-- Liste de courses Time To Live (onglet « Ma semaine » de l'Alimentation)
-- À exécuter dans Supabase → SQL Editor
--
-- 1. Les ingrédients de chaque recette, lus dans le texte des PDF des plans
--    (lib/ingredients-pdf.ts) : [{ nom, quantite, unite, texte }] pour une part.
-- 2. Les articles déjà cochés dans la liste de courses de la cliente ;
--    « Nouvelle semaine » les remet à zéro.
-- 3. Le nombre de personnes (ajouté le 6 déc. 2026).

ALTER TABLE ttl_recettes ADD COLUMN IF NOT EXISTS ingredients_liste JSONB;
ALTER TABLE ttl_batch_cooking ADD COLUMN IF NOT EXISTS courses_cochees JSONB NOT NULL DEFAULT '[]'::jsonb;
-- 3. Le nombre de personnes qui mangent : les quantités de la liste sont multipliées d'autant.
ALTER TABLE ttl_batch_cooking ADD COLUMN IF NOT EXISTS courses_personnes SMALLINT NOT NULL DEFAULT 1 CHECK (courses_personnes BETWEEN 1 AND 8);

NOTIFY pgrst, 'reload schema';
