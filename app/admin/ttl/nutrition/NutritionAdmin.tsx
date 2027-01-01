"use client";

import { PageHeader } from "../TtlShared";
import AnnonceAdmin from "./AnnonceAdmin";
import PlansAdmin from "./PlansAdmin";
import RecettesAdmin from "./RecettesAdmin";
import StockageAdmin from "./StockageAdmin";

export default function NutritionAdmin() {
  return (
    <div>
      <PageHeader title="Nutrition Time To Live" subtitle="Plans alimentaires et recettes de l'onglet Alimentation" />
      <AnnonceAdmin />
      <PlansAdmin />
      <RecettesAdmin />
      <StockageAdmin />
    </div>
  );
}
