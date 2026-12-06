/**
 * Page affichée dans Claude par l'outil `afficher_courbes` (extension « MCP Apps »).
 *
 * Le dessin est la copie fidèle de `app/mesures/MesureChart.tsx` en thème clair
 * (portail coach) : même échelle calée sur la cliente, même courbe arrondie,
 * même halo, même chute totale écrite au bout. Si la courbe de l'app change,
 * reporter le changement ici.
 *
 * La page reçoit les mesures de Claude par postMessage (`ui/notifications/tool-result`),
 * elle ne fait aucun appel réseau.
 */
export const URI_VUE_COURBES = "ui://teammj/courbes-mesures";

export const VUE_COURBES_HTML = `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box}
html,body{margin:0;padding:0;background:transparent}
body{font-family:system-ui,-apple-system,sans-serif;color:#1a1a1a}
.deux{display:grid;grid-template-columns:1fr 1fr;gap:14px}
@media (max-width:600px){.deux{grid-template-columns:1fr;gap:10px}}
.nom{font-size:10px;font-weight:700;color:#aaa;letter-spacing:0.1em;text-transform:uppercase;margin:0 0 10px}
</style></head>
<body>
<p class="nom" id="nom"></p>
<div class="deux" id="carte"></div>
<script>
const CHAMPS=[{champ:"poids",label:"Poids",unite:"kg"},{champ:"tour_taille",label:"Tour de taille",unite:"cm"}];
const W=320,H=180,PAD_G=34,PAD_D=8,PAD_Y=9,TENSION=0.5;
const arr=n=>Math.round(n*10)/10;
const dCourt=iso=>new Date(iso+"T00:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const couleur=v=>v===null||v===0?"#888":v<0?"#10B981":"#F59E0B";
function bilan(v,u){if(v===0)return"stable depuis le début";const s=v<0?"perdu":"pris";const a=Math.abs(v)>1?"s":"";return Math.abs(v)+" "+u+" "+s+a+" depuis le début";}
const pasGrad=e=>e<=12?1:e<=24?2:5;
function traceLisse(p,haut,bas){const n=p.length;if(n<3)return p.map((q,i)=>(i===0?"M":"L")+" "+q.x+" "+q.y).join(" ");const b=v=>Math.min(bas,Math.max(haut,v));const av=[],ap=[];for(let i=0;i<n;i++){const q=p[i];if(i===0||i===n-1){av.push(q);ap.push(q);continue;}const pr=p[i-1],su=p[i+1];const d1=Math.hypot(q.x-pr.x,q.y-pr.y),d2=Math.hypot(su.x-q.x,su.y-q.y),t=d1+d2||1,dx=su.x-pr.x,dy=su.y-pr.y;av.push({x:q.x-TENSION*d1*dx/t,y:b(q.y-TENSION*d1*dy/t)});ap.push({x:q.x+TENSION*d2*dx/t,y:b(q.y+TENSION*d2*dy/t)});}let o="M "+p[0].x+" "+p[0].y;for(let i=0;i<n-1;i++)o+=" C "+ap[i].x+" "+ap[i].y+", "+av[i+1].x+" "+av[i+1].y+", "+p[i+1].x+" "+p[i+1].y;return o;}
let uidN=0;
function chart(points,unite,el){
  const c="#B22222",fondPoint="#FFFFFF",tf="#bbb",tF="#888";
  if(points.length<2){el.innerHTML='<div style="padding:28px 16px;text-align:center;color:'+tf+';font-size:0.8rem">'+(points.length===0?"Aucune donnée pour l'instant.":"Encore une mesure et ta courbe apparaît ici.")+'</div>';return;}
  const uid="u"+(++uidN);
  const vals=points.map(p=>p.valeur);let vMin=Math.min(...vals),vMax=Math.max(...vals);
  const pas=pasGrad(Math.ceil(vMax)-Math.floor(vMin));const min=Math.floor(vMin/pas)*pas;let max=Math.ceil(vMax/pas)*pas;if(max===min)max=min+pas;
  const x=i=>PAD_G+i*(W-PAD_G-PAD_D)/(points.length-1),y=v=>PAD_Y+(max-v)*(H-PAD_Y*2)/(max-min);
  const d=traceLisse(points.map((p,i)=>({x:x(i),y:y(p.valeur)})),PAD_Y,H-PAD_Y);
  const aire=d+" L "+x(points.length-1)+" "+(H-PAD_Y)+" L "+x(0)+" "+(H-PAD_Y)+" Z";
  const grille=[];for(let v=min;v<=max+1e-9;v+=pas)grille.push(Math.round(v*10)/10);
  const cg="rgba(0,0,0,0.09)";
  const last=points.length-1;
  const depart=points[0].valeur,chute=arr(points[last].valeur-depart),xFin=x(last),yDep=y(depart),yFin=y(points[last].valeur);
  const LE=75;const pad=points.map((p,i)=>({x:x(i),y:y(p.valeur)})).filter((p,i,t)=>p.x>=xFin-LE-10||(t[i+1]&&t[i+1].x>=xFin-LE-10));
  const hl=pad.every(p=>p.y>PAD_Y+26),bl=pad.every(p=>p.y<H-PAD_Y-26);const yE=hl?PAD_Y+16:bl?H-PAD_Y-8:null;const mc=chute!==0&&yE!=null;
  let s='<div style="position:relative"><svg viewBox="0 0 '+W+' '+H+'" style="width:100%;height:auto;display:block">'
   +'<defs><linearGradient id="grad-'+uid+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="'+c+'" stop-opacity="0.5"/><stop offset="100%" stop-color="'+c+'" stop-opacity="0.02"/></linearGradient>'
   +'<filter id="halo-'+uid+'" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="2.2"/></filter>'
   +'<clipPath id="rev-'+uid+'"><rect x="0" y="0" width="'+W+'" height="'+H+'"><animate attributeName="width" from="0" to="'+W+'" dur="1.3s" calcMode="spline" keySplines="0.4 0 0.2 1" keyTimes="0;1" fill="freeze"/></rect></clipPath></defs>';
  for(const v of grille)s+='<g><line x1="'+PAD_G+'" y1="'+y(v)+'" x2="'+(W-PAD_D)+'" y2="'+y(v)+'" stroke="'+cg+'" stroke-width="0.6"/><text x="'+(PAD_G-5)+'" y="'+(y(v)+2.5)+'" text-anchor="end" fill="'+tf+'" font-size="7.5" font-family="system-ui">'+v+' '+unite+'</text></g>';
  s+='<g clip-path="url(#rev-'+uid+')"><path d="'+aire+'" fill="url(#grad-'+uid+')"/><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="5" opacity="0.45" filter="url(#halo-'+uid+')"/><path d="'+d+'" fill="none" stroke="'+c+'" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></g>';
  if(mc)s+='<g opacity="0"><animate attributeName="opacity" from="0" to="1" begin="1.1s" dur="0.4s" fill="freeze"/><line x1="'+PAD_G+'" y1="'+yDep+'" x2="'+xFin+'" y2="'+yDep+'" stroke="'+c+'" stroke-width="0.8" stroke-dasharray="2 3" opacity="0.6"/><line x1="'+xFin+'" y1="'+yDep+'" x2="'+xFin+'" y2="'+yFin+'" stroke="'+c+'" stroke-width="1.4"/><text x="'+(xFin-7)+'" y="'+yE+'" text-anchor="end" fill="'+c+'" font-size="15" font-weight="800" font-family="system-ui">'+(chute>0?"+":"−")+Math.abs(chute)+' '+unite+'</text></g>';
  s+='<line class="rep" x1="0" y1="'+PAD_Y+'" x2="0" y2="'+(H-PAD_Y)+'" stroke="'+c+'" stroke-width="1" stroke-dasharray="3 3" opacity="0"/>';
  s+='<circle cx="'+xFin+'" cy="'+yFin+'" r="4" opacity="0" fill="none" stroke="'+c+'" stroke-width="1.5"><animate attributeName="r" values="4;11" dur="1.8s" begin="1.3s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.8s" begin="1.3s" repeatCount="indefinite"/></circle>';
  points.forEach((p,i)=>{s+='<circle class="pt" cx="'+x(i)+'" cy="'+y(p.valeur)+'" r="'+(i===last?4:2.5)+'" fill="'+(i===last?c:fondPoint)+'" stroke="'+c+'" stroke-width="1.5"/>';});
  points.forEach((p,i)=>{s+='<circle class="hit" data-i="'+i+'" cx="'+x(i)+'" cy="'+y(p.valeur)+'" r="12" fill="transparent" style="cursor:pointer"/>';});
  s+='</svg><div class="bulle" style="display:none;position:absolute;background:#1a1a1a;color:#fff;border-radius:7px;padding:5px 9px;font-size:0.68rem;font-family:system-ui;font-weight:700;white-space:nowrap;pointer-events:none;box-shadow:0 3px 10px rgba(0,0,0,0.22);z-index:2"></div></div>'
   +'<div style="display:flex;justify-content:space-between;margin-top:4px"><span style="font-size:0.65rem;color:'+tf+'">'+dCourt(points[0].date)+' · '+points[0].valeur+' '+unite+'</span><span style="font-size:0.65rem;color:'+tF+'">'+dCourt(points[last].date)+' · '+points[last].valeur+' '+unite+'</span></div>';
  el.innerHTML=s;
  const svg=el.querySelector("svg"),bulle=el.querySelector(".bulle"),rep=el.querySelector(".rep"),cs=el.querySelectorAll(".pt");let actif=null;
  function set(i){actif=i;cs.forEach((ci,k)=>{const on=k===i;ci.setAttribute("r",on?4.5:k===last?4:2.5);ci.setAttribute("fill",on||k===last?c:fondPoint);});
    if(i==null){bulle.style.display="none";rep.setAttribute("opacity","0");return;}
    const p=points[i],anc=x(i)/W*100;rep.setAttribute("x1",x(i));rep.setAttribute("x2",x(i));rep.setAttribute("opacity","0.45");
    bulle.innerHTML=p.valeur+" "+unite+'<span style="opacity:0.6;font-weight:400;margin-left:6px">'+dCourt(p.date)+"</span>";
    bulle.style.left=anc+"%";bulle.style.top=(y(p.valeur)/H*100)+"%";bulle.style.transform="translate(-"+anc+"%, calc(-100% - 10px))";bulle.style.display="block";}
  el.querySelectorAll(".hit").forEach(h=>{const i=+h.dataset.i;h.addEventListener("mouseenter",()=>set(i));h.addEventListener("click",()=>set(actif===i?null:i));});
  svg.addEventListener("mouseleave",()=>set(null));
}
function afficher(donnees){
  if(!donnees||!Array.isArray(donnees.mesures))return;
  document.getElementById("nom").textContent=donnees.nom||"";
  const carte=document.getElementById("carte");let h="";
  const series=CHAMPS.map(ch=>donnees.mesures.filter(m=>typeof m[ch.champ]==="number").map(m=>({date:m.date,valeur:m[ch.champ]})));
  CHAMPS.forEach((ch,k)=>{const p=series[k];const b=p.length>1?arr(p[p.length-1].valeur-p[0].valeur):null;
    h+='<div style="background:#fafafa;border-radius:10px;padding:12px 14px"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:8px;margin:0 0 8px"><p style="font-size:10px;font-weight:700;color:#888;letter-spacing:0.06em;text-transform:uppercase;margin:0">Évolution · '+ch.label+'</p>'+(b!=null?'<span style="font-size:11px;font-weight:700;color:'+couleur(b)+';white-space:nowrap">'+esc(bilan(b,ch.unite))+'</span>':"")+'</div><div id="g-'+ch.champ+'"></div></div>';});
  carte.innerHTML=h;
  CHAMPS.forEach((ch,k)=>chart(series[k],ch.unite,document.getElementById("g-"+ch.champ)));
  taille();
}
/* Dialogue avec Claude (protocole MCP Apps, JSON-RPC sur postMessage) */
let n=0;const attente={};
function requete(method,params){return new Promise(r=>{const id=++n;attente[id]=r;parent.postMessage({jsonrpc:"2.0",id,method,params},"*");});}
function notifier(method,params){parent.postMessage({jsonrpc:"2.0",method,params},"*");}
function taille(){notifier("ui/notifications/size-changed",{height:Math.ceil(document.documentElement.scrollHeight)});}
window.addEventListener("message",e=>{
  if(e.source!==parent)return;const m=e.data;if(!m||m.jsonrpc!=="2.0")return;
  if(m.id!=null&&!m.method){const r=attente[m.id];if(r){delete attente[m.id];r(m.result);}return;}
  if(m.method==="ui/notifications/tool-result"){afficher(m.params&&m.params.structuredContent);return;}
  if(m.id!=null&&m.method)parent.postMessage({jsonrpc:"2.0",id:m.id,result:{}},"*");
});
requete("ui/initialize",{protocolVersion:"2026-01-26",appInfo:{name:"teammj-courbes",version:"1.0.0"},appCapabilities:{}}).then(()=>{notifier("ui/notifications/initialized",{});taille();});
new ResizeObserver(taille).observe(document.body);
</script>
</body></html>`;
