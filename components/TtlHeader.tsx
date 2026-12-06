import Link from "next/link";
import AppHeader from "./AppHeader";
import { ttlColors } from "@/lib/ttl-theme";
import TtlStreakFlame from "./TtlStreakFlame";

interface HomeProps {
  variant: "home";
  firstName: string;
  offerLabel: string;
  streak?: number;
  freezes?: number;
  objectifEmoji?: string | null;
  objectifLabel?: string | null;
  /** Bouton en haut à droite du bandeau (🎄 cloche du bingo de décembre, éphémère). */
  right?: React.ReactNode;
}

interface PageProps {
  variant: "page";
  title: string;
  subtitle?: string;
  back?: boolean;
  backHref?: string;
  /** Petit écriteau à droite du titre (modèle de batch cooking de la cliente). */
  badge?: string;
}

type TtlHeaderProps = HomeProps | PageProps;

export default function TtlHeader(props: TtlHeaderProps) {
  return (
    <>
      {/* Même bandeau rouge et même logo que Time To Move */}
      <AppHeader
        logo={{ src: "/icons/ttl-512x512.png", alt: "Time To Live" }}
        back={props.variant === "page" && !!props.back}
        backHref={props.variant === "page" ? props.backHref ?? "/ttl" : undefined}
        right={
          props.variant === "page" ? (
            <Link href="/ttl/profil" style={{ color: "#fff", fontSize: 20, textDecoration: "none" }} aria-label="Profil">
              ⚙️
            </Link>
          ) : props.right
        }
      />

      <div style={{ padding: "48px 22px 6px" }}>
      {props.variant === "home" ? (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <p className="font-body" style={{ color: ttlColors.offWhite, fontSize: 13, opacity: 0.85, marginTop: 14, margin: "14px 0 0" }}>
              Bonjour, <b style={{ color: ttlColors.text, fontWeight: 700 }}>{props.firstName}</b>
            </p>
            {!!props.streak && (
              <div
                className="font-body"
                style={{ display: "flex", alignItems: "center", gap: 4, background: ttlColors.chip, border: `1px solid ${ttlColors.chipBorder}`, borderRadius: 20, padding: "4px 10px", marginTop: 14 }}
              >
                <TtlStreakFlame days={props.streak} />
                <span style={{ color: ttlColors.text, fontSize: 12, fontWeight: 700 }}>{props.streak} jour{props.streak > 1 ? "s" : ""}</span>
                {!!props.freezes && (
                  <span style={{ fontSize: 12, marginLeft: 2 }} title={`${props.freezes} gel${props.freezes > 1 ? "s" : ""} de streak`}>
                    ❄️{props.freezes > 1 ? `×${props.freezes}` : ""}
                  </span>
                )}
              </div>
            )}
          </div>
          <span
            className="font-body"
            style={{
              display: "inline-block",
              background: ttlColors.chip,
              border: `1px solid ${ttlColors.chipBorder}`,
              color: ttlColors.text,
              fontSize: 11,
              letterSpacing: "1.5px",
              padding: "4px 10px",
              borderRadius: 20,
              marginTop: 10,
              fontWeight: 700,
            }}
          >
            {props.offerLabel}
          </span>
          {!!props.objectifLabel && (
            <span
              className="font-body"
              style={{
                display: "inline-block",
                background: ttlColors.chip,
                border: `1px solid ${ttlColors.chipBorder}`,
                color: ttlColors.text,
                fontSize: 11,
                padding: "4px 10px",
                borderRadius: 20,
                marginTop: 10,
                marginLeft: 8,
                fontWeight: 700,
              }}
            >
              {props.objectifEmoji} {props.objectifLabel}
            </span>
          )}
        </>
      ) : (
        <>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginTop: 14 }}>
            <p className="font-body" style={{ color: ttlColors.text, fontSize: 15, fontWeight: 700, margin: 0 }}>{props.title}</p>
            {props.badge && (
              <span className="font-body" style={{ flexShrink: 0, background: ttlColors.chip, border: `1px solid ${ttlColors.red}`, color: ttlColors.text, fontSize: 12, fontWeight: 800, padding: "4px 10px", borderRadius: 20 }}>
                {props.badge}
              </span>
            )}
          </div>
          {props.subtitle && (
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, marginTop: 4 }}>{props.subtitle}</p>
          )}
        </>
      )}
      </div>
    </>
  );
}
