// Affichage du résultat d'un code-barres (scanner et saisie manuelle).
import { libelleProduit, nomMarque, urlFiche } from "../format.ts";
import { html, nomOff, type AlerteEurope, type ProduitOff, type RappelDuCode } from "./mes-produits.ts";

const date = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });

/** Liste des alertes européennes (Safety Gate) pour ce code. */
function europeHtml(alertes: AlerteEurope[]): string {
  return `<ul class="liste-v">${alertes
    .map((a) => {
      const titre = [a.produit, a.marque, a.nom].filter(Boolean).join(", ") || "Produit signalé";
      const meta = [a.risque, a.paysNotifiant ? `signalé par : ${a.paysNotifiant}` : null, a.publieLe ? date(a.publieLe) : null].filter(Boolean).join(", ");
      return `<li><b>${html(titre)}</b><span class="meta-v">${html(meta)}</span>${
        a.lien ? `<a class="btn-v" href="${html(a.lien)}" rel="external">Voir l'alerte européenne</a>` : ""
      }</li>`;
    })
    .join("")}</ul>
    <p class="source-v">Source : Safety Gate, système d'alerte de l'Union européenne pour les produits dangereux.</p>`;
}

/** HTML du verdict pour un code : rappel en cours, rappel clos, alerte européenne, ou rien de connu. */
export function verdictHtml(code: string, rappels: RappelDuCode[], europe: AlerteEurope[] = [], produits: ProduitOff[] = []): string {
  // Produit reconnu par Open Food Facts : la personne vérifie que le bon produit a été lu.
  const produit = produits.find((p) => p.nom);
  const identite = produit
    ? `<p class="produit-v"><b>${html(nomOff(produit))}</b><span class="source-v"> (Open Food Facts)</span></p>`
    : "";
  if (rappels.length === 0 && europe.length > 0) {
    return `
      <div class="verdict-code rappele">
        <p class="titre-v">Ce produit a été signalé dangereux en Europe</p>
        ${identite}
        <p class="code-v">${html(code)}</p>
        <p>Il ne fait pas l'objet d'un rappel publié en France, mais une autorité européenne l'a signalé.
        Lisez l'alerte : elle précise le risque et, souvent, les lots ou modèles concernés.</p>
        ${europeHtml(europe)}
      </div>`;
  }
  if (rappels.length === 0) {
    return `
      <div class="verdict-code rien">
        <p class="titre-v">Aucun rappel trouvé pour ce code-barres</p>
        ${identite}
        <p class="code-v">${html(code)}</p>
        <p>Cela ne garantit pas que le produit est sans risque : certains rappels ne donnent pas de code-barres
        (produits à la coupe, liste en PDF). En cas de doute, cherchez le nom du produit.</p>
      </div>`;
  }
  const enCours = rappels.some((r) => r.statut === "en_cours");
  const lignes = rappels
    .map((r) => {
      const precis = [
        // Ce que la personne doit comparer avec son emballage est surligné.
        r.lots.length > 0 ? `Lots concernés : ${r.lots.slice(0, 6).map((l) => `<mark class="surl">${html(l)}</mark>`).join(", ")}${r.lots.length > 6 ? "…" : ""}` : "",
        r.dates.length > 0 ? `Dates limites : ${r.dates.slice(0, 6).map((d) => `<mark class="surl">${html(d)}</mark>`).join(", ")}${r.dates.length > 6 ? "…" : ""}` : "",
      ].filter(Boolean);
      return `
        <li>
          <a href="${urlFiche(r.numero)}"><b>${html(libelleProduit(r.libelle))}</b></a>
          <span class="meta-v">${html(nomMarque(r.marque, r.marqueTexte))}, publié le ${date(r.publieLe)}${r.statut === "close" ? ", rappel clos" : ""}</span>
          ${precis.map((p) => `<span class="precis-v">${p}</span>`).join("")}
          <a class="btn-v" href="${urlFiche(r.numero)}">Suis-je concerné ? Que faire ?</a>
        </li>`;
    })
    .join("");
  return `
    <div class="verdict-code ${enCours ? "rappele" : "clos"}">
      <p class="titre-v">${enCours ? "Ce produit fait l'objet d'un rappel en cours" : "Ce produit a été rappelé par le passé"}</p>
      <p class="code-v">${html(code)}</p>
      <p>${
        enCours
          ? "Comparez le lot et la date surlignés avec votre emballage : seuls les produits listés sont concernés. La fiche les vérifie pour vous."
          : "Le rappel est terminé. S'il vous en reste un ancien exemplaire, la consigne de la fiche reste valable."
      }</p>
      <ul class="liste-v">${lignes}</ul>
      ${europe.length > 0 ? `<p class="titre-europe">Aussi signalé en Europe</p>${europeHtml(europe)}` : ""}
    </div>`;
}
