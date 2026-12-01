-- ============================================================
-- TTL Alimentation : catégorie Dessert et nouvelles tranches de calories.
--   repas          : 400, 450, 500, 600
--   petit-déjeuner : 400, 450, 500, 600
--   collation      : 200, 250, 300
--   dessert        : 100, 150
-- (Les plans à 2000 kcal ne demandent rien ici : la table des plans
--  accepte déjà n'importe quel apport.)
-- À exécuter une fois dans l'éditeur SQL de Supabase,
-- après ttl_alimentation_plans.sql et ttl_recettes_photos.sql
-- ============================================================

-- On retire les anciennes règles sur la catégorie et les calories, quel que soit leur nom.
DO $$
DECLARE c TEXT;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'ttl_recettes'::regclass
      AND contype = 'c'
      AND (pg_get_constraintdef(oid) ILIKE '%categorie%' OR pg_get_constraintdef(oid) ILIKE '%calories%')
  LOOP
    EXECUTE format('ALTER TABLE ttl_recettes DROP CONSTRAINT %I', c);
  END LOOP;
END $$;

ALTER TABLE ttl_recettes
  ADD CONSTRAINT ttl_recettes_categorie_check
  CHECK (categorie IN ('repas', 'petit_dej', 'collation', 'dessert'));

ALTER TABLE ttl_recettes
  ADD CONSTRAINT ttl_recettes_calories_check
  CHECK (calories IN (100, 150, 200, 250, 300, 400, 450, 500, 600));
