-- ============================================================
-- TTL Alimentation : une recette peut avoir plusieurs catégories
-- (omelette : repas et petit-déjeuner).
-- À exécuter une fois dans l'éditeur SQL de Supabase,
-- après ttl_recettes_dessert.sql
-- ============================================================

ALTER TABLE ttl_recettes
  ADD COLUMN IF NOT EXISTS categories TEXT[] NOT NULL DEFAULT '{}';

-- Les recettes déjà en ligne gardent leur catégorie actuelle.
UPDATE ttl_recettes SET categories = ARRAY[categorie]
  WHERE categorie IS NOT NULL AND categories = '{}';

ALTER TABLE ttl_recettes DROP CONSTRAINT IF EXISTS ttl_recettes_categories_check;

ALTER TABLE ttl_recettes
  ADD CONSTRAINT ttl_recettes_categories_check
  CHECK (categories <@ ARRAY['repas', 'petit_dej', 'collation', 'dessert']::TEXT[]);
