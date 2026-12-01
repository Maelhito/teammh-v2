-- ============================================================
-- 🎄 Bingo de décembre 2026 — table ÉPHÉMÈRE
-- À exécuter UNE FOIS dans l'éditeur SQL de Supabase.
-- ============================================================
-- Une ligne = « telle cliente a coché telle case, à telle heure ».
-- Décocher supprime la ligne. Tout le reste (lignes complètes, sens choisi,
-- récompenses) se recalcule à partir de ces lignes : rien d'autre à stocker.
--
-- Cette table est NOUVELLE : elle ne modifie aucune table existante.
-- Pour la retirer après avoir remis les récompenses :
--   DROP TABLE IF EXISTS bingo_decembre_cases;

CREATE TABLE IF NOT EXISTS bingo_decembre_cases (
  user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  case_index  SMALLINT NOT NULL CHECK (case_index BETWEEN 0 AND 24),
  -- Heure du SERVEUR : c'est elle qui départage les gagnantes.
  cochee_le   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, case_index)
);

-- Même régime que le reste de l'app : aucune lecture ni écriture directe
-- depuis le navigateur. Tout passe par l'API, qui ne touche qu'aux cases de
-- la personne connectée.
ALTER TABLE bingo_decembre_cases ENABLE ROW LEVEL SECURITY;
