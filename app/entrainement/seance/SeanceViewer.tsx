"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import FinDeSeance from "@/components/FinDeSeance";
import { youtubeEmbedUrl } from "@/lib/youtube";
import { signalerDemarrage } from "@/lib/seance-demarrage";

interface RichExercise {
  _key: string;
  exercise: { id: string; nom: string; groupe_musculaire: string; materiel: string; video_url: string | null; miniature_url: string | null } | null;
  series?: string | null;
  repetitions?: string | null;
  duree_secondes?: number | null;
  temps_repos?: number | null;
  notes?: string | null;
}
interface TabataItem {
  _key: string; exercise_id: string;
  exercise: { nom: string; video_url: string | null; miniature_url?: string | null } | null;
  series: string; tabata_work: string; tabata_rest: string;
}
interface Bloc {
  _key: string; type: string; nom: string; format: string;
  instructions: string; type_score: string; note_bloc: string;
  tabata_work: string; tabata_rest: string; tabata_tours: string;
  tabata_exercices: TabataItem[];
  emom_rounds: string; emom_interval_min: string; emom_interval_sec: string;
  amrap_duree: string; for_time_limit: string;
  rich_exercices: RichExercise[];
}
interface SeanceData {
  nom: string; categorie: string; niveau: string; duree_estimee: string; note: string;
  blocs: Bloc[];
}

/* Retourne les exercices d'un bloc quel que soit son format */
function getBlocExs(bloc: Bloc): RichExercise[] {
  if (bloc.format === "tabata") {
    return bloc.tabata_exercices.map(ti => ({
      _key: ti._key,
      exercise: ti.exercise
        ? { id: "", nom: ti.exercise.nom, groupe_musculaire: "", materiel: "", video_url: ti.exercise.video_url, miniature_url: ti.exercise.miniature_url ?? null }
        : null,
      series: ti.series || null,
    }));
  }
  return bloc.rich_exercices;
}

const BLOC_COLORS: Record<string, string> = {
  echauffement: "#F97316", corps: "#B22222", finisher: "#8B5CF6",
};
const BLOC_LABELS: Record<string, string> = {
  echauffement: "ÉCHAUFFEMENT", corps: "CORPS DE SÉANCE", finisher: "FINISHER",
};
const BLOC_EMOJIS: Record<string, string> = {
  echauffement: "🔥", corps: "💪", finisher: "⚡",
};

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/* ---- Web Audio — iOS/Android compatible ---- */
let audioCtx: AudioContext | null = null;

function getAudioCtx(): AudioContext | null {
  try {
    // Un contexte fermé ne rejouera plus jamais rien : on en recrée un.
    if (audioCtx?.state === "closed") { audioCtx = null; reverbBuf = null; voix.clear(); prechargeFaite = false; }
    if (!audioCtx) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const AC = window.AudioContext ?? (window as any).webkitAudioContext;
      audioCtx = new AC();
    }
    return audioCtx;
  } catch { return null; }
}

/** Joue dès que le contexte audio tourne.
 *
 * Sur iPhone, le contexte ne passe pas seulement par « suspended » : après une
 * vidéo YouTube, un appel, une notification ou l'écran verrouillé, Safari le
 * met en « interrupted » — un état que l'ancien code ignorait. Le décompte
 * partait alors dans le vide pour tout le reste de la séance. On relance donc
 * dès qu'il ne tourne pas, quelle qu'en soit la raison. */
function reveiller(ctx: AudioContext, jouer: () => void) {
  if (ctx.state === "running") { jouer(); return; }
  ctx.resume().then(jouer).catch(() => {});
}

/** Confirmation de changement de bloc / fin de séance : deux impulsions du
 *  même son que le décompte, pour rester cohérent à l'oreille. */
function playTransitionBeep() {
  const ctx = getAudioCtx();
  const t = ctx ? ctx.currentTime : undefined;
  playBip(t);
  playBip(t !== undefined ? t + 0.22 : undefined, BIP.volume * 0.85);
}

/* ---- Sons du décompte ----
 * Le bip est SYNTHÉTISÉ (réglages choisis par la coach dans l'atelier) plutôt
 * qu'un fichier : aucun octet à télécharger, et il démarre à l'instant exact
 * demandé. Seules les deux voix sont des fichiers.
 *
 * Décompte : 3 · 2 · 1 en bips, puis « LET'S GO » quand l'effort (re)démarre,
 * « STOP » quand le repos commence. Les deux voix sont préchargées ; si l'une
 * manque, un bip plus grave prend le relais — jamais de silence en pleine série. */
const BIP = {
  f0: 510,
  h: [1, 0.55, 0.45, 0.6, 0.75, 0.85],
  montee: 0.002, maintien: 0.11, descente: 0.52, courbe: 4,
  filtre: 800, resonance: 0.55, melange: 0.25, volume: 0.55,
};

export type FinDeChrono = "lets-go" | "stop";

const voix = new Map<string, AudioBuffer>();
let reverbBuf: AudioBuffer | null = null;
let prechargeFaite = false;

/** Queue de résonance : bruit décroissant, calculée une seule fois. */
function getReverb(ctx: AudioContext): AudioBuffer {
  if (reverbBuf) return reverbBuf;
  const n = Math.floor(ctx.sampleRate * BIP.resonance);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.5);
  }
  reverbBuf = buf;
  return buf;
}

/** Une impulsion du bip, programmable à l'avance sur l'horloge audio. */
function playBip(quand?: number, volume = BIP.volume) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const jouer = () => {
    const t = quand ?? ctx.currentTime;
    const maitre = ctx.createGain();
    maitre.gain.value = volume * 0.35;          // 6 partiels s'additionnent
    const pb = ctx.createBiquadFilter();
    pb.type = "lowpass"; pb.frequency.value = BIP.filtre;
    maitre.connect(pb);

    const sec = ctx.createGain(); sec.gain.value = 1 - BIP.melange;
    pb.connect(sec); sec.connect(ctx.destination);
    const conv = ctx.createConvolver(); conv.buffer = getReverb(ctx);
    const hum = ctx.createGain(); hum.gain.value = BIP.melange;
    pb.connect(conv); conv.connect(hum); hum.connect(ctx.destination);

    BIP.h.forEach((poids, i) => {
      if (poids <= 0.001) return;
      const osc = ctx.createOscillator(); const g = ctx.createGain();
      osc.type = "sine"; osc.frequency.value = BIP.f0 * (i + 1);
      osc.connect(g); g.connect(maitre);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, poids), t + BIP.montee);
      g.gain.setValueAtTime(Math.max(0.0002, poids), t + BIP.montee + BIP.maintien);
      const pas = 24, courbe = new Float32Array(pas);
      for (let k = 0; k < pas; k++) courbe[k] = Math.max(0.0001, poids * Math.pow(1 - k / (pas - 1), BIP.courbe));
      g.gain.setValueCurveAtTime(courbe, t + BIP.montee + BIP.maintien, BIP.descente);
      osc.start(t); osc.stop(t + BIP.montee + BIP.maintien + BIP.descente + 0.05);
    });
  };
  reveiller(ctx, jouer);
}

function precharger() {
  if (prechargeFaite) return;
  prechargeFaite = true;
  const ctx = getAudioCtx();
  if (!ctx) return;
  for (const mot of ["lets-go", "stop"]) {
    fetch(`/sons/${mot}.mp3`)
      .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then(b => ctx.decodeAudioData(b))
      .then(buf => voix.set(mot, buf))
      .catch(() => {}); // silencieux : le repli en bip prend le relais
  }
}

/** Joue une voix. Retourne false si elle n'est pas disponible.
 *
 * Certains enregistrements (« STOP », qui finit sur une consonne dure) sont
 * exportés en s'arrêtant net à pleine amplitude au lieu de retomber vers le
 * silence : ça s'entend comme une coupure sèche. On adoucit systématiquement
 * les 90 dernières ms avec un fondu de sortie, sans toucher à la voix elle-même. */
function direVoix(mot: FinDeChrono): boolean {
  const ctx = getAudioCtx();
  const buf = voix.get(mot);
  if (!ctx || !buf) return false;
  const jouer = () => {
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    src.connect(g); g.connect(ctx.destination);
    const fondu = Math.min(0.09, buf.duration * 0.3);
    g.gain.setValueAtTime(1, t);
    g.gain.setValueAtTime(1, t + buf.duration - fondu);
    g.gain.linearRampToValueAtTime(0, t + buf.duration);
    src.start(t);
  };
  reveiller(ctx, jouer);
  return true;
}

/** Vibration du téléphone. Silencieusement ignorée là où l'API n'existe pas
 *  (Safari iOS ne la propose pas) : c'est exactement pour ça que le signal
 *  VISUEL de fin de bloc n'est jamais optionnel. */
function vibrer(motif: number[]) {
  try {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      navigator.vibrate(motif);
    }
  } catch { /* refusé par le navigateur : le visuel prend le relais */ }
}

/** Annonce ce qui DÉMARRE, au passage à zéro d'une phase qui en enchaîne une
 *  autre. La voix si le fichier est là, des bips sinon. */
function annoncer(fin: FinDeChrono) {
  vibrer([130]);
  if (direVoix(fin)) return;
  // Repli sans fichier : deux bips montants pour repartir, un grave pour l'arrêt.
  const ctx = getAudioCtx();
  const t = ctx ? ctx.currentTime : undefined;
  if (fin === "lets-go") { playBip(t); playBip(t !== undefined ? t + 0.18 : undefined); }
  else playBip(t, BIP.volume * 0.8);
}

/** Fin de bloc : trois notes DESCENDANTES, à l'opposé du bip aigu du décompte,
 *  pour qu'on ne puisse pas les confondre. Avant, le chrono s'arrêtait sans
 *  rien dire du tout et la cliente restait à attendre devant un écran figé. */
function playFinBloc() {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const jouer = () => {
    const t0 = ctx.currentTime;
    [880, 698.46, 587.33].forEach((freq, i) => {
      const t = t0 + i * 0.19;
      const duree = i === 2 ? 1.1 : 0.36;      // la dernière note traîne : ça pose
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      osc.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.34, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duree);
      osc.start(t); osc.stop(t + duree + 0.05);
    });
  };
  reveiller(ctx, jouer);
}

/** Le signal complet de fin de bloc : son distinct + vibration longue. */
function signalerFinBloc() {
  playFinBloc();
  vibrer([200, 100, 200, 100, 420]);
}

/** Rappel à mi-parcours : UN SEUL bip, identique à ceux du décompte.
 *  Il tombe à la moitié du temps, donc largement avant les 3 dernières
 *  secondes : aucun risque de le confondre avec le décompte. */
function signalerMoitie() {
  playBip();
}

let ecouteursAudioPoses = false;

/* ---- Son malgré le mode silencieux de l'iPhone ----
 *
 * Par défaut, Safari range les sons d'une page web avec les sonneries : le
 * bouton silencieux les coupe, alors que la vidéo YouTube, elle, s'entend. La
 * cliente avait donc l'échauffement avec le son puis un décompte muet.
 * On déclare la page comme lecteur (« playback ») : les bips passent même en
 * silencieux. Choix assumé : comme toute app de lecture, ça met en pause la
 * musique d'une autre app. */
let silencePourIOS: HTMLAudioElement | null = null;

/** Un fichier son vide d'une seconde, fabriqué sur place (aucun téléchargement). */
function urlSilence(): string {
  const n = 8000;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const ecrire = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  ecrire(0, "RIFF"); v.setUint32(4, 36 + n, true); ecrire(8, "WAVE");
  ecrire(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, n, true); v.setUint32(28, n, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  ecrire(36, "data"); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

function ignorerModeSilencieux() {
  try {
    // iOS 16.4 et plus : la voie officielle.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const session = (navigator as any).audioSession;
    if (session && "type" in session) {
      if (session.type !== "playback") session.type = "playback";
      return;
    }
    // iPhones plus anciens : un son vide joué en boucle fait passer la page
    // en mode lecteur, et le Web Audio en profite.
    if (!silencePourIOS) {
      silencePourIOS = new Audio(urlSilence());
      silencePourIOS.loop = true;
      silencePourIOS.setAttribute("playsinline", "");
    }
    if (silencePourIOS.paused) silencePourIOS.play().catch(() => {});
  } catch { /* navigateur sans ces réglages : rien à faire */ }
}

/** À appeler sur chaque geste de la cliente : c'est le seul moment où iOS
 *  accepte de (re)démarrer le son. */
function initAudio() {
  ignorerModeSilencieux();
  const ctx = getAudioCtx();
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  precharger();
  if (!ecouteursAudioPoses && typeof document !== "undefined") {
    ecouteursAudioPoses = true;
    // Retour dans l'app (écran rallumé, appel terminé) : on relance le son
    // sans attendre que la cliente touche un bouton.
    const relancer = () => {
      if (document.visibilityState !== "visible") return;
      const c = getAudioCtx();
      if (c && c.state !== "running") c.resume().catch(() => {});
    };
    document.addEventListener("visibilitychange", relancer);
    window.addEventListener("pageshow", relancer);
    // Tout toucher de l'écran pendant la séance est une occasion de rattraper
    // un contexte interrompu, avant que le prochain décompte ne tombe.
    document.addEventListener("touchend", relancer, { passive: true });
    document.addEventListener("click", relancer);
  }
}

/* ---- Wake Lock — empêche l'écran de s'éteindre pendant la séance ----
 *
 * Le système relâche TOUJOURS le verrou quand la page est masquée (écran
 * éteint, appel entrant, bascule vers une autre app). Il faut donc le
 * redemander au retour — et pour cela savoir qu'il a été perdu, ce que seul
 * l'évènement « release » nous dit. Sans lui, la variable pointe sur un verrou
 * mort et l'écran s'éteint pour le reste de la séance. */
let wakeLock: WakeLockSentinel | null = null;
let wakeLockVoulu = false;      // vrai tant que la cliente est en séance
let ecouteursPoses = false;

function wakeLockSupporte(): boolean {
  return typeof navigator !== "undefined" && "wakeLock" in navigator;
}

async function acquerirWakeLock() {
  if (!wakeLockVoulu || wakeLock || !wakeLockSupporte()) return;
  try {
    const verrou = await navigator.wakeLock.request("screen");
    // Sans ce marquage, on croirait le verrou encore actif après sa perte.
    verrou.addEventListener("release", () => {
      if (wakeLock === verrou) wakeLock = null;
    });
    wakeLock = verrou;
  } catch {
    wakeLock = null;   // refusé (batterie faible, onglet masqué) : on réessaiera
  }
}

/** Écouteurs posés UNE SEULE FOIS : ils vivent aussi longtemps que la page. */
function poserEcouteursWakeLock() {
  if (ecouteursPoses) return;
  ecouteursPoses = true;
  // Retour au premier plan : on reprend le verrou si la séance est en cours.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") acquerirWakeLock();
  });
  // Certains navigateurs mobiles ne repassent pas par visibilitychange.
  window.addEventListener("focus", () => acquerirWakeLock());
}

async function requestWakeLock() {
  wakeLockVoulu = true;
  poserEcouteursWakeLock();
  await acquerirWakeLock();
}

function releaseWakeLock() {
  // Fin de séance : on rend la main à la musique de la cliente.
  silencePourIOS?.pause();
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const session = (navigator as any).audioSession;
    if (session && "type" in session) session.type = "auto";
  } catch { /* rien à rendre */ }
  wakeLockVoulu = false;
  wakeLock?.release().catch(() => {});
  wakeLock = null;
}

/** Les exercices cités dans le texte d'un bloc sont des spans rouges portant
 *  `data-ex-video` (même format que l'éditeur du coach). Ils ont l'air de
 *  liens, et le texte d'échauffement dit « CLIC SUR LA VIDÉO 👇 » juste
 *  au-dessus : sans ce gestionnaire, la cliente tapait dessus et rien ne se
 *  passait. Un seul écouteur sur le conteneur suffit pour tous les spans. */
function ouvrirVideoDepuisTexte(e: React.MouseEvent<HTMLDivElement>, ouvrir: (url: string) => void) {
  const span = (e.target as HTMLElement).closest<HTMLElement>("[data-ex-video]");
  const url = span?.dataset.exVideo;
  if (!url) return;
  e.preventDefault();
  ouvrir(url);
}

/* ---- Popup vidéo ---- */
function VideoModal({ url, onClose }: { url: string; onClose: () => void }) {
  // Même lecteur que partout ailleurs dans l'app (lib/youtube) : lecture dans
  // la page sur iPhone (playsinline) et toutes les permissions dont YouTube a
  // besoin. L'ancien lecteur maison n'avait ni l'un ni l'autre.
  const embed = youtubeEmbedUrl(url, { autoplay: true });
  const fermer = () => { initAudio(); onClose(); };
  return (
    <div
      style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.92)", zIndex: 200, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }}
      onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}
    >
      <div style={{ width: "100%", maxWidth: 480, backgroundColor: "#111", borderRadius: 16, overflow: "hidden" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px", borderBottom: "1px solid #1a1a1a" }}>
          <p className="font-body" style={{ fontSize: "0.8rem", color: "#FFFFFF", margin: 0 }}>Vidéo exercice</p>
          <button onClick={fermer} style={{ background: "none", border: "none", color: "#FFFFFF", fontSize: "1.3rem", cursor: "pointer", lineHeight: 1 }}>✕</button>
        </div>
        {embed ? (
          <div style={{ position: "relative", paddingBottom: "56.25%", height: 0 }}>
            <iframe
              src={embed}
              title="Vidéo exercice"
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", border: "none" }}
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
              allowFullScreen
            />
          </div>
        ) : (
          <video src={url} controls autoPlay playsInline style={{ width: "100%", display: "block", maxHeight: "60vh" }} />
        )}
      </div>
    </div>
  );
}

/* ---- Carte exercice ---- */
function ExerciceCard({ ex, done, onToggle, onVideoClick }: {
  ex: RichExercise; done: boolean; onToggle?: () => void; onVideoClick?: () => void;
}) {
  const nom = ex.exercise?.nom ?? "Exercice";
  const details: string[] = [];
  if (ex.series) details.push(`${ex.series} séries`);
  if (ex.repetitions) details.push(`${ex.repetitions} reps`);
  if (ex.duree_secondes) details.push(`${ex.duree_secondes}s`);
  if (ex.temps_repos) details.push(`Repos: ${ex.temps_repos}s`);
  const hasVideo = !!ex.exercise?.video_url;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", backgroundColor: done ? "rgba(74,222,128,0.05)" : "#0D0D0D", border: `1px solid ${done ? "rgba(74,222,128,0.2)" : "#1a1a1a"}`, borderRadius: 14 }}>
      {/* Miniature cliquable si vidéo */}
      <button
        onClick={hasVideo ? onVideoClick : undefined}
        style={{ width: 52, height: 52, borderRadius: 10, overflow: "hidden", flexShrink: 0, backgroundColor: "#1a1a1a", display: "flex", alignItems: "center", justifyContent: "center", border: "none", cursor: hasVideo ? "pointer" : "default", padding: 0, position: "relative" }}
      >
        {ex.exercise?.miniature_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ex.exercise.miniature_url} alt={nom} style={{ width: "100%", height: "100%", objectFit: "cover", opacity: done ? 0.4 : 1 }} />
        ) : (
          <span style={{ fontSize: "1.4rem", opacity: done ? 0.4 : 1 }}>💪</span>
        )}
        {hasVideo && (
          <div style={{ position: "absolute", inset: 0, backgroundColor: "rgba(0,0,0,0.45)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span style={{ width: 22, height: 22, borderRadius: "50%", backgroundColor: "#B22222", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", paddingLeft: 2 }}>▶</span>
          </div>
        )}
      </button>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p className="font-body" style={{ fontWeight: 700, fontSize: "0.9rem", color: done ? "rgba(255,255,255,0.55)" : "#FFFFFF", margin: 0, textDecoration: done ? "line-through" : "none" }}>{nom}</p>
        {details.length > 0 && (
          <p className="font-body" style={{ fontSize: "0.72rem", color: "#FFFFFF", margin: "3px 0 0" }}>{details.join(" · ")}</p>
        )}
        {ex.notes && <p className="font-body" style={{ fontSize: "0.7rem", color: "#FFFFFF", margin: "2px 0 0", fontStyle: "italic" }}>{ex.notes}</p>}
      </div>

      {/* Bouton vidéo si pas de miniature */}
      {hasVideo && !ex.exercise?.miniature_url && (
        <button
          onClick={onVideoClick}
          style={{ width: 34, height: 34, borderRadius: 9, backgroundColor: "rgba(178,34,34,0.18)", border: "1px solid #B22222", color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0, fontSize: "0.85rem" }}
        >
          ▶
        </button>
      )}

      {/* Checkbox si onToggle fourni */}
      {onToggle && (
        <button
          onClick={onToggle}
          style={{ width: 24, height: 24, borderRadius: 7, border: `2px solid ${done ? "#4ADE80" : "#2a2a2a"}`, backgroundColor: done ? "rgba(74,222,128,0.15)" : "transparent", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", flexShrink: 0 }}
        >
          {done && <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="#4ADE80" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3" /></svg>}
        </button>
      )}
    </div>
  );
}

/* ---- Stopwatch header (compte en montant, tourne en continu) ---- */
function StopwatchHeader({ style }: { style?: React.CSSProperties }) {
  const [elapsed, setElapsed] = useState(0);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    ref.current = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, []);
  return <span style={style}>{formatTime(elapsed)}</span>;
}

/* ---- Stopwatch bloc (démarrage manuel) ---- */
function StopwatchBloc({ color }: { color: string }) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => {
    if (running) { ref.current = setInterval(() => setElapsed((e) => e + 1), 1000); }
    else { if (ref.current) clearInterval(ref.current); }
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running]);
  return (
    <div style={{ textAlign: "center", padding: "16px 0" }}>
      <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#FFFFFF", letterSpacing: "0.1em", margin: "0 0 8px" }}>DURÉE DU BLOC</p>
      <p style={{ fontFamily: "monospace", fontSize: "3.2rem", fontWeight: 700, color: "#FFFFFF", lineHeight: 1, margin: "0 0 16px" }}>
        {formatTime(elapsed)}
      </p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button
          onClick={() => { initAudio(); setRunning((r) => !r); }}
          style={{ padding: "10px 24px", borderRadius: 10, border: "none", backgroundColor: running ? "#333" : color, color: "#fff", fontSize: "0.88rem", fontWeight: 700, cursor: "pointer" }}
        >
          {running ? "⏸ Pause" : elapsed === 0 ? "▶ Démarrer" : "▶ Reprendre"}
        </button>
        <button onClick={() => { setElapsed(0); setRunning(false); }} style={{ padding: "10px 16px", borderRadius: 10, border: "1px solid #2a2a2a", backgroundColor: "transparent", color: "#FFFFFF", fontSize: "0.9rem", cursor: "pointer" }}>↺</button>
      </div>
    </div>
  );
}

/** Le signal de fin de bloc, partagé par les trois chronos : son + vibration,
 *  et remontée au parent pour qu'il affiche le « BLOC TERMINÉ ». Ne part
 *  qu'une seule fois, même si le composant se re-rend derrière. */
function useSignalFinDeBloc(fini: boolean, onFini?: () => void) {
  const onFiniRef = useRef(onFini);
  onFiniRef.current = onFini;
  const dejaSignale = useRef(false);
  useEffect(() => {
    if (!fini) { dejaSignale.current = false; return; }
    if (dejaSignale.current) return;
    dejaSignale.current = true;
    signalerFinBloc();
    onFiniRef.current?.();
  }, [fini]);
}

/** Compte à rebours de préparation avant le vrai départ d'un chrono de bloc :
 *  la cliente appuie sur « Démarrer » puis a quelques secondes pour se placer.
 *  Sans ça, sur un tabata 20/20 elle perdait les 5-10 premières secondes. */
const DUREE_PREPARATION = 5;
function usePreparation(onGo: () => void) {
  const [prep, setPrep] = useState<number | null>(null);
  const onGoRef = useRef(onGo);
  onGoRef.current = onGo;
  useEffect(() => {
    if (prep === null) return;
    const id = setTimeout(() => {
      const next = prep - 1;
      if (next <= 0) { setPrep(null); annoncer("lets-go"); onGoRef.current(); return; }
      if (next <= 3) playBip();
      setPrep(next);
    }, 1000);
    return () => clearTimeout(id);
  }, [prep]);
  return {
    prep,
    lancerPrep: () => setPrep(DUREE_PREPARATION),
    annulerPrep: () => setPrep(null),
  };
}

/* ---- Compte à rebours avec auto-start + bips ---- */
function Countdown({ totalSeconds, label, onFini }: { totalSeconds: number; label: string; onFini?: () => void }) {
  const [remaining, setRemaining] = useState(totalSeconds);
  const [running, setRunning] = useState(false); // démarrage manuel
  const [fini, setFini] = useState(false);
  const { prep, lancerPrep, annulerPrep } = usePreparation(() => setRunning(true));
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  // Mi-parcours : on ne le signale que s'il tombe au-dela des 3 dernieres
  // secondes, sinon il se confondrait avec le decompte. -1 = jamais atteint.
  const moitie = Math.floor(totalSeconds / 2) > 3 ? Math.floor(totalSeconds / 2) : -1;

  useSignalFinDeBloc(fini, onFini);

  useEffect(() => {
    if (!running) { if (ref.current) clearInterval(ref.current); return; }
    ref.current = setInterval(() => {
      setRemaining((r) => {
        const next = r - 1;
        if (next > 0) {
          if (next <= 3) playBip();
          if (next === moitie) signalerMoitie();
          return next;
        }
        setRunning(false);
        setFini(true);
        return 0;
      });
    }, 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running, moitie]);

  const isAlert = remaining <= 3 && remaining > 0;

  return (
    <div style={{ textAlign: "center", padding: "16px 0" }}>
      <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#FFFFFF", letterSpacing: "0.1em", margin: "0 0 8px" }}>{prep !== null ? "PRÉPAREZ-VOUS…" : label}</p>
      <p style={{ fontFamily: "monospace", fontSize: "3.2rem", fontWeight: 700, color: fini ? "#4ADE80" : prep !== null ? "#3B82F6" : isAlert ? "#EF4444" : "#FFFFFF", lineHeight: 1, margin: "0 0 16px", transition: "color 0.2s" }}>
        {prep !== null ? prep : formatTime(remaining)}
      </p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button onClick={() => { initAudio(); if (running) setRunning(false); else if (prep !== null) annulerPrep(); else if (remaining === totalSeconds) lancerPrep(); else setRunning(true); }} disabled={fini} style={{ padding: "10px 24px", borderRadius: 10, border: "none", backgroundColor: fini ? "#4ADE80" : running ? "#333" : "#B22222", color: fini ? "#000" : "#fff", fontSize: "0.88rem", fontWeight: 700, cursor: fini ? "default" : "pointer" }}>
          {fini ? "✓ Terminé" : prep !== null ? "✕ Annuler" : running ? "⏸ Pause" : remaining === totalSeconds ? "▶ Démarrer" : "▶ Reprendre"}
        </button>
        <button onClick={() => { annulerPrep(); setRemaining(totalSeconds); setRunning(false); setFini(false); }} style={{ padding: "10px 16px", borderRadius: 10, border: "1px solid #2a2a2a", backgroundColor: "transparent", color: "#FFFFFF", fontSize: "0.9rem", cursor: "pointer" }}>↺</button>
      </div>
    </div>
  );
}

/* ---- Timer EMOM avec auto-start + bips ---- */
function EmomTimer({ intervalSec, rounds, onFini }: { intervalSec: number; rounds: number; onFini?: () => void }) {
  const [currentRound, setCurrentRound] = useState(1);
  const [remaining, setRemaining] = useState(intervalSec);
  const [running, setRunning] = useState(false); // démarrage manuel
  const [fini, setFini] = useState(false);
  const { prep, lancerPrep, annulerPrep } = usePreparation(() => setRunning(true));
  // Le tick a besoin du round courant sans le prendre en dépendance : sinon
  // l'intervalle serait recréé à chaque round et le tic-tac dériverait.
  const roundRef = useRef(1);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);
  // Mi-parcours : on ne le signale que s'il tombe au-dela des 3 dernieres
  // secondes, sinon il se confondrait avec le decompte. -1 = jamais atteint.
  const moitie = Math.floor(intervalSec / 2) > 3 ? Math.floor(intervalSec / 2) : -1;

  useSignalFinDeBloc(fini, onFini);

  useEffect(() => {
    if (!running) { if (ref.current) clearInterval(ref.current); return; }
    ref.current = setInterval(() => {
      setRemaining((r) => {
        const next = r - 1;
        if (next > 0) {
          if (next <= 3) playBip();
          if (next === moitie) signalerMoitie();
          return next;
        }
        // Dernier round : ce qui suit n'est pas un round de plus mais la fin
        // du bloc — on ne lance surtout pas « LET'S GO » pour rien.
        if (roundRef.current >= rounds) { setRunning(false); setFini(true); return 0; }
        roundRef.current += 1;
        setCurrentRound(roundRef.current);
        annoncer("lets-go");
        return intervalSec;
      });
    }, 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running, intervalSec, rounds, moitie]);

  const isAlert = remaining <= 3 && remaining > 0;

  return (
    <div style={{ textAlign: "center", padding: "16px 0" }}>
      <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#FFFFFF", letterSpacing: "0.1em", margin: "0 0 4px" }}>{prep !== null ? "PRÉPAREZ-VOUS…" : `EMOM — ROUND ${currentRound}/${rounds}`}</p>
      <p style={{ fontFamily: "monospace", fontSize: "3.2rem", fontWeight: 700, color: fini ? "#4ADE80" : prep !== null ? "#3B82F6" : isAlert ? "#EF4444" : "#FFFFFF", lineHeight: 1, margin: "0 0 16px", transition: "color 0.2s" }}>
        {prep !== null ? prep : formatTime(remaining)}
      </p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button onClick={() => { initAudio(); if (running) setRunning(false); else if (prep !== null) annulerPrep(); else if (currentRound === 1 && remaining === intervalSec) lancerPrep(); else setRunning(true); }} disabled={fini} style={{ padding: "10px 24px", borderRadius: 10, border: "none", backgroundColor: fini ? "#4ADE80" : running ? "#333" : "#B22222", color: fini ? "#000" : "#fff", fontSize: "0.88rem", fontWeight: 700, cursor: fini ? "default" : "pointer" }}>
          {fini ? "✓ Terminé" : prep !== null ? "✕ Annuler" : running ? "⏸ Pause" : currentRound === 1 && remaining === intervalSec ? "▶ Démarrer" : "▶ Reprendre"}
        </button>
        <button onClick={() => { annulerPrep(); roundRef.current = 1; setCurrentRound(1); setRemaining(intervalSec); setRunning(false); setFini(false); }} style={{ padding: "10px 16px", borderRadius: 10, border: "1px solid #2a2a2a", backgroundColor: "transparent", color: "#FFFFFF", fontSize: "0.9rem", cursor: "pointer" }}>↺</button>
      </div>
    </div>
  );
}

/* ---- Timer Tabata avec auto-start + bips ---- */
function TabataTimer({ workSec, restSec, tours, onFini }: { workSec: number; restSec: number; tours: number; onFini?: () => void }) {
  const [phase, setPhase] = useState<"work" | "rest">("work");
  const [currentTour, setCurrentTour] = useState(1);
  const [remaining, setRemaining] = useState(workSec);
  const [running, setRunning] = useState(false); // démarrage manuel
  const [fini, setFini] = useState(false);
  const { prep, lancerPrep, annulerPrep } = usePreparation(() => setRunning(true));
  // Phase et tour vivent aussi dans des refs : le tick les lit sans les prendre
  // en dépendance, donc l'intervalle n'est plus recréé à chaque bascule.
  const phaseRef = useRef<"work" | "rest">("work");
  const tourRef = useRef(1);
  const ref = useRef<ReturnType<typeof setInterval> | null>(null);

  useSignalFinDeBloc(fini, onFini);

  useEffect(() => {
    if (!running) { if (ref.current) clearInterval(ref.current); return; }
    ref.current = setInterval(() => {
      setRemaining((r) => {
        const next = r - 1;
        if (next > 0) {
          if (next <= 3) playBip();
          // Mi-parcours : seulement s'il tombe au-dela des 3 dernieres
          // secondes, sinon il se confondrait avec le decompte.
          const dureePhase = phaseRef.current === "work" ? workSec : restSec;
          const moitie = Math.floor(dureePhase / 2) > 3 ? Math.floor(dureePhase / 2) : -1;
          if (next === moitie) signalerMoitie();
          return next;
        }
        // Fin du dernier repos = fin du bloc : rien à annoncer, on signale la fin.
        if (phaseRef.current === "rest" && tourRef.current >= tours) {
          setRunning(false); setFini(true); return 0;
        }
        if (phaseRef.current === "work") {
          phaseRef.current = "rest"; setPhase("rest");
          annoncer("stop");
          return restSec;
        }
        tourRef.current += 1; setCurrentTour(tourRef.current);
        phaseRef.current = "work"; setPhase("work");
        annoncer("lets-go");
        return workSec;
      });
    }, 1000);
    return () => { if (ref.current) clearInterval(ref.current); };
  }, [running, workSec, restSec, tours]);

  const phaseColor = phase === "work" ? "#B22222" : "#3B82F6";
  const isAlert = remaining <= 3 && remaining > 0;

  return (
    <div style={{ textAlign: "center", padding: "16px 0" }}>
      <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: fini ? "#4ADE80" : phaseColor, letterSpacing: "0.1em", margin: "0 0 4px" }}>
        {fini ? "TABATA — TERMINÉ" : prep !== null ? "PRÉPAREZ-VOUS…" : `TABATA — ${phase === "work" ? "TRAVAIL" : "REPOS"} · TOUR ${currentTour}/${tours}`}
      </p>
      <p style={{ fontFamily: "monospace", fontSize: "3.2rem", fontWeight: 700, color: fini ? "#4ADE80" : prep !== null ? "#3B82F6" : isAlert ? "#EF4444" : "#FFFFFF", lineHeight: 1, margin: "0 0 16px", transition: "color 0.2s" }}>
        {prep !== null ? prep : formatTime(remaining)}
      </p>
      <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
        <button onClick={() => { initAudio(); if (running) setRunning(false); else if (prep !== null) annulerPrep(); else if (currentTour === 1 && phase === "work" && remaining === workSec) lancerPrep(); else setRunning(true); }} disabled={fini} style={{ padding: "10px 24px", borderRadius: 10, border: "none", backgroundColor: fini ? "#4ADE80" : running ? "#333" : phaseColor, color: fini ? "#000" : "#fff", fontSize: "0.88rem", fontWeight: 700, cursor: fini ? "default" : "pointer" }}>
          {fini ? "✓ Terminé" : prep !== null ? "✕ Annuler" : running ? "⏸ Pause" : currentTour === 1 && phase === "work" && remaining === workSec ? "▶ Démarrer" : "▶ Reprendre"}
        </button>
        <button onClick={() => { annulerPrep(); phaseRef.current = "work"; tourRef.current = 1; setPhase("work"); setCurrentTour(1); setRemaining(workSec); setRunning(false); setFini(false); }} style={{ padding: "10px 16px", borderRadius: 10, border: "1px solid #2a2a2a", backgroundColor: "transparent", color: "#FFFFFF", fontSize: "0.9rem", cursor: "pointer" }}>↺</button>
      </div>
    </div>
  );
}

/* ---- Timer du bloc selon format ---- */
function BlocTimer({ bloc, onFini }: { bloc: Bloc; onFini?: () => void }) {
  if (bloc.format === "classique" || !bloc.format) return null;
  if (bloc.format === "amrap") {
    const sec = parseInt(bloc.amrap_duree || "10") * 60;
    return <Countdown totalSeconds={sec} label={`AMRAP · ${bloc.amrap_duree || 10} min`} onFini={onFini} />;
  }
  if (bloc.format === "for_time") {
    const sec = parseInt(bloc.for_time_limit || "20") * 60;
    return <Countdown totalSeconds={sec} label={`FOR TIME · limite ${bloc.for_time_limit || 20} min`} onFini={onFini} />;
  }
  if (bloc.format === "emom") {
    const intervalSec = parseInt(bloc.emom_interval_min || "1") * 60 + parseInt(bloc.emom_interval_sec || "0");
    const rounds = parseInt(bloc.emom_rounds || "8");
    return <EmomTimer intervalSec={intervalSec} rounds={rounds} onFini={onFini} />;
  }
  if (bloc.format === "tabata") {
    const workSec = parseInt(bloc.tabata_work || "20");
    const restSec = parseInt(bloc.tabata_rest || "10");
    const tours = parseInt(bloc.tabata_tours || "8");
    return <TabataTimer workSec={workSec} restSec={restSec} tours={tours} onFini={onFini} />;
  }
  return null;
}

/* ================== COMPOSANT PRINCIPAL ================== */
export default function SeanceViewer({
  assignmentId, gridKey, seanceData, seanceName, nomProgramme,
}: {
  assignmentId: string; gridKey: string;
  seanceData: SeanceData; seanceName: string; nomProgramme: string;
}) {
  const router = useRouter();
  const [started, setStarted] = useState(false);
  const [currentBlocIndex, setCurrentBlocIndex] = useState(0);
  const [openBlocs, setOpenBlocs] = useState<Set<number>>(new Set());
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [erreurFin, setErreurFin] = useState(false);
  const [done, setDone] = useState(false);
  const [serieResult, setSerieResult] = useState<number | null>(null);
  const [palierAtteint, setPalierAtteint] = useState<{ emoji: string; label: string } | null>(null);
  // Dernière séance du programme : il se clôt côté serveur, on le lui dit ici.
  const [programmeTermine, setProgrammeTermine] = useState(false);
  const startTimeRef = useRef<number>(Date.now());
  const [elapsedMin, setElapsedMin] = useState(0);
  const [logId, setLogId] = useState<string | null>(null);
  const [showAbandonModal, setShowAbandonModal] = useState(false);
  // Le chrono du bloc est arrivé au bout : c'est ce qui déclenche le signal
  // visuel. Sans ça le chrono s'arrêtait en silence et la cliente attendait.
  const [blocFini, setBlocFini] = useState(false);

  // Filet : si la cliente quitte la page sans terminer (retour arrière,
  // fermeture), on rend la main au téléphone plutôt que de laisser son écran
  // allumé indéfiniment.
  useEffect(() => releaseWakeLock, []);

  // Nouveau bloc = nouvelle ardoise pour le signal de fin.
  useEffect(() => { setBlocFini(false); }, [currentBlocIndex]);
  const marquerBlocFini = useCallback(() => setBlocFini(true), []);

  const allBlocs = seanceData.blocs ?? [];
  const currentBloc = allBlocs[currentBlocIndex];
  const isLastBloc = currentBlocIndex === allBlocs.length - 1;

  const toggleBloc = useCallback((i: number) => {
    setOpenBlocs((prev) => { const n = new Set(prev); n.has(i) ? n.delete(i) : n.add(i); return n; });
  }, []);

  async function finirSeance() {
    setFinishing(true);
    releaseWakeLock();
    playTransitionBeep();
    setElapsedMin(Math.round((Date.now() - startTimeRef.current) / 60000));
    try {
      const res = await fetch("/api/entrainement/terminer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId, gridKey }),
      });
      const data = await res.json().catch(() => ({}));
      // Ne jamais afficher « séance terminée » si le serveur n'a rien enregistré
      // (session expirée, coupure réseau) : la cliente croirait avoir validé.
      if (!res.ok || data.success !== true) throw new Error("enregistrement refusé");
      setErreurFin(false);
      if (typeof data.serie === "number") setSerieResult(data.serie);
      if (data.palierAtteint) setPalierAtteint(data.palierAtteint);
      if (data.programmeTermine) setProgrammeTermine(true);
      if (typeof data.logId === "string") setLogId(data.logId);
      setDone(true);
    } catch {
      setErreurFin(true);
    }
    setFinishing(false);
  }

  /* ---- Écran terminé ---- */
  if (done) {
    const totalExercices = (seanceData.blocs ?? []).reduce((acc, b) => {
      const exs = getBlocExs(b);
      return acc + exs.filter((e) => e.exercise !== null).length;
    }, 0);

    // L'écran de fin est le même pour une séance construite et pour une vidéo :
    // il vit dans components/FinDeSeance.
    return (
      <FinDeSeance
        titre={seanceName || seanceData.nom}
        elapsedMin={elapsedMin}
        totalExercices={totalExercices}
        serie={serieResult}
        palierAtteint={palierAtteint}
        programmeTermine={programmeTermine}
        logId={logId}
      />
    );
  }

  /* ---- Mode actif ---- */
  if (started && currentBloc) {
    const color = BLOC_COLORS[currentBloc.type] ?? "#B22222";
    const label = BLOC_LABELS[currentBloc.type] ?? currentBloc.type.toUpperCase();
    const emoji = BLOC_EMOJIS[currentBloc.type] ?? "💪";
    const blocExs = getBlocExs(currentBloc);

    return (
      <div style={{ backgroundColor: "#0D0D0D", minHeight: "100vh", paddingBottom: currentBlocIndex > 0 ? 170 : 120 }}>
        {videoUrl && <VideoModal url={videoUrl} onClose={() => setVideoUrl(null)} />}

        <style>{`
          @keyframes flashFinBloc { 0% { opacity: 0; } 22% { opacity: 0.42; } 100% { opacity: 0; } }
          @keyframes pulseFinBloc {
            0%, 100% { box-shadow: 0 0 0 0 rgba(74,222,128,0.6); }
            60% { box-shadow: 0 0 0 16px rgba(74,222,128,0); }
          }
        `}</style>

        {/* Flash de fin de bloc : le signal qu'on voit même téléphone posé au
            sol, à côté du son et de la vibration. Deux éclats, puis il s'efface. */}
        {blocFini && (
          <div style={{ position: "fixed", inset: 0, backgroundColor: "#4ADE80", opacity: 0, animation: "flashFinBloc 1s ease-out 2", pointerEvents: "none", zIndex: 150 }} />
        )}

        {/* Modal abandon */}
        {showAbandonModal && (
          <div style={{ position: "fixed", inset: 0, backgroundColor: "rgba(0,0,0,0.85)", zIndex: 300, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
            <div style={{ backgroundColor: "#111111", borderRadius: 18, padding: "28px 22px", width: "100%", maxWidth: 360, border: "1px solid #2a2a2a" }}>
              <p className="font-title" style={{ fontSize: "1.1rem", color: "#FFFFFF", letterSpacing: "0.04em", margin: "0 0 8px", textAlign: "center" }}>QUITTER LA SÉANCE ?</p>
              <p className="font-body" style={{ fontSize: "0.8rem", color: "#FFFFFF", textAlign: "center", margin: "0 0 24px", lineHeight: 1.5 }}>
                La séance ne sera pas validée si tu n&apos;arrives pas jusqu&apos;à la fin.
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <button
                  onClick={() => setShowAbandonModal(false)}
                  style={{ width: "100%", padding: "14px", backgroundColor: "#B22222", color: "#fff", border: "none", borderRadius: 12, fontSize: "0.9rem", fontWeight: 700, cursor: "pointer", letterSpacing: "0.04em" }}
                >
                  ▶ Continuer la séance
                </button>
                <button
                  onClick={() => router.push(`/entrainement?abandoned=${encodeURIComponent(`${assignmentId}:${gridKey}`)}`)}
                  style={{ width: "100%", padding: "14px", backgroundColor: "transparent", color: "#FFFFFF", border: "1px solid #2a2a2a", borderRadius: 12, fontSize: "0.85rem", fontWeight: 600, cursor: "pointer" }}
                >
                  ✕ Abandonner la séance
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Header + chrono global */}
        <div style={{ position: "sticky", top: 0, zIndex: 50, backgroundColor: "#0D0D0D", borderBottom: "1px solid #1a1a1a" }}>
          <div style={{ maxWidth: 480, margin: "0 auto", padding: "14px 16px", display: "flex", alignItems: "center", gap: 12 }}>
            <button onClick={() => setShowAbandonModal(true)} style={{ background: "none", border: "1px solid #2a2a2a", borderRadius: 9, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#FFFFFF", flexShrink: 0 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
            </button>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#B22222", letterSpacing: "0.08em", margin: "0 0 1px" }}>{nomProgramme.toUpperCase()}</p>
              <p className="font-title" style={{ fontSize: "1.05rem", color: "#FFFFFF", letterSpacing: "0.04em", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {(seanceName || seanceData.nom).toUpperCase()}
              </p>
            </div>
            <StopwatchHeader style={{ fontFamily: "monospace", fontSize: "1.1rem", fontWeight: 700, color: "#FFFFFF", flexShrink: 0, letterSpacing: "0.05em" }} />
          </div>
        </div>

        <div style={{ maxWidth: 480, margin: "0 auto", padding: "28px 16px 0" }}>
          {/* Titre du bloc */}
          <div style={{ marginBottom: 20, textAlign: "center" }}>
            <span style={{ fontSize: "2.8rem", display: "block", marginBottom: 8 }}>{emoji}</span>
            <h2 className="font-title" style={{ fontSize: "2rem", color: color, letterSpacing: "0.08em", margin: "0 0 4px" }}>{label}</h2>
            {currentBloc.nom && (
              <p className="font-body" style={{ fontSize: "0.88rem", color: "#FFFFFF", margin: 0 }}>{currentBloc.nom}</p>
            )}
            <p className="font-body" style={{ fontSize: "0.7rem", color: "#FFFFFF", margin: "6px 0 0", letterSpacing: "0.05em" }}>
              BLOC {currentBlocIndex + 1}/{allBlocs.length}
            </p>
          </div>

          {/* Timer selon format */}
          {/* La `key` est l'index du bloc : sans elle, React réutilisait le
              chrono du bloc précédent quand les deux avaient le même format
              (deux tabatas d'affilée) et le temps restait figé sur l'ancien. */}
          <div style={{ backgroundColor: "#111111", border: `1px solid ${blocFini ? "rgba(74,222,128,0.55)" : `${color}30`}`, borderRadius: 16, padding: "4px 0 16px", marginBottom: blocFini ? 12 : 20, transition: "border-color 0.3s" }}>
            {currentBloc.format === "classique" || !currentBloc.format ? (
              <StopwatchBloc key={currentBlocIndex} color={color} />
            ) : (
              <BlocTimer key={currentBlocIndex} bloc={currentBloc} onFini={marquerBlocFini} />
            )}
          </div>

          {/* Bandeau de fin de bloc */}
          {blocFini && (
            <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, backgroundColor: "rgba(74,222,128,0.12)", border: "1px solid rgba(74,222,128,0.5)", borderRadius: 12, padding: "12px 14px", marginBottom: 20 }}>
              <span style={{ fontSize: "1.1rem" }}>✅</span>
              <p className="font-body" style={{ fontSize: "0.82rem", fontWeight: 700, color: "#4ADE80", margin: 0, letterSpacing: "0.03em" }}>
                BLOC TERMINÉ {isLastBloc ? "— valide la séance" : "— passe au bloc suivant"}
              </p>
            </div>
          )}

          {/* Instructions */}
          {currentBloc.instructions && (
            <div className="font-body seance-instructions" style={{ fontSize: "0.82rem", color: "#FFFFFF", lineHeight: 1.6, marginBottom: 16, padding: "12px 14px", backgroundColor: "#111", borderRadius: 10, border: "1px solid #1a1a1a" }}
              onClick={(e) => ouvrirVideoDepuisTexte(e, setVideoUrl)}
              dangerouslySetInnerHTML={{ __html: currentBloc.instructions }} />
          )}

          {/* Exercices */}
          {blocExs.length > 0 && (
            <div style={{ marginBottom: 16 }}>
              <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#FFFFFF", letterSpacing: "0.1em", margin: "0 0 10px" }}>
                EXERCICES · {blocExs.length}
              </p>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {blocExs.map((ex) => (
                  <ExerciceCard
                    key={ex._key}
                    ex={ex}
                    done={false}
                    onVideoClick={ex.exercise?.video_url ? () => setVideoUrl(ex.exercise!.video_url!) : undefined}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Bouton bas */}
        <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, backgroundColor: "#0D0D0D", borderTop: "1px solid #1a1a1a", padding: "16px", paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))", zIndex: 50 }}>
          <div style={{ maxWidth: 480, margin: "0 auto" }}>
            {erreurFin && (<p role="alert" style={{ color: "#FF6B6B", fontSize: "0.85rem", textAlign: "center", margin: "0 0 10px" }}>Ta séance n'a pas été enregistrée (connexion coupée ou session expirée). Reste sur cet écran, vérifie ta connexion puis appuie de nouveau sur le bouton. Si ça persiste, reconnecte-toi.</p>)}
            {/* Retour en arrière : un appui de trop sur « Bloc suivant » ne doit
                pas obliger à quitter la séance. */}
            {currentBlocIndex > 0 && (
              <button
                onClick={() => { initAudio(); setCurrentBlocIndex((i) => Math.max(0, i - 1)); }}
                disabled={finishing}
                style={{ width: "100%", padding: "12px", marginBottom: 10, backgroundColor: "transparent", color: "#FFFFFF", border: "1px solid #3a3a3a", borderRadius: 14, fontSize: "0.85rem", fontWeight: 700, cursor: finishing ? "not-allowed" : "pointer", letterSpacing: "0.04em", opacity: finishing ? 0.5 : 1 }}
              >
                ← RETOUR AU BLOC {currentBlocIndex}
              </button>
            )}
            {isLastBloc ? (
              <button onClick={finirSeance} disabled={finishing} style={{ width: "100%", padding: "16px", backgroundColor: finishing ? "#333" : "#4ADE80", color: finishing ? "#FFFFFF" : "#000", border: "none", borderRadius: 14, fontSize: "1rem", fontWeight: 700, cursor: finishing ? "not-allowed" : "pointer", letterSpacing: "0.06em", animation: blocFini && !finishing ? "pulseFinBloc 1.5s ease-in-out infinite" : undefined }}>
                {finishing ? "Enregistrement…" : "✓ TERMINER LA SÉANCE"}
              </button>
            ) : (
              <button onClick={() => { playTransitionBeep(); setCurrentBlocIndex((i) => i + 1); }} style={{ width: "100%", padding: "16px", backgroundColor: blocFini ? "#4ADE80" : "#B22222", color: blocFini ? "#000" : "#fff", border: "none", borderRadius: 14, fontSize: "1rem", fontWeight: 700, cursor: "pointer", letterSpacing: "0.06em", transition: "background-color 0.3s", animation: blocFini ? "pulseFinBloc 1.5s ease-in-out infinite" : undefined }}>
                BLOC SUIVANT →
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  /* ---- Vue overview (avant démarrage) ---- */
  const totalExercices = allBlocs.reduce((sum, b) => sum + getBlocExs(b).length, 0);

  return (
    <div style={{ backgroundColor: "#0D0D0D", minHeight: "100vh", paddingBottom: 100 }}>
      {videoUrl && <VideoModal url={videoUrl} onClose={() => setVideoUrl(null)} />}

      {/* Header */}
      <div style={{ position: "sticky", top: 0, zIndex: 50, backgroundColor: "#0D0D0D", borderBottom: "1px solid #1a1a1a" }}>
        <div style={{ maxWidth: 480, margin: "0 auto", padding: "14px 16px", display: "flex", alignItems: "center", gap: 12 }}>
          <button onClick={() => router.back()} style={{ background: "none", border: "1px solid #2a2a2a", borderRadius: 9, width: 34, height: 34, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", color: "#FFFFFF", flexShrink: 0 }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#B22222", letterSpacing: "0.08em", margin: "0 0 1px" }}>{nomProgramme.toUpperCase()}</p>
            <p className="font-title" style={{ fontSize: "1.1rem", color: "#FFFFFF", letterSpacing: "0.04em", margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {(seanceName || seanceData.nom).toUpperCase()}
            </p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 480, margin: "0 auto", padding: "24px 16px 0" }}>

        {/* Infos séance */}
        <div style={{ display: "flex", gap: 8, marginBottom: 20, flexWrap: "wrap" }}>
          {seanceData.duree_estimee && (
            <span className="font-body" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#FFFFFF", backgroundColor: "#111", border: "1px solid #1a1a1a", padding: "5px 12px", borderRadius: 8 }}>⏱ {seanceData.duree_estimee} min</span>
          )}
          {seanceData.categorie && (
            <span className="font-body" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#FFFFFF", backgroundColor: "#111", border: "1px solid #1a1a1a", padding: "5px 12px", borderRadius: 8 }}>{seanceData.categorie}</span>
          )}
          {totalExercices > 0 && (
            <span className="font-body" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#FFFFFF", backgroundColor: "#111", border: "1px solid #1a1a1a", padding: "5px 12px", borderRadius: 8 }}>{totalExercices} exercice{totalExercices > 1 ? "s" : ""}</span>
          )}
          <span className="font-body" style={{ fontSize: "0.72rem", fontWeight: 700, color: "#FFFFFF", backgroundColor: "#111", border: "1px solid #1a1a1a", padding: "5px 12px", borderRadius: 8 }}>{allBlocs.length} bloc{allBlocs.length > 1 ? "s" : ""}</span>
        </div>

        {/* Note de séance */}
        {seanceData.note && (
          <div style={{ backgroundColor: "#111111", border: "1px solid #1a1a1a", borderRadius: 12, padding: "12px 16px", marginBottom: 20 }}>
            <p className="font-body" style={{ fontSize: "0.82rem", color: "#FFFFFF", lineHeight: 1.6, margin: 0 }}>{seanceData.note}</p>
          </div>
        )}

        {/* Blocs dépliables */}
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {allBlocs.map((bloc, i) => {
            const color = BLOC_COLORS[bloc.type] ?? "#B22222";
            const label = BLOC_LABELS[bloc.type] ?? bloc.type.toUpperCase();
            const emoji = BLOC_EMOJIS[bloc.type] ?? "💪";
            const isOpen = openBlocs.has(i);

            return (
              <div key={bloc._key} style={{ backgroundColor: "#111111", border: "1px solid #1a1a1a", borderRadius: 14, overflow: "hidden" }}>
                {/* Header accordion */}
                <button
                  onClick={() => toggleBloc(i)}
                  style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "none", border: "none", cursor: "pointer", textAlign: "left" }}
                >
                  <div style={{ width: 38, height: 38, borderRadius: 10, backgroundColor: `${color}20`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.1rem", flexShrink: 0 }}>
                    {emoji}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: color, letterSpacing: "0.08em", margin: "0 0 2px" }}>
                      {label} · {i + 1}/{allBlocs.length}
                    </p>
                    <p className="font-body" style={{ fontSize: "0.9rem", fontWeight: 700, color: "#FFFFFF", margin: 0 }}>{bloc.nom || label}</p>
                    {getBlocExs(bloc).length > 0 && (
                      <p className="font-body" style={{ fontSize: "0.7rem", color: "#FFFFFF", margin: "2px 0 0" }}>{getBlocExs(bloc).length} exercice{getBlocExs(bloc).length > 1 ? "s" : ""}</p>
                    )}
                  </div>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: isOpen ? "rotate(180deg)" : "none", transition: "transform 0.2s", flexShrink: 0 }}>
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>

                {/* Contenu déplié */}
                {isOpen && (
                  <div style={{ padding: "0 16px 16px" }}>
                    {bloc.instructions && (
                      <div className="font-body seance-instructions" style={{ fontSize: "0.82rem", color: "#FFFFFF", lineHeight: 1.6, marginBottom: 12, padding: "10px 12px", backgroundColor: "#0D0D0D", borderRadius: 10 }}
                        onClick={(e) => ouvrirVideoDepuisTexte(e, setVideoUrl)}
                        dangerouslySetInnerHTML={{ __html: bloc.instructions }} />
                    )}
                    {getBlocExs(bloc).length > 0 && (
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        {getBlocExs(bloc).map((ex) => (
                          <ExerciceCard
                            key={ex._key}
                            ex={ex}
                            done={false}
                            onVideoClick={ex.exercise?.video_url ? () => setVideoUrl(ex.exercise!.video_url!) : undefined}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bouton démarrer */}
      <div style={{ position: "fixed", bottom: 0, left: 0, right: 0, backgroundColor: "#0D0D0D", borderTop: "1px solid #1a1a1a", padding: "16px", paddingBottom: "calc(16px + env(safe-area-inset-bottom, 0px))", zIndex: 50 }}>
        <div style={{ maxWidth: 480, margin: "0 auto" }}>
          <button
            onClick={() => { initAudio(); requestWakeLock(); setCurrentBlocIndex(0); setStarted(true); signalerDemarrage(assignmentId, gridKey); }}
            style={{ width: "100%", padding: "16px", backgroundColor: "#B22222", color: "#fff", border: "none", borderRadius: 14, fontSize: "1rem", fontWeight: 700, cursor: "pointer", letterSpacing: "0.06em" }}
          >
            ▶ DÉMARRER LA SÉANCE
          </button>
        </div>
      </div>
    </div>
  );
}
