-- Annonces Time To Live : le mini bandeau de l'accueil cliente, déclenché par Julie
-- depuis Admin → TTL → Nutrition. À exécuter dans Supabase → SQL Editor
--
-- Une ligne par annonce. Le bandeau visible est la plus récente dont `fin_at` n'est pas passée.

CREATE TABLE IF NOT EXISTS ttl_annonces (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL CHECK (type IN ('recettes', 'plans', 'les_deux')),
  message TEXT NOT NULL,
  push BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  fin_at TIMESTAMPTZ NOT NULL
);

-- Accès uniquement via le serveur (clé service), comme les autres tables TTL
ALTER TABLE ttl_annonces ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
