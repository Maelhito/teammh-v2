import { createClient } from "@supabase/supabase-js";
import fs from "fs";
const env = Object.fromEntries(fs.readFileSync("/Users/maellafont--ducousso/teammj-v2/.env.local","utf8").split("\n")
  .filter(l=>l.includes("=")&&!l.startsWith("#")).map(l=>{const i=l.indexOf("=");return [l.slice(0,i).trim(), l.slice(i+1).trim().replace(/^["']|["']$/g,"")]}));
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);
const { data: profs } = await db.from("user_profiles").select("user_id, prenom, nom, role, acces_app, date_demarrage");
const cl = profs.filter(p=>(p.role??"cliente")==="cliente");
const { data: asg } = await db.from("client_programmes").select("user_id");
const { data: mes } = await db.from("mesures").select("user_id");
const { data: logs } = await db.from("seances_log").select("user_id");
const { data:{users} } = await db.auth.admin.listUsers({ perPage: 500 });
const seen = Object.fromEntries(users.map(u=>[u.id, u.last_sign_in_at]));

const has = (arr) => new Set(arr.map(x=>x.user_id));
const A=has(asg), M=has(mes), L=has(logs);
console.log("Sur", cl.length, "clientes :");
console.log("  avec au moins un programme assigne :", cl.filter(c=>A.has(c.user_id)).length);
console.log("  avec au moins une mesure           :", cl.filter(c=>M.has(c.user_id)).length);
console.log("  avec au moins une seance validee   :", cl.filter(c=>L.has(c.user_id)).length);
console.log("  ne s'etant JAMAIS connectee        :", cl.filter(c=>!seen[c.user_id]).length);
const j = (d)=> d ? Math.round((Date.now()-new Date(d))/86400000) : null;
const connectees = cl.filter(c=>seen[c.user_id]);
console.log("  derniere connexion > 30 jours      :", connectees.filter(c=>j(seen[c.user_id])>30).length);
console.log("\n  clientes actives (acces ok) SANS programme :",
  cl.filter(c=>c.acces_app!==false && !A.has(c.user_id)).length);
