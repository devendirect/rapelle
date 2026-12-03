// Référentiels initiaux, curés à partir des valeurs réellement présentes dans
// le fichier source (relevé du 2026-08-01, 18 276 fiches).
//
// Les alias sont donnés sous leur forme normalisée (minuscules, espaces
// compactés), telle que produite par `normaliserValeur`.
//
// Ce qui n'est volontairement PAS ici part en file de triage : quelques
// fragments issus de découpages douteux côté source ("porc", "sanglier",
// "(ex : trichinella)") représentant moins de 0,1 % des occurrences. C'est le
// comportement attendu — le triage existe pour ça.

export interface DefinitionRisque {
  libelle: string;
  slug: string;
  famille: string;
  alias: readonly string[];
}

// 74 valeurs brutes distinctes après tokenisation ; celles listées ici
// couvrent ~99 % des occurrences.
export const RISQUES: readonly DefinitionRisque[] = [
  // -- Contaminants microbiologiques
  {
    libelle: "Listeria",
    slug: "listeria-monocytogenes",
    famille: "microbiologique",
    alias: ["listeria monocytogenes (agent responsable de la listériose)"],
  },
  {
    libelle: "Salmonelle",
    slug: "salmonella",
    famille: "microbiologique",
    alias: ["salmonella spp (agent responsable de la salmonellose)"],
  },
  {
    libelle: "E. coli",
    slug: "escherichia-coli",
    famille: "microbiologique",
    alias: ["escherichia coli shiga toxinogène (stec)", "escherichia coli"],
  },
  {
    libelle: "Botulisme",
    slug: "clostridium-botulinum",
    famille: "microbiologique",
    alias: ["clostridium botulinum (agent responsable du botulisme)"],
  },
  {
    libelle: "Clostridium perfringens",
    slug: "clostridium-perfringens",
    famille: "microbiologique",
    alias: ["clostridium perfringens"],
  },
  {
    libelle: "Staphylocoque doré",
    slug: "staphylococcus-aureus",
    famille: "microbiologique",
    alias: ["staphylococcus aureus (agent responsable d'intoxination staphylococcique)"],
  },
  { libelle: "Bacillus cereus", slug: "bacillus-cereus", famille: "microbiologique", alias: ["bacillus cereus"] },
  { libelle: "Norovirus", slug: "norovirus", famille: "microbiologique", alias: ["norovirus"] },
  {
    libelle: "Vibrio",
    slug: "vibrio",
    famille: "microbiologique",
    alias: ["vibrio vulnificus", "vibrio parahaemolyticus"],
  },
  {
    libelle: "Brucellose",
    slug: "brucella",
    famille: "microbiologique",
    alias: ["brucella spp (agent responsable de la brucellose)"],
  },
  {
    libelle: "Campylobacter",
    slug: "campylobacter",
    famille: "microbiologique",
    alias: ["campylobacter spp (agent responsable de la campylobactériose)"],
  },
  { libelle: "Pseudomonas", slug: "pseudomonas", famille: "microbiologique", alias: ["pseudomonas"] },
  { libelle: "Virus de l'hépatite E", slug: "hepatite-e", famille: "microbiologique", alias: ["virus de l'hépatite e"] },
  {
    libelle: "Moisissures et autres micro-organismes",
    slug: "autre-contaminant-biologique",
    famille: "microbiologique",
    alias: ["autres contaminants biologiques", "risque microbiologique"],
  },

  // -- Contaminants chimiques
  {
    libelle: "Contaminant chimique",
    slug: "autre-contaminant-chimique",
    famille: "chimique",
    alias: ["autres contaminants chimiques", "risque chimique"],
  },
  {
    libelle: "Résidus de pesticides",
    slug: "residus-pesticides",
    famille: "chimique",
    alias: ["dépassement des limites autorisées de pesticides", "produits phytosanitaires non autorisés"],
  },
  {
    libelle: "Substance interdite",
    slug: "substance-interdite",
    famille: "chimique",
    alias: ["présence de substance interdite", "substances interdites (au sens du règlement ue 37/2010)"],
  },
  {
    libelle: "Additifs et arômes",
    slug: "additifs-aromes",
    famille: "chimique",
    alias: ["additifs et arômes dépassement des seuils de sécurité", "additifs et arômes non autorisés"],
  },
  {
    libelle: "Dépassement de seuils de sécurité",
    slug: "depassement-seuils-securite",
    famille: "chimique",
    alias: ["dépassement de seuils de sécurité"],
  },
  { libelle: "Aflatoxines", slug: "aflatoxines", famille: "chimique", alias: ["aflatoxines"] },
  { libelle: "Patuline", slug: "patuline", famille: "chimique", alias: ["patuline"] },
  {
    libelle: "Métaux lourds",
    slug: "metaux-lourds",
    famille: "chimique",
    alias: ["eléments traces métalliques (métaux lourds : plomb, mercure, cadmium...)"],
  },
  {
    libelle: "Alcaloïdes tropaniques (datura)",
    slug: "datura",
    famille: "chimique",
    alias: ["datura (alcaloïdes tropaniques)"],
  },
  {
    libelle: "Résidus de médicaments vétérinaires",
    slug: "residus-medicaments-veterinaires",
    famille: "chimique",
    alias: ["résidus de médicaments vétérinaires"],
  },
  {
    libelle: "Hydrocarbures (HAP)",
    slug: "hap",
    famille: "chimique",
    alias: ["hydrocarbures aromatiques polycycliques"],
  },
  {
    libelle: "Dioxines et PCB",
    slug: "dioxines-pcb",
    famille: "chimique",
    alias: ["dioxines polychlorobiphényles"],
  },
  { libelle: "Présence d'OGM", slug: "ogm", famille: "chimique", alias: ["présence ogm"] },

  // -- Allergènes
  {
    libelle: "Allergène non déclaré",
    slug: "allergene-non-declare",
    famille: "allergene",
    alias: ["substances allergisantes non déclarées"],
  },

  // -- Biotoxines
  {
    libelle: "Histamine",
    slug: "histamine",
    famille: "biotoxine",
    alias: ["toxines endogènes : histamine (poissons, fromages, boissons alcoolisées, charcuteries)"],
  },
  {
    libelle: "Biotoxines marines",
    slug: "biotoxines-marines",
    famille: "biotoxine",
    alias: [
      "biotoxines marines dsp (toxines diarrhéiques)",
      "biotoxines marines asp (toxines amnésiantes)",
      "biotoxines marines psp (toxines paralysantes)",
    ],
  },

  // -- Parasites
  {
    libelle: "Parasites",
    slug: "parasites",
    famille: "parasite",
    alias: [
      "parasites des poissons / céphalopodes marins (ex : anisakis, pseudoterranova)",
      "parasites de viandes d'équidés et suidés",
    ],
  },

  // -- Corps étrangers
  {
    libelle: "Corps étranger (verre, métal, plastique)",
    slug: "corps-etranger-inerte",
    famille: "corps-etranger",
    alias: ["inertes (verre, métal, plastique, papier, textile…)"],
  },
  {
    libelle: "Corps étranger (insecte, débris)",
    slug: "corps-etranger-non-inerte",
    famille: "corps-etranger",
    alias: ["non inertes (insectes larves etc)"],
  },

  // -- Atteintes physiques
  { libelle: "Blessures", slug: "blessures", famille: "physique", alias: ["blessures", "coupures"] },
  { libelle: "Incendie", slug: "incendie", famille: "physique", alias: ["incendie"] },
  { libelle: "Brûlures", slug: "brulures", famille: "physique", alias: ["brûlures"] },
  { libelle: "Choc électrique", slug: "choc-electrique", famille: "physique", alias: ["choc électrique"] },
  {
    libelle: "Étouffement et suffocation",
    slug: "etouffement",
    famille: "physique",
    alias: ["étouffement", "suffocation", "asphyxie", "arrêt respiratoire"],
  },
  {
    libelle: "Strangulation",
    slug: "strangulation",
    famille: "physique",
    alias: ["strangulation", "etranglement"],
  },
  { libelle: "Coincement", slug: "coincement", famille: "physique", alias: ["coincement"] },
  { libelle: "Noyade", slug: "noyade", famille: "physique", alias: ["noyade"] },
  { libelle: "Blessure interne en cas d'ingestion", slug: "dommages-internes", famille: "physique", alias: ["dommages internes"] },
  {
    libelle: "Dommage à la vue",
    slug: "dommage-vue",
    famille: "physique",
    alias: ["dommage à la vue", "dommages à la vue"],
  },
  { libelle: "Lésion auditive", slug: "lesion-auditive", famille: "physique", alias: ["lésion auditive"] },
  { libelle: "Intoxication", slug: "intoxication", famille: "physique", alias: ["intoxication"] },

  // -- Qualité et conformité
  {
    libelle: "Anomalie d'étiquetage",
    slug: "anomalie-etiquetage",
    famille: "conformite",
    alias: ["anomalie d'étiquetage"],
  },
  { libelle: "Défaut de fabrication", slug: "defaut-fabrication", famille: "conformite", alias: ["défaut de fabrication"] },
  {
    libelle: "Défaut d'étanchéité ou de conditionnement",
    slug: "defaut-etancheite",
    famille: "conformite",
    alias: ["défaut d'étanchéité (ex: micro fuites, thermoscellage défectueux) ou anomalies de conditionnement"],
  },
  {
    libelle: "Goût, odeur ou aspect anormal",
    slug: "modifications-organoleptiques",
    famille: "conformite",
    alias: ["modifications organoleptiques"],
  },
  {
    libelle: "Perturbation électromagnétique",
    slug: "perturbation-electromagnetique",
    famille: "conformite",
    alias: ["perturbation électromagnétique"],
  },

  // -- Environnement et divers
  {
    libelle: "Risque environnemental",
    slug: "risque-environnemental",
    famille: "environnement",
    alias: ["environnement", "risque environnemental"],
  },
  {
    libelle: "Autre risque",
    slug: "autre-risque",
    famille: "autre",
    alias: ["autre risque", "risque sanitaire/autre", "sécurité"],
  },
];

export interface DefinitionEnseigne {
  nom: string;
  slug: string;
  type: "enseigne" | "generique";
  alias: readonly string[];
}

// Les alias exacts couvrent la tête de distribution ; la traîne (points de
// vente nommés, adresses) est rattrapée par les motifs d'inclusion définis
// dans src/alias/engine.ts. Les slugs référencés par ces motifs doivent
// exister ici.
export const ENSEIGNES: readonly DefinitionEnseigne[] = [
  { nom: "Carrefour", slug: "carrefour", type: "enseigne", alias: ["carrefour", "carrefour market", "carrefour city"] },
  // Galec : centrale d'achat du mouvement E.Leclerc, souvent citée seule.
  { nom: "E.Leclerc", slug: "leclerc", type: "enseigne", alias: ["leclerc", "e.leclerc", "e leclerc", "hyper leclerc", "galec"] },
  { nom: "Intermarché", slug: "intermarche", type: "enseigne", alias: ["intermarche", "intermarché", "itm"] },
  { nom: "Auchan", slug: "auchan", type: "enseigne", alias: ["auchan"] },
  { nom: "Casino", slug: "casino", type: "enseigne", alias: ["casino", "distribution casino"] },
  { nom: "Cora", slug: "cora", type: "enseigne", alias: ["cora"] },
  { nom: "Monoprix", slug: "monoprix", type: "enseigne", alias: ["monoprix"] },
  { nom: "Netto", slug: "netto", type: "enseigne", alias: ["netto"] },
  // Nom affiché « Magasins U » ; le slug historique est conservé.
  {
    nom: "Magasins U",
    slug: "systeme-u",
    type: "enseigne",
    alias: [
      "système u",
      "systeme u",
      "super u",
      "magasins u",
      "hyper u",
      "u express",
      "utile",
      "marché u",
      "u",
      "u enseigne",
      "cooperative u",
      "coopérative u",
    ],
  },
  { nom: "Franprix", slug: "franprix", type: "enseigne", alias: ["franprix"] },
  { nom: "Biocoop", slug: "biocoop", type: "enseigne", alias: ["biocoop"] },
  { nom: "Vival", slug: "vival", type: "enseigne", alias: ["vival"] },
  { nom: "Metro", slug: "metro", type: "enseigne", alias: ["metro", "métro", "metro france"] },
  { nom: "Aldi", slug: "aldi", type: "enseigne", alias: ["aldi"] },
  { nom: "Lidl", slug: "lidl", type: "enseigne", alias: ["lidl"] },
  { nom: "Grand Frais", slug: "grand-frais", type: "enseigne", alias: ["grand frais"] },
  { nom: "Picard", slug: "picard", type: "enseigne", alias: ["picard"] },
  // "match" et "fresh" sont volontairement des alias exacts uniquement :
  // trop courts et trop ambigus pour un rattachement par inclusion.
  { nom: "Match", slug: "match", type: "enseigne", alias: ["match", "supermarché match", "supermarchés match", "supermarches match"] },
  { nom: "Fresh", slug: "fresh", type: "enseigne", alias: ["fresh"] },

  // Ajouts mesurés sur la file de triage (novembre 2026), du plus fréquent au
  // moins fréquent. Les noms courts ou ambigus (« action », « relay »,
  // « proxi », « spar », « g20 », « norma ») restent en alias exact.
  { nom: "Naturalia", slug: "naturalia", type: "enseigne", alias: ["naturalia"] },
  { nom: "Amazon", slug: "amazon", type: "enseigne", alias: ["amazon", "amazon.fr"] },
  { nom: "Spar", slug: "spar", type: "enseigne", alias: ["spar"] },
  { nom: "Promocash", slug: "promocash", type: "enseigne", alias: ["promocash"] },
  { nom: "Proxi", slug: "proxi", type: "enseigne", alias: ["proxi"] },
  {
    nom: "Leader Price",
    slug: "leader-price",
    type: "enseigne",
    alias: ["leader price", "leader price et réseaux de distribution de leader price"],
  },
  { nom: "Action", slug: "action", type: "enseigne", alias: ["action"] },
  { nom: "Gifi", slug: "gifi", type: "enseigne", alias: ["gifi"] },
  { nom: "Decathlon", slug: "decathlon", type: "enseigne", alias: ["decathlon"] },
  { nom: "Relay", slug: "relay", type: "enseigne", alias: ["relay"] },
  { nom: "G20", slug: "g20", type: "enseigne", alias: ["g20"] },
  { nom: "JouéClub", slug: "joueclub", type: "enseigne", alias: ["joueclub", "jouéclub"] },
  { nom: "Gamm Vert", slug: "gamm-vert", type: "enseigne", alias: ["gamm vert"] },
  { nom: "Boulanger", slug: "boulanger", type: "enseigne", alias: ["boulanger"] },
  { nom: "Norma", slug: "norma", type: "enseigne", alias: ["norma"] },
  { nom: "Weldom", slug: "weldom", type: "enseigne", alias: ["weldom"] },
  { nom: "B&M", slug: "b-et-m", type: "enseigne", alias: ["b&m", "b&m france"] },
  { nom: "Stokomani", slug: "stokomani", type: "enseigne", alias: ["stokomani"] },
  { nom: "Cultura", slug: "cultura", type: "enseigne", alias: ["cultura"] },
  { nom: "Noz", slug: "noz", type: "enseigne", alias: ["noz", "magasins à enseigne noz"] },
  { nom: "Temu", slug: "temu", type: "enseigne", alias: ["temu"] },

  // Valeurs génériques : ce ne sont pas des enseignes, mais elles portent une
  // information de canal de distribution qu'il ne faut ni perdre ni confondre.
  { nom: "Tous distributeurs", slug: "tous-distributeurs", type: "generique", alias: ["tous distributeurs", "toutes enseignes"] },
  {
    nom: "Grande et moyenne surface",
    slug: "gms",
    type: "generique",
    alias: ["gms", "grandes et moyennes surfaces", "grande distribution", "gms rayon coupe", "hard discount"],
  },
  { nom: "Grossistes", slug: "grossistes", type: "generique", alias: ["grossistes", "grossiste"] },
  { nom: "Pharmacies", slug: "pharmacies", type: "generique", alias: ["pharmacies", "pharmacie"] },
  { nom: "Détaillants", slug: "detaillants", type: "generique", alias: ["détaillants", "détaillant", "vente au détail"] },
  { nom: "Vente en ligne", slug: "vente-en-ligne", type: "generique", alias: ["vente en ligne", "vente à distance", "internet", "site internet"] },
  {
    nom: "Restauration",
    slug: "restauration",
    type: "generique",
    alias: ["restaurateurs", "restaurateurs.", "restauration", "restauration collective", "restaurants"],
  },
  {
    nom: "Commerces spécialisés",
    slug: "commerces-specialises",
    type: "generique",
    alias: [
      "magasins jouets",
      "puériculture",
      "magasins bio",
      "magasins spécialisés",
      "magasins spécialisés bio",
      "epicerie",
      "épicerie",
      "epiceries fines",
      "boucherie",
      "boucheries",
      "superettes",
      "autres petits commerces",
      "independants",
      "indépendants",
      "cadeaux pour enfants",
    ],
  },
  { nom: "Vente directe", slug: "vente-directe", type: "generique", alias: ["vente directe", "particuliers", "à la ferme", "vente à la ferme"] },
];
