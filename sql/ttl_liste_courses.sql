-- Liste de courses Time To Live (onglet « Ma semaine » de l'Alimentation)
-- À exécuter dans Supabase → SQL Editor
--
-- 1. Les ingrédients de chaque recette, lus dans le texte des PDF des plans
--    (lib/ingredients-pdf.ts) : [{ nom, quantite, unite, texte }] pour une part.
-- 2. Les articles déjà cochés dans la liste de courses de la cliente ;
--    « Nouvelle semaine » les remet à zéro.

ALTER TABLE ttl_recettes ADD COLUMN IF NOT EXISTS ingredients_liste JSONB;
ALTER TABLE ttl_batch_cooking ADD COLUMN IF NOT EXISTS courses_cochees JSONB NOT NULL DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
