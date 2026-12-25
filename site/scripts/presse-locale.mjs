// Prépare, pour un mois, un message par département à envoyer à la presse locale : rappels
// qui visent des magasins du département, comparaison avec le même mois de l'année d'avant,
// rappel local le plus récent, produits rappelés fabriqués dans le département, affaires.
// Les chiffres sont ceux du bilan du mois (/bilan/AAAA/MM) et des pages département.
//
// Usage (depuis site/) : node scripts/presse-locale.mjs 2026-11 [--sortie <dossier>] [--min 2]
//   --sortie : dossier des messages (par défaut ../documents-projet/presse/AAAA-MM, non versionné)
//   --min    : nombre minimal de rappels locaux pour écrire un message (par défaut 2 ; un
//              département qui a des produits fabriqués sur place a toujours son message)
//
// Rien n'est envoyé : le script écrit des fichiers Markdown à relire, plus un index trié.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");

const { lignes } = await import("../src/lib/db.ts");
const { affaires, risqueDansPhrase } = await import("../src/lib/affaires.ts");
const { accentuer, dictionnaireAccents } = await import("../src/lib/accents.ts");
const { dateLongue, libelleProduit, nombre, nomEtablissement, nomMarque, urlFiche } = await import("../src/lib/format.ts");

const args = process.argv.slice(2);
const mois = args.find((a) => /^\d{4}-(0[1-9]|1[0-2])$/.test(a));
if (!mois) {
  console.error("Usage : node scripts/presse-locale.mjs AAAA-MM [--sortie <dossier>] [--min 2]");
  process.exit(1);
}
const option = (nom, defaut) => {
  const i = args.indexOf(nom);
  return i >= 0 && args[i + 1] ? args[i + 1] : defaut;
};
const sortie = option("--sortie", join("..", "documents-projet", "presse", mois));
const minimum = Number(option("--min", "2"));
const SITE = "https://rappelle.fr";

const [annee, m] = mois.split("-").map(Number);
const pad = (n) => String(n).padStart(2, "0");
const fin = (a, mm) => (mm === 12 ? `${a + 1}-01-01` : `${a}-${pad(mm + 1)}-01`);
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const nomMois = `${MOIS[m - 1]} ${annee}`;
const nomMoisAvant = `${MOIS[m - 1]} ${annee - 1}`;
const pluriel = (n, un, plusieurs) => `${nombre(n)} ${n > 1 ? plusieurs : un}`;
const DANS = `f.presente_dans_source
  AND f.date_publication >= ($1::date)::timestamp AT TIME ZONE 'Europe/Paris'
  AND f.date_publication < ($2::date)::timestamp AT TIME ZONE 'Europe/Paris'`;
// Rappel local : vendu dans quelques départements ou magasins, ni partout en France, ni dans toute une région.
const LOCAL = `NOT f.vente_france_entiere AND f.regions_vente IS NULL AND NOT fd.par_region`;
const DEP_AGREMENT = `CASE WHEN a LIKE '97%' THEN left(a, 3) ELSE left(a, 2) END`;

const bornes = [`${mois}-01`, fin(annee, m)];
const bornesAvant = [`${annee - 1}-${pad(m)}-01`, fin(annee - 1, m)];

const [departements, locaux, locauxAvant, nationaux, fabriques, listeAffaires] = await Promise.all([
  lignes(`SELECT code, nom, slug FROM departement ORDER BY (code ~ '^9[78]'), code`),
  lignes(
    `SELECT fd.departement_code AS dep, f.numero_fiche AS numero, f.libelle, m.nom AS marque, f.marque_texte AS "marqueTexte",
            f.date_publication AS date,
            (SELECT r.libelle FROM fiche_risque fr JOIN risque r ON r.id = fr.risque_id
             WHERE fr.fiche_id = f.id AND r.slug <> 'autre-risque' ORDER BY r.id LIMIT 1) AS risque,
            coalesce((SELECT array_agg(e.nom ORDER BY e.nom) FROM fiche_enseigne fe JOIN enseigne e ON e.id = fe.enseigne_id
                      WHERE fe.fiche_id = f.id AND e.type = 'enseigne'), '{}') AS enseignes
     FROM fiche f JOIN fiche_departement fd ON fd.fiche_id = f.id LEFT JOIN marque m ON m.id = f.marque_id
     WHERE ${DANS} AND ${LOCAL}
     ORDER BY f.date_publication DESC`,
    bornes,
  ),
  lignes(
    `SELECT fd.departement_code AS dep, count(DISTINCT f.id)::int AS n
     FROM fiche f JOIN fiche_departement fd ON fd.fiche_id = f.id WHERE ${DANS} AND ${LOCAL} GROUP BY 1`,
    bornesAvant,
  ),
  lignes(`SELECT count(*)::int AS n FROM fiche f WHERE ${DANS} AND f.vente_france_entiere`, bornes),
  lignes(
    `SELECT ${DEP_AGREMENT} AS dep, a AS agrement, e.nom, coalesce(e.commune_nom, c.nom) AS commune, count(DISTINCT f.id)::int AS n
     FROM fiche f CROSS JOIN unnest(f.agrements) a LEFT JOIN etablissement e ON e.agrement = a LEFT JOIN commune c ON c.code = left(a, 5)
     WHERE ${DANS} GROUP BY 1, 2, 3, 4 ORDER BY 5 DESC`,
    bornes,
  ),
  affaires(),
]);

const nbNationaux = nationaux[0]?.n ?? 0;
const dico = await dictionnaireAccents();
const avantParDep = new Map(locauxAvant.map((x) => [x.dep, x.n]));
const debutMois = `${mois}-01`;
const finMois = bornes[1];
const index = [];
mkdirSync(sortie, { recursive: true });

for (const d of departements) {
  // Une fiche peut citer un département deux fois (ville et département) : on compte les fiches.
  const parNumero = new Map(locaux.filter((x) => x.dep === d.code).map((x) => [x.numero, x]));
  const siens = [...parNumero.values()];
  const fab = fabriques.filter((x) => x.dep === d.code);
  if (siens.length < minimum && fab.length === 0) continue;

  const avant = avantParDep.get(d.code) ?? 0;
  const nomCode = `${d.nom} (${d.code})`;
  const dernier = siens[0];
  const lignesTexte = [];

  const comparaison = avant > 0 ? `, contre ${nombre(avant)} en ${nomMoisAvant}` : "";
  lignesTexte.push(
    siens.length > 0
      ? `En ${nomMois}, ${pluriel(siens.length, "rappel de produit publié sur RappelConso visait", "rappels de produits publiés sur RappelConso visaient")} spécifiquement des magasins du département ${nomCode}${comparaison}. S'y ajoutent ${nombre(nbNationaux)} rappels de produits vendus partout en France.`
      : `En ${nomMois}, aucun rappel publié sur RappelConso ne visait spécifiquement des magasins du département ${nomCode}, mais des produits fabriqués dans le département ont été rappelés.`,
  );
  if (dernier) {
    const marque = nomMarque(dernier.marque, dernier.marqueTexte);
    const marqueConnue = marque !== "Sans marque" && marque !== "Marque non précisée" ? ` (${marque})` : "";
    const enseignes = dernier.enseignes.length ? `, vendu chez ${dernier.enseignes.slice(0, 3).join(", ")}` : "";
    const risque = dernier.risque ? `, pour un risque ${/^[aeiouyhéèêî]/i.test(dernier.risque) ? "d'" : "de "}${risqueDansPhrase(dernier.risque)}` : "";
    lignesTexte.push(`Le plus récent, publié le ${dateLongue(dernier.date)}, concernait « ${libelleProduit(accentuer(dernier.libelle, dico))} »${marqueConnue}${enseignes}${risque} : ${SITE}${urlFiche(dernier.numero)}`);
  }
  if (fab.length > 0) {
    const total = fab.reduce((t, x) => t + x.n, 0);
    const ateliers = fab.slice(0, 3).map((x) => `${x.nom ? nomEtablissement(x.nom) : "un établissement agréé"}${x.commune ? ` à ${x.commune}` : ""} (${nombre(x.n)})`);
    lignesTexte.push(`${pluriel(total, "produit rappelé ce mois-ci avait été préparé ou conditionné", "produits rappelés ce mois-ci avaient été préparés ou conditionnés")} dans le département, d'après la marque de salubrité : ${ateliers.join(", ")}${fab.length > 3 ? "…" : ""}.`);
    // Affaire en cours ce mois-ci pour un établissement du département.
    const agrements = new Set(fab.map((x) => x.agrement));
    const affaire = listeAffaires.find((a) => agrements.has(a.agrement) && a.fin >= debutMois && a.debut < finMois);
    if (affaire) lignesTexte.push(`Le détail de cette série de rappels (${nombre(affaire.n)} fiches) : ${SITE}/affaires/${affaire.slug}`);
  }

  const objet = siens.length > 0
    ? `Rappels de produits en ${nomMois} – ${nomCode} : ${pluriel(siens.length, "rappel vise", "rappels visent")} des magasins du département`
    : `Rappels de produits en ${nomMois} – ${nomCode} : des produits fabriqués dans le département rappelés`;
  const texte = `# ${nomCode} — ${nomMois}

À relire avant envoi. Chiffres : ${SITE}/bilan/${annee}/${pad(m)} et ${SITE}/departements/${d.slug}

**Objet :** ${objet}

Bonjour,

${lignesTexte.join("\n\n")}

La liste des rappels en cours dans le département, mise à jour chaque jour : ${SITE}/departements/${d.slug}
Le bilan du mois pour toute la France : ${SITE}/bilan/${annee}/${pad(m)}

Chiffres libres de reprise en citant « Rappelle, d'après RappelConso (DGCCRF) ». Rappelle est un site indépendant,
sans lien avec l'administration ; la fiche officielle fait foi.

Bien cordialement,
[signature] — contact@rappelle.fr — ${SITE}
`;
  const nomFichier = `${d.code}-${d.slug.replace(/^[0-9ab]+-/i, "")}.md`;
  writeFileSync(join(sortie, nomFichier), texte);
  index.push({ d, n: siens.length, avant, fab: fab.reduce((t, x) => t + x.n, 0), nomFichier });
}

index.sort((a, b) => b.n + b.fab - (a.n + a.fab) || a.d.code.localeCompare(b.d.code));
const priorite = (x) => x.n >= 3 || x.fab >= 3;
writeFileSync(
  join(sortie, "00-index.md"),
  `# Presse locale — ${nomMois}

Généré le ${dateLongue(new Date())} par \`node scripts/presse-locale.mjs ${mois}\`. Rien n'a été envoyé.
${nombre(index.length)} départements ont un message (au moins ${minimum} rappels locaux, ou des produits fabriqués sur place).
Rappels nationaux du mois : ${nombre(nbNationaux)}.

En priorité : au moins 3 rappels locaux ou 3 produits fabriqués dans le département.

| Département | Rappels locaux | ${nomMoisAvant} | Fabriqués sur place | Priorité | Message |
| --- | --- | --- | --- | --- | --- |
${index.map((x) => `| ${x.d.nom} (${x.d.code}) | ${x.n} | ${x.avant} | ${x.fab} | ${priorite(x) ? "oui" : ""} | [${x.nomFichier}](${x.nomFichier}) |`).join("\n")}
`,
);
console.log(`${index.length} messages écrits dans ${sortie} (index : 00-index.md).`);
process.exit(0);
