-- Batch cooking Time To Live (onglet « Ma semaine » de l'Alimentation)
-- À exécuter dans Supabase → SQL Editor
--
-- Une ligne par cliente : son modèle de batch cooking (5-2, 4-3 ou 3-2-2), les repas
-- qu'elle mange, et sa semaine (la recette choisie pour chaque repas de chaque menu).
-- `creneaux` et `semaine` suivent lib/batch-cooking.ts.

CREATE TABLE IF NOT EXISTS ttl_batch_cooking (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  modele TEXT NOT NULL CHECK (modele IN ('5-2', '4-3', '3-2-2')),
  creneaux JSONB NOT NULL,
  semaine JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Accès uniquement via le serveur (clé service), comme les autres tables TTL
ALTER TABLE ttl_batch_cooking ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
