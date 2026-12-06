-- Calculateur d'apport journalier Time To Live (module 3 « Comment calculer mon apport journalier »)
-- À exécuter dans Supabase → SQL Editor
--
-- Une ligne par cliente : son dernier calcul. Le refaire remplace l'ancien.
-- `reponses` et `resultat` suivent lib/calories.ts (ReponsesCalcul / ResultatCalcul).
-- Le calcul enregistré valide le devoir du module 3 et alimente l'onglet Alimentation.

CREATE TABLE IF NOT EXISTS ttl_calories (
  user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  reponses JSONB NOT NULL,
  resultat JSONB NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Accès uniquement via le serveur (clé service), comme les autres tables TTL
ALTER TABLE ttl_calories ENABLE ROW LEVEL SECURITY;

NOTIFY pgrst, 'reload schema';
