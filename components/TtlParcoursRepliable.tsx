"use client";

import { useEffect, useState } from "react";
import TtlEnTeteRepliable from "@/components/TtlEnTeteRepliable";

const CLE = "ttl-parcours-ouvert";

/**
 * « Mon parcours » de l'accueil TTL. Une fois le parcours fini à 100 % (et sans
 * nouveau module à faire), il se replie pour remonter le reste de l'accueil ; le
 * bouton tout à droite, après le compteur, l'ouvre ou le referme. Le choix de
 * la cliente est gardé sur son téléphone.
 */
export default function TtlParcoursRepliable({ termine, count, children }: { termine: boolean; count: string; children: React.ReactNode }) {
  const [ouvert, setOuvert] = useState(!termine);

  useEffect(() => {
    if (!termine) { setOuvert(true); return; }
    setOuvert(localStorage.getItem(CLE) === "1");
  }, [termine]);

  function basculer() {
    setOuvert((o) => {
      localStorage.setItem(CLE, o ? "0" : "1");
      return !o;
    });
  }

  return (
    <div id="parcours" style={{ scrollMarginTop: 20, marginBottom: 22 }}>
      <TtlEnTeteRepliable titre="Mon parcours" compteur={count} ouvert={ouvert} onBasculer={termine ? basculer : undefined} />
      {ouvert && children}
    </div>
  );
}
