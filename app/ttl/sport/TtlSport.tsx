"use client";

import { useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";
import type { TtlProgramme, TtlProgrammeVideo, TtlSeanceProgress } from "@/lib/ttl";
import { TtlRowCard } from "@/components/TtlUI";
import TtlVideoModal from "@/components/TtlVideoModal";
import TtlCelebration from "@/components/TtlCelebration";

interface Props {
  /** Tous les programmes débloqués par l'avancement dans l'abonnement (mois écoulé <= mois actuel). */
  unlocked: TtlProgramme[];
  /** Programmes pas encore débloqués (mois à venir). */
  locked: TtlProgramme[];
  programmeDuMoisId: string | null;
  /** Programme que la cliente suit dans ses semaines au chargement (programme actif, ou programme du mois à défaut). */
  initialActiveId: string | null;
  seancesProgress: TtlSeanceProgress[];
}

const SEMAINES = [1, 2, 3, 4];

function progressKey(videoId: string, semaine: number) {
  return `${videoId}:${semaine}`;
}

export default function TtlSport({ unlocked, locked, programmeDuMoisId, initialActiveId, seancesProgress }: Props) {
  // On arrive toujours sur la semaine 1, quelle que soit la date : l'avancement
  // se lit sur le contour vert des semaines, pas sur un saut automatique.
  const [semaine, setSemaine] = useState(1);
  const [activeId, setActiveId] = useState(initialActiveId);
  const [startingId, setStartingId] = useState<string | null>(null);
  const [validated, setValidated] = useState(() => new Set(seancesProgress.map((p) => progressKey(p.video_id, p.semaine))));
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [celebration, setCelebration] = useState<string | null>(null);
  const [openMonth, setOpenMonth] = useState<string | null>(null);
  const [openSeanceVideo, setOpenSeanceVideo] = useState<TtlProgrammeVideo | null>(null);

  const programmeDuMois = unlocked.find((p) => p.id === programmeDuMoisId) ?? null;
  const active = unlocked.find((p) => p.id === activeId) ?? programmeDuMois;
  // Tout ce qui est débloqué et pas actuellement suivi : les programmes "à la carte" à démarrer.
  const alaCarte = unlocked.filter((p) => p.id !== active?.id);

  function isSemaineValidee(programme: TtlProgramme, s: number) {
    return programme.videos.length > 0 && programme.videos.every((v) => validated.has(progressKey(v.id, s)));
  }

  async function handleStart(programmeId: string) {
    setStartingId(programmeId);
    try {
      const res = await fetch("/api/ttl/programme-actif", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ programmeId }),
      });
      if (res.ok) {
        setActiveId(programmeId);
        setSemaine(1);
        setOpenMonth(null);
      }
    } finally {
      setStartingId(null);
    }
  }

  async function handleValidate(videoId: string) {
    const key = progressKey(videoId, semaine);
    setPendingKey(key);
    try {
      const res = await fetch("/api/ttl/seances/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, semaine }),
      });
      if (res.ok) {
        setValidated((prev) => new Set(prev).add(key));
        setCelebration("Séance validée !");
      }
    } finally {
      setPendingKey(null);
    }
  }

  async function handleRestart(videoId: string) {
    const key = progressKey(videoId, semaine);
    setPendingKey(key);
    try {
      const res = await fetch("/api/ttl/seances/validate", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ videoId, semaine }),
      });
      if (res.ok) setValidated((prev) => { const next = new Set(prev); next.delete(key); return next; });
    } finally {
      setPendingKey(null);
    }
  }

  return (
    <div style={{ padding: "20px 20px 100px" }}>
      {programmeDuMois?.cover_url && (
        <div
          style={{
            position: "relative", width: "100%", height: 156, borderRadius: 18, overflow: "hidden", marginBottom: 16,
            backgroundImage: `url(${programmeDuMois.cover_url})`, backgroundSize: "cover", backgroundPosition: "center",
          }}
        >
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(0,0,0,0.05) 30%, rgba(0,0,0,0.8) 100%)" }} />
          <div style={{ position: "absolute", left: 16, right: 16, bottom: 14 }}>
            <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 10, fontWeight: 700, letterSpacing: "1.5px", margin: "0 0 4px" }}>
              PROGRAMME DU MOIS
            </p>
            <p className="font-body" style={{ color: "#fff", fontSize: 19, fontWeight: 700, margin: 0, lineHeight: 1.2, textShadow: "0 1px 6px rgba(0,0,0,0.6)" }}>
              {programmeDuMois.titre || "Programme"}
            </p>
          </div>
        </div>
      )}
      {programmeDuMois && !programmeDuMois.cover_url && (
        <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 11, fontWeight: 700, letterSpacing: "1px", margin: "0 0 10px" }}>
          PROGRAMME DU MOIS · {(programmeDuMois.titre || "Programme").toUpperCase()}
        </p>
      )}

      {active && active.id !== programmeDuMois?.id && (
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: "0 0 14px" }}>
          Tu suis actuellement <span style={{ color: "#fff", fontWeight: 600 }}>{active.titre || "un autre programme"}</span>.
        </p>
      )}

      {active?.description && (
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13, lineHeight: 1.4, margin: "0 0 16px" }}>
          {active.description}
        </p>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16, overflowX: "auto", paddingBottom: 4 }}>
        {SEMAINES.map((s) => {
          const isActive = semaine === s;
          const isDone = active ? isSemaineValidee(active, s) : false;
          return (
            <button
              key={s}
              onClick={() => setSemaine(s)}
              className="font-body"
              style={{
                background: isActive ? ttlColors.red : ttlColors.card,
                border: `2px solid ${isActive ? ttlColors.red : isDone ? ttlColors.green : ttlColors.cardBorder}`,
                color: isActive ? "#fff" : isDone ? ttlColors.green : ttlColors.muted,
                fontSize: 12,
                fontWeight: isActive || isDone ? 700 : 400,
                padding: "7px 14px",
                borderRadius: 20,
                whiteSpace: "nowrap",
                flexShrink: 0,
                cursor: "pointer",
              }}
            >
              {isDone ? "✓ " : ""}Semaine {s}
            </button>
          );
        })}
      </div>

      {active ? (
        <>
          {active.videos.map((v) => {
            const key = progressKey(v.id, semaine);
            return (
              <TtlSeanceCard
                key={v.id}
                video={v}
                isValidated={validated.has(key)}
                isPending={pendingKey === key}
                onOpen={() => setOpenSeanceVideo(v)}
                onValidate={() => handleValidate(v.id)}
                onRestart={() => handleRestart(v.id)}
              />
            );
          })}
          {active.videos.length === 0 && (
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13 }}>Vidéos à venir.</p>
          )}
        </>
      ) : (
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13 }}>Aucun programme disponible pour l&apos;instant.</p>
      )}

      {alaCarte.length > 0 && (
        <>
          <p className="font-body" style={{ color: "#fff", fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", margin: "22px 0 10px" }}>PROGRAMMES À LA CARTE</p>
          {alaCarte.map((p) => {
            const isOpen = openMonth === p.id;
            return (
              <div key={p.id} style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, overflow: "hidden", marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 14px" }}>
                  <button
                    onClick={() => setOpenMonth(isOpen ? null : p.id)}
                    className="font-body"
                    style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 2, background: "none", border: "none", cursor: "pointer", color: "#fff", textAlign: "left" }}
                  >
                    <span style={{ fontSize: 13, fontWeight: 600 }}>{p.titre || "Programme"}</span>
                    {p.description && (
                      <span style={{ fontSize: 11, color: ttlColors.muted, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
                        {p.description}
                      </span>
                    )}
                  </button>
                  <button
                    onClick={() => handleStart(p.id)}
                    disabled={startingId === p.id}
                    className="font-body"
                    style={{ padding: "8px 12px", background: ttlColors.red, border: "none", borderRadius: 10, color: "#fff", fontSize: 12, fontWeight: 700, cursor: startingId === p.id ? "not-allowed" : "pointer", whiteSpace: "nowrap", flexShrink: 0 }}
                  >
                    {startingId === p.id ? "..." : "Démarrer"}
                  </button>
                  <button
                    onClick={() => setOpenMonth(isOpen ? null : p.id)}
                    style={{ background: "none", border: "none", color: ttlColors.muted, fontSize: 12, cursor: "pointer", padding: 4, flexShrink: 0 }}
                  >
                    {isOpen ? "▲" : "▼"}
                  </button>
                </div>
                {isOpen && (
                  <div style={{ padding: "0 12px 12px" }}>
                    {p.videos.map((v) => (
                      <TtlVideoCard key={v.id} video={v} onClick={() => setOpenSeanceVideo(v)} />
                    ))}
                    {p.videos.length === 0 && <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12 }}>Aucune vidéo.</p>}
                  </div>
                )}
              </div>
            );
          })}
        </>
      )}

      {locked.length > 0 && (
        <>
          <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13, fontWeight: 700, letterSpacing: "0.05em", margin: "22px 0 10px" }}>À VENIR</p>
          {locked.map((p) => (
            <TtlRowCard
              key={p.id}
              thumbEmoji="🔒"
              thumbVariant="module"
              title={p.titre || "Programme"}
              subtitle="Se débloque avec ton avancement"
              locked
            />
          ))}
        </>
      )}

      {openSeanceVideo && (
        <TtlVideoModal
          titre={openSeanceVideo.titre}
          lien_youtube={openSeanceVideo.lien_youtube}
          description={openSeanceVideo.description}
          materiel={openSeanceVideo.materiel}
          autoplay
          onClose={() => setOpenSeanceVideo(null)}
        />
      )}

      {celebration && (
        <TtlCelebration message={celebration} emoji="🔥" onDone={() => setCelebration(null)} />
      )}
    </div>
  );
}

function TtlVideoCard({ video, onClick }: { video: TtlProgrammeVideo; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      style={{ display: "block", width: "100%", textAlign: "left", padding: 0, background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, overflow: "hidden", marginBottom: 12, cursor: "pointer" }}
    >
      <div style={{
        height: 140, position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
        background: video.cover_url ? undefined : "linear-gradient(135deg,#B22222,#3a0a0a)",
        backgroundImage: video.cover_url ? `url(${video.cover_url})` : undefined, backgroundSize: "cover", backgroundPosition: "center",
      }}>
        <div style={{ width: 46, height: 46, background: "rgba(255,255,255,0.92)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: ttlColors.red }}>
          ▶
        </div>
      </div>
      <div style={{ padding: "12px 14px" }}>
        <p className="font-body" style={{ color: "#fff", fontSize: 15, fontWeight: 600, margin: "0 0 4px" }}>{video.titre}</p>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: 0 }}>
          {video.materiel.length ? video.materiel.join(", ") : "Aucun matériel"}
        </p>
      </div>
    </button>
  );
}

interface TtlSeanceCardProps {
  video: TtlProgrammeVideo;
  isValidated: boolean;
  isPending: boolean;
  onOpen: () => void;
  onValidate: () => void;
  onRestart: () => void;
}

function TtlSeanceCard({ video, isValidated, isPending, onOpen, onValidate, onRestart }: TtlSeanceCardProps) {
  return (
    <div
      style={{
        background: ttlColors.card,
        border: `2px solid ${isValidated ? ttlColors.green : ttlColors.cardBorder}`,
        borderRadius: 16,
        overflow: "hidden",
        marginBottom: 12,
      }}
    >
      <button
        onClick={onOpen}
        style={{ display: "block", width: "100%", textAlign: "left", padding: 0, background: "none", border: "none", cursor: "pointer" }}
      >
        <div style={{
          height: 140, position: "relative", display: "flex", alignItems: "center", justifyContent: "center",
          background: video.cover_url ? undefined : "linear-gradient(135deg,#B22222,#3a0a0a)",
          backgroundImage: video.cover_url ? `url(${video.cover_url})` : undefined, backgroundSize: "cover", backgroundPosition: "center",
        }}>
          <div style={{ width: 46, height: 46, background: "rgba(255,255,255,0.92)", borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, color: ttlColors.red }}>
            ▶
          </div>
        </div>
        <div style={{ padding: "12px 14px 8px" }}>
          <p className="font-body" style={{ color: "#fff", fontSize: 15, fontWeight: 600, margin: "0 0 4px" }}>{video.titre}</p>
          <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: 0 }}>
            {video.materiel.length ? video.materiel.join(", ") : "Aucun matériel"}
          </p>
        </div>
      </button>

      <div style={{ padding: "0 14px 14px" }}>
        {isValidated ? (
          <div style={{ display: "flex", gap: 8 }}>
            <div
              className="font-body"
              style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "10px 0", background: "rgba(74,222,128,0.12)", border: `1px solid ${ttlColors.green}`, borderRadius: 12, color: ttlColors.green, fontSize: 13, fontWeight: 700 }}
            >
              ✓ Séance validée
            </div>
            <button
              onClick={onRestart}
              disabled={isPending}
              className="font-body"
              style={{ padding: "10px 14px", background: "none", border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 12, color: ttlColors.muted, fontSize: 13, fontWeight: 600, cursor: isPending ? "not-allowed" : "pointer" }}
            >
              {isPending ? "..." : "Redémarrer"}
            </button>
          </div>
        ) : (
          <button
            onClick={onValidate}
            disabled={isPending}
            className="font-body"
            style={{ width: "100%", padding: "12px 0", background: isPending ? ttlColors.cardBorder : ttlColors.red, border: "none", borderRadius: 12, color: "#fff", fontSize: 13, fontWeight: 700, cursor: isPending ? "not-allowed" : "pointer" }}
          >
            {isPending ? "..." : "✓ Valider la séance"}
          </button>
        )}
      </div>
    </div>
  );
}
