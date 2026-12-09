"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import "@/app/inscription-ttl/inscription.css";
import "./TtlQuestionnaireDepart.css";
import { BORNES, SEANCES_MAX } from "@/lib/calories";
import {
  TTL_STADES,
  TTL_SYMPTOMES,
  TTL_PRIORITES,
  TTL_MENOPAUSE_AVERTISSEMENT,
  prioriteSuggeree,
  prioriteInfo,
  explicationStade,
  leviersPourProfil,
} from "@/lib/ttl-menopause";
import {
  TTL_DOULEURS,
  TTL_FREINS,
  validerDepart,
  type BrouillonDepart,
  type ReponsesDepart,
} from "@/lib/ttl-demarrage";

type Etape =
  | "age" | "taille" | "poids" | "poids_vise"
  | "stade" | "symptomes" | "priorite" | "mots"
  | "sport" | "douleurs" | "frein"
  | "ressenti";

const ETAPES: { id: Etape; chapitre: string }[] = [
  { id: "age", chapitre: "Toi" },
  { id: "taille", chapitre: "Toi" },
  { id: "poids", chapitre: "Toi" },
  { id: "poids_vise", chapitre: "Toi" },
  { id: "stade", chapitre: "Ton corps aujourd'hui" },
  { id: "symptomes", chapitre: "Ton corps aujourd'hui" },
  { id: "priorite", chapitre: "Ton corps aujourd'hui" },
  { id: "mots", chapitre: "Ton corps aujourd'hui" },
  { id: "sport", chapitre: "Ta vie" },
  { id: "douleurs", chapitre: "Ta vie" },
  { id: "frein", chapitre: "Ta vie" },
  { id: "ressenti", chapitre: "Comment tu te sens" },
];

interface Props {
  prenom: string;
  /** Ce qu'on sait déjà d'elle (dernière mesure, page de vente, ancien questionnaire, ses réponses). */
  initial: BrouillonDepart;
  /**
   * « obligatoire » : première connexion, le pop-up ne se ferme qu'une fois envoyé.
   * « modifier » : ouvert depuis son profil (ou la carte « Nouveau »), il se ferme quand elle veut.
   */
  mode: "obligatoire" | "modifier";
  /** Où revenir en fermant (mode modifier). */
  retourHref?: string;
  /** Aperçu coach ou aperçu local : on montre tout, on n'enregistre rien. */
  lectureSeule?: boolean;
}

/** Champ nombre avec − et + : on tape, ou on ajuste au doigt. */
function Nombre({ valeur, onChange, unite, min, max, pas = 1, placeholder }: {
  valeur: string; onChange: (v: string) => void; unite: string; min: number; max: number; pas?: number; placeholder: string;
}) {
  const ajuster = (delta: number) => {
    const n = Number(valeur.replace(",", "."));
    const base = Number.isFinite(n) && valeur.trim() ? n : Number(placeholder);
    const suivant = Math.min(max, Math.max(min, Math.round((base + delta) * 10) / 10));
    onChange(String(suivant).replace(".", ","));
  };
  return (
    <div className="tqd-nombre">
      <button type="button" className="tqd-pas" onClick={() => ajuster(-pas)} aria-label="Moins">−</button>
      <div className="tqd-nombre-champ">
        <input
          className="tqd-nombre-input"
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={valeur}
          onChange={(e) => onChange(e.target.value.replace(/[^0-9.,]/g, "").slice(0, 5))}
        />
        <span className="tqd-nombre-unite">{unite}</span>
      </div>
      <button type="button" className="tqd-pas" onClick={() => ajuster(pas)} aria-label="Plus">+</button>
    </div>
  );
}

function enTexte(n: number | null | undefined): string {
  return n == null ? "" : String(n).replace(".", ",");
}
function lireNombre(v: string): number | undefined {
  const n = Number(v.replace(",", "."));
  return v.trim() && Number.isFinite(n) ? n : undefined;
}

export default function TtlQuestionnaireDepart({ prenom, initial, mode, retourHref = "/ttl", lectureSeule }: Props) {
  const router = useRouter();
  const [ouvert, setOuvert] = useState(true);
  // -1 = écran d'accueil (première connexion seulement), ETAPES.length = son plan
  const [index, setIndex] = useState(mode === "obligatoire" ? -1 : 0);
  const [direction, setDirection] = useState<"avant" | "arriere">("avant");

  const [age, setAge] = useState(enTexte(initial.age));
  const [taille, setTaille] = useState(enTexte(initial.taille));
  const [poids, setPoids] = useState(enTexte(initial.poids_actuel));
  const [poidsVise, setPoidsVise] = useState(enTexte(initial.poids_vise));
  const [r, setR] = useState<BrouillonDepart>(initial);
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [enregistre, setEnregistre] = useState<ReponsesDepart | null>(null);

  const brouillon: BrouillonDepart = useMemo(() => ({
    ...r,
    age: lireNombre(age),
    taille: lireNombre(taille),
    poids_actuel: lireNombre(poids),
    poids_vise: lireNombre(poidsVise) ?? null,
  }), [r, age, taille, poids, poidsVise]);

  // La page d'accueil derrière ne défile pas tant que le pop-up est ouvert.
  useEffect(() => {
    if (!ouvert) return;
    const avant = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = avant; };
  }, [ouvert]);

  const maj = (champ: Partial<BrouillonDepart>) => setR((x) => ({ ...x, ...champ }));
  const etape = ETAPES[index]?.id;
  const fin = index === ETAPES.length;

  function aller(i: number) {
    setDirection(i > index ? "avant" : "arriere");
    setErreur("");
    setIndex(i);
    document.querySelector(".tqd-feuille")?.scrollTo({ top: 0 });
  }

  /** Message si l'étape n'est pas répondue correctement, sinon null. */
  function probleme(e: Etape): string | null {
    const dansBornes = (v: number | undefined | null, b: { min: number; max: number }) => v != null && v >= b.min && v <= b.max;
    switch (e) {
      case "age": return dansBornes(brouillon.age, BORNES.age) ? null : `Ton âge, entre ${BORNES.age.min} et ${BORNES.age.max} ans.`;
      case "taille": return dansBornes(brouillon.taille, BORNES.taille) ? null : `Ta taille en centimètres, entre ${BORNES.taille.min} et ${BORNES.taille.max}.`;
      case "poids": return dansBornes(brouillon.poids_actuel, BORNES.poids) ? null : `Ton poids, entre ${BORNES.poids.min} et ${BORNES.poids.max} kg.`;
      case "poids_vise": return poidsVise.trim() === "" || dansBornes(brouillon.poids_vise, BORNES.poids) ? null : `Ton poids visé, entre ${BORNES.poids.min} et ${BORNES.poids.max} kg.`;
      case "stade": return r.stade ? null : "Choisis une réponse.";
      case "symptomes": return null;
      case "priorite": return r.priorite ? null : "Choisis ta priorité n°1.";
      case "mots": return null;
      case "sport": return r.frequence == null ? "Indique ton nombre de séances." : null;
      case "douleurs": return r.douleurs?.length ? null : "Coche au moins une case.";
      case "frein": return r.frein ? null : "Choisis une réponse.";
      case "ressenti": return r.energie && r.sommeil && r.confiance ? null : "Donne une note à chaque ligne.";
    }
  }

  function suivant() {
    if (!etape) return;
    const p = probleme(etape);
    if (p) { setErreur(p); return; }
    // Priorité proposée d'office d'après ses symptômes, elle peut en changer.
    if (etape === "symptomes" && !r.priorite) maj({ priorite: prioriteSuggeree(r.symptomes ?? []) ?? undefined });
    if (etape === "ressenti") { envoyer(); return; }
    aller(index + 1);
  }

  /** Les choix uniques passent à la suite tout seuls : un tap = une réponse. */
  function choisirEtAvancer(champ: Partial<BrouillonDepart>) {
    maj(champ);
    setTimeout(() => aller(index + 1), 180);
  }

  async function envoyer() {
    const v = validerDepart(brouillon);
    if ("erreur" in v) { setErreur(v.erreur); return; }
    if (lectureSeule) { setEnregistre(v.reponses); aller(ETAPES.length); return; }
    setEnvoi(true);
    setErreur("");
    try {
      const res = await fetch("/api/ttl/demarrage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reponses: v.reponses }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setErreur(data.error ?? "Tes réponses n'ont pas été enregistrées, réessaie."); setEnvoi(false); return; }
      setEnregistre(v.reponses);
      setEnvoi(false);
      aller(ETAPES.length);
    } catch {
      setErreur("Impossible de contacter le serveur, vérifie ta connexion.");
      setEnvoi(false);
    }
  }

  function fermer() {
    setOuvert(false);
    if (lectureSeule) return;
    if (mode === "modifier") router.replace(retourHref);
    // Première fois : l'accueil se recharge, sans pop-up, avec sa priorité en haut.
    router.refresh();
  }

  if (!ouvert) return null;

  const progression = fin ? 1 : Math.max(0, index) / ETAPES.length;
  const kicker = etape ? `${ETAPES[index].chapitre} · ${index + 1} / ${ETAPES.length}` : "";
  const boutonContinuer = (texte = "Continuer") => (
    <>
      {erreur && <p className="vq-error tqd-erreur">{erreur}</p>}
      <button className="vq-cta tqd-cta" onClick={suivant} disabled={envoi}>{envoi ? "Un instant…" : texte}</button>
    </>
  );

  return (
    <div className="tqd-voile" role="dialog" aria-modal="true" aria-label="Questionnaire de départ">
    <div className="tqd-feuille">
    <div className="vq tqd">
      <div className="vq-top">
        {index <= 0 || fin ? (
          <span className="vq-back" style={{ visibility: "hidden" }} />
        ) : (
          <button className="vq-back" onClick={() => aller(index - 1)} aria-label="Question précédente">‹</button>
        )}
        <div className="tqd-barre"><i style={{ width: `${Math.round(progression * 100)}%` }} /></div>
        {mode === "modifier" && !fin
          ? <button className="vq-back tqd-fermer" onClick={fermer} aria-label="Fermer">✕</button>
          : <span className="vq-brand">TIME TO <span>LIVE</span></span>}
      </div>

      <div className="vq-body">
        <div className={`vq-step${direction === "arriere" ? " vq-back-anim" : ""}`} key={fin ? "fin" : index}>

          {index === -1 && (
            <>
              <span className="vq-kicker"><i /> Questionnaire de départ · 2 min</span>
              <h1 className="vq-question">Bienvenue{prenom ? ` ${prenom}` : ""}. <span>Ton app se construit pour toi.</span></h1>
              <p className="tqd-lead">
                Ton corps d&apos;aujourd&apos;hui n&apos;est plus celui de tes 30 ans. Réponds le plus précisément possible :
                ce que ton app met en avant et ce qu&apos;elle t&apos;explique en dépendent.
              </p>
              <ul className="tqd-promesses">
                <li>🎯 Ta priorité, mise en avant chaque jour</li>
                <li>💪 Des séances qui ménagent tes articulations</li>
                <li>🌗 Ce qui se passe dans ton corps, expliqué simplement</li>
              </ul>
              <button className="vq-cta" onClick={() => aller(0)}>Je commence</button>
              <p className="tqd-prive">🔒 Tes réponses restent privées. Elles servent seulement à construire ton app.</p>
            </>
          )}

          {etape === "age" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Quel <span>âge</span> as-tu ?</h1>
              <Nombre valeur={age} onChange={setAge} unite="ans" min={BORNES.age.min} max={BORNES.age.max} placeholder="48" />
              {boutonContinuer()}
            </>
          )}

          {etape === "taille" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Combien <span>mesures</span>-tu ?</h1>
              <Nombre valeur={taille} onChange={setTaille} unite="cm" min={BORNES.taille.min} max={BORNES.taille.max} placeholder="163" />
              <p className="tqd-aide">En centimètres : 1,63 m = 163 cm.</p>
              {boutonContinuer()}
            </>
          )}

          {etape === "poids" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Ton <span>poids</span> aujourd&apos;hui ?</h1>
              <Nombre valeur={poids} onChange={setPoids} unite="kg" min={BORNES.poids.min} max={BORNES.poids.max} pas={0.5} placeholder="72" />
              <p className="tqd-aide">
                {initial.poids_actuel != null
                  ? "On l'a pré-rempli avec ce que tu nous as déjà donné : vérifie qu'il est à jour."
                  : "Pas de jugement : c'est juste ton point de départ, pour voir tes progrès."}
              </p>
              {boutonContinuer()}
            </>
          )}

          {etape === "poids_vise" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Et le poids où tu te <span>sentirais bien</span> ?</h1>
              <Nombre valeur={poidsVise} onChange={setPoidsVise} unite="kg" min={BORNES.poids.min} max={BORNES.poids.max} pas={0.5} placeholder={poids || "65"} />
              <p className="tqd-aide">Pas le poids de tes 20 ans : celui où tu rentres dans ton jean et où tu te reconnais.</p>
              {boutonContinuer()}
              <button className="vq-skip" onClick={() => { setPoidsVise(""); aller(index + 1); }}>Je ne sais pas encore</button>
            </>
          )}

          {etape === "stade" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Où en es-tu <span>aujourd&apos;hui</span> ?</h1>
              <div className="vq-options">
                {TTL_STADES.map((s) => (
                  <button key={s.value} className={`vq-option${r.stade === s.value ? " is-selected" : ""}`} onClick={() => choisirEtAvancer({ stade: s.value })}>
                    <span className="vq-option-emoji">{s.emoji}</span>
                    <span className="vq-option-txt">{s.label}<span className="vq-option-sub">{s.sub}</span></span>
                    <span className="vq-option-arrow">→</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {etape === "symptomes" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Qu&apos;est-ce qui te <span>pèse</span> en ce moment ?</h1>
              <p className="tqd-consigne">Coche tout ce qui te parle.</p>
              <div className="vq-options tqd-compact">
                {TTL_SYMPTOMES.map((s) => {
                  const coche = (r.symptomes ?? []).includes(s.value);
                  return (
                    <button key={s.value} className={`vq-option${coche ? " is-selected" : ""}`} aria-pressed={coche}
                      onClick={() => maj({ symptomes: coche ? (r.symptomes ?? []).filter((x) => x !== s.value) : [...(r.symptomes ?? []), s.value] })}>
                      <span className="vq-option-emoji">{s.emoji}</span>
                      <span className="vq-option-txt">{s.label}</span>
                      <span className={`tqd-case${coche ? " is-on" : ""}`} aria-hidden>{coche ? "✓" : ""}</span>
                    </button>
                  );
                })}
              </div>
              {boutonContinuer((r.symptomes ?? []).length === 0 ? "Rien de tout ça, continuer" : "Continuer")}
            </>
          )}

          {etape === "priorite" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Ta <span>priorité n°1</span> ?</h1>
              <p className="tqd-consigne">Une seule : c&apos;est elle que ton app mettra en avant chaque jour.</p>
              <div className="vq-options tqd-compact">
                {TTL_PRIORITES.map((p) => (
                  <button key={p.value} className={`vq-option${r.priorite === p.value ? " is-selected" : ""}`} aria-pressed={r.priorite === p.value} onClick={() => maj({ priorite: p.value })}>
                    <span className="vq-option-emoji">{p.emoji}</span>
                    <span className="vq-option-txt">{p.label}</span>
                    <span className={`tqd-rond${r.priorite === p.value ? " is-on" : ""}`} aria-hidden />
                  </button>
                ))}
              </div>
              {boutonContinuer()}
            </>
          )}

          {etape === "mots" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Dans 4 mois, <span>qu&apos;est-ce qui aura changé</span> ?</h1>
              <p className="tqd-consigne">Avec tes mots. C&apos;est ton objectif à toi, on te le rappellera les jours sans.</p>
              <textarea
                className="vq-input tqd-texte"
                rows={4}
                placeholder="Ex : rentrer dans mon jean, ne plus me cacher sur les photos, dormir d'une traite…"
                value={r.objectif_texte ?? ""}
                onChange={(e) => maj({ objectif_texte: e.target.value })}
              />
              {boutonContinuer((r.objectif_texte ?? "").trim() ? "Continuer" : "Passer")}
            </>
          )}

          {etape === "sport" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Combien de <span>séances de sport</span> par semaine, en ce moment ?</h1>
              <p className="tqd-consigne">Renforcement, salle, natation, course… La marche ne compte pas.</p>
              <div className="tqd-pastilles tqd-pastilles-8">
                {Array.from({ length: SEANCES_MAX + 1 }, (_, n) => (
                  <button key={n} className={`tqd-pastille${r.frequence === n ? " is-on" : ""}`} onClick={() => maj({ frequence: n })}>
                    {n}
                  </button>
                ))}
              </div>
              {boutonContinuer()}
            </>
          )}

          {etape === "douleurs" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Une articulation <span>à ménager</span> ?</h1>
              <p className="tqd-consigne">Pour adapter tes séances. Coche tout ce qui te fait mal.</p>
              <div className="tqd-grille">
                {TTL_DOULEURS.map((d) => {
                  const coche = (r.douleurs ?? []).includes(d.value);
                  return (
                    <button key={d.value} className={`tqd-tuile${coche ? " is-on" : ""}`} aria-pressed={coche}
                      onClick={() => {
                        const liste = r.douleurs ?? [];
                        if (d.value === "aucune") return maj({ douleurs: coche ? [] : ["aucune"] });
                        const sans = liste.filter((x) => x !== "aucune");
                        maj({ douleurs: coche ? sans.filter((x) => x !== d.value) : [...sans, d.value] });
                      }}>
                      <span className="tqd-tuile-emoji">{d.emoji}</span>
                      <span>{d.label}</span>
                    </button>
                  );
                })}
              </div>
              {boutonContinuer()}
            </>
          )}

          {etape === "frein" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Qu&apos;est-ce qui t&apos;a <span>fait lâcher</span> jusqu&apos;ici ?</h1>
              <div className="vq-options tqd-compact">
                {TTL_FREINS.map((f) => (
                  <button key={f.value} className={`vq-option${r.frein === f.value ? " is-selected" : ""}`} onClick={() => maj({ frein: f.value })}>
                    <span className="vq-option-emoji">{f.emoji}</span>
                    <span className="vq-option-txt">{f.label}<span className="vq-option-sub">{f.sub}</span></span>
                    <span className={`tqd-rond${r.frein === f.value ? " is-on" : ""}`} aria-hidden />
                  </button>
                ))}
              </div>
              {r.frein === "autre" && (
                <textarea className="vq-input tqd-texte" rows={3} placeholder="Dis-le avec tes mots…" value={r.frein_autre ?? ""} onChange={(e) => maj({ frein_autre: e.target.value })} />
              )}
              {boutonContinuer()}
            </>
          )}

          {etape === "ressenti" && (
            <>
              <span className="vq-kicker"><i /> {kicker}</span>
              <h1 className="vq-question">Comment tu te sens, <span>là, maintenant</span> ?</h1>
              <p className="tqd-consigne">De 1 (au plus bas) à 10 (au top). On te reposera la question plus tard : tu verras le chemin parcouru.</p>
              {([
                ["energie", "⚡ Ton énergie"],
                ["sommeil", "🌙 Ton sommeil"],
                ["confiance", "💛 Ta confiance en toi"],
              ] as const).map(([champ, titre]) => (
                <div key={champ} className="tqd-note">
                  <p className="tqd-note-titre">{titre}{r[champ] ? <b> {r[champ]}/10</b> : null}</p>
                  <div className="tqd-pastilles tqd-pastilles-10">
                    {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                      <button key={n} className={`tqd-pastille${r[champ] === n ? " is-on" : ""}`} onClick={() => maj({ [champ]: n })}>{n}</button>
                    ))}
                  </div>
                </div>
              ))}
              {boutonContinuer(mode === "modifier" ? "Enregistrer" : "Voir mon plan")}
            </>
          )}

          {fin && enregistre && <Resultat reponses={enregistre} mode={mode} lectureSeule={lectureSeule} onFin={fermer} />}
        </div>
      </div>
    </div>
    </div>
    </div>
  );
}

function Resultat({ reponses, mode, lectureSeule, onFin }: { reponses: ReponsesDepart; mode: Props["mode"]; lectureSeule?: boolean; onFin: () => void }) {
  const prio = prioriteInfo(reponses.priorite);
  const profil = { stade: reponses.stade, symptomes: reponses.symptomes, priorite: reponses.priorite };

  return (
    <>
      <span className="vq-kicker"><i /> {mode === "modifier" ? "Ton profil est à jour" : "Ton app est prête"}</span>
      <h1 className="vq-question">{prio ? <>{prio.emoji} <span>{prio.label}</span></> : <>Ton app est <span>prête</span></>}</h1>
      {reponses.objectif_texte && <p className="tqd-citation">« {reponses.objectif_texte} »</p>}

      <div className="tqd-bloc">
        <p className="tqd-bloc-titre">Ce qui se passe dans ton corps</p>
        <p className="tqd-bloc-texte">{explicationStade(reponses.stade)}</p>
      </div>

      <p className="tqd-section">Ce que ton app fait pour toi</p>
      <div className="tqd-leviers">
        {leviersPourProfil(profil).map((l) => (
          <div key={l.titre} className="tqd-levier">
            <span className="tqd-levier-emoji">{l.emoji}</span>
            <span className="tqd-levier-corps">
              <span className="tqd-levier-titre">{l.titre}</span>
              <span className="tqd-levier-texte">{l.texte}</span>
            </span>
          </div>
        ))}
      </div>

      <p className="tqd-avertissement">{TTL_MENOPAUSE_AVERTISSEMENT}</p>
      <button className="vq-cta" onClick={onFin}>{mode === "modifier" ? "C'est noté" : "C'est parti →"}</button>
      {lectureSeule && <p className="tqd-prive">Aperçu : rien n&apos;a été enregistré.</p>}
    </>
  );
}
