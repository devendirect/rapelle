// Pages par type de produit (/produits/merguez) : la liste est choisie à la main,
// pas générée. Chaque type répond à une recherche que les gens font vraiment
// (« rappel merguez »), avec assez de rappels pour que la page ait un contenu
// (voir documents-projet/seo/seo-programmatique.md, bloc 3).
//
// Un type est reconnu dans le libellé et les modèles de la fiche, sans accents et
// en minuscules. Les motifs sont des fragments d'expression régulière compris à
// la fois par PostgreSQL et par JavaScript : alternatives, ?, classes, « . ».
// « # » marque la fin d'un mot (« coques# » ne prend pas « coquelets »).
// Chaque motif est cherché en début de mot.

export type Famille = "viandes" | "laitiers" | "mer" | "epicerie" | "desserts" | "objets";

export const FAMILLES: Record<Famille, string> = {
  viandes: "Viandes et charcuterie",
  laitiers: "Fromages et produits laitiers",
  mer: "Poissons et fruits de mer",
  epicerie: "Fruits, légumes et épicerie",
  desserts: "Desserts et douceurs",
  objets: "Bébé, jouets et objets",
};

interface Regle {
  mots: string[];
  /** Catégories (slugs) où chercher ; toutes si absent. */
  dans?: string[];
  /** Catégories (slugs) exclues. */
  hors?: string[];
}

export interface TypeProduit {
  slug: string;
  /** Nom affiché dans les listes : « Merguez ». */
  nom: string;
  /** Forme cherchée par les gens, pour le titre : « Rappel merguez ». */
  cle: string;
  /** Complément dans une phrase : « rappels de merguez ». */
  de: string;
  famille: Famille;
  regles: Regle[];
  /** Fiches à écarter même si un motif correspond (« noix de coco » pour les fruits secs). */
  sauf?: string[];
}

const ALIM = ["alimentation"];
const HORS_ALIM = ["alimentation"];

// Ordre : du plus précis au plus général. Une fiche « merguez de poulet » renvoie
// d'abord vers la merguez, puis vers le poulet (voir typesDeFiche).
export const TYPES_PRODUITS: TypeProduit[] = [
  // ------------------------------------------------------------ viandes et charcuterie
  { slug: "merguez", nom: "Merguez", cle: "merguez", de: "de merguez", famille: "viandes", regles: [{ mots: ["merguez"], dans: ALIM }] },
  { slug: "chorizo", nom: "Chorizo", cle: "chorizo", de: "de chorizo", famille: "viandes", regles: [{ mots: ["chorizos?"], dans: ALIM }] },
  { slug: "saucisson", nom: "Saucisson", cle: "saucisson", de: "de saucisson", famille: "viandes", regles: [{ mots: ["saucissons?"], dans: ALIM }] },
  { slug: "saucisse", nom: "Saucisse", cle: "saucisse", de: "de saucisses", famille: "viandes", regles: [{ mots: ["saucisses?#", "chipolatas?"], dans: ALIM }] },
  {
    slug: "steak-hache", nom: "Steak haché", cle: "steak haché", de: "de steak haché et de viande hachée", famille: "viandes",
    regles: [{ mots: ["steaks? haches?", "viandes? hachees?", "haches? (pur |de |au )?boeuf"], dans: ALIM }],
  },
  { slug: "lardons", nom: "Lardons", cle: "lardons", de: "de lardons", famille: "viandes", regles: [{ mots: ["lardons?"], dans: ALIM }] },
  { slug: "boudin", nom: "Boudin", cle: "boudin", de: "de boudin", famille: "viandes", regles: [{ mots: ["boudins?"], dans: ALIM }] },
  { slug: "rillettes", nom: "Rillettes", cle: "rillettes", de: "de rillettes", famille: "viandes", regles: [{ mots: ["rillettes?", "rillons?"], dans: ALIM }] },
  { slug: "foie-gras", nom: "Foie gras", cle: "foie gras", de: "de foie gras", famille: "viandes", regles: [{ mots: ["foies? gras"], dans: ALIM }] },
  {
    slug: "pate-terrine", nom: "Pâté et terrine", cle: "pâté", de: "de pâtés et de terrines", famille: "viandes",
    regles: [{
      mots: [
        "terrines?",
        "pates? en croute",
        "pates? de (campagne|foie|lapin|canard|volailles?|porc|sanglier|tete|gibier|lievre|cerf|chevreuil|poulet|dinde)",
        "pates? (forestier|breton|basque|campagnard|ardennais|grand.mere|corse|henaff)",
        "mousses? de (foie|canard)",
      ],
      dans: ALIM,
    }],
  },
  { slug: "jambon", nom: "Jambon", cle: "jambon", de: "de jambon", famille: "viandes", regles: [{ mots: ["jambons?"], dans: ALIM }] },
  { slug: "dinde", nom: "Dinde", cle: "dinde", de: "de dinde", famille: "viandes", regles: [{ mots: ["dindes?#", "dindons?", "dindonneaux?"], dans: ALIM }] },
  { slug: "canard", nom: "Canard", cle: "canard", de: "de canard", famille: "viandes", regles: [{ mots: ["canards?", "magrets?"], dans: ALIM }] },
  { slug: "poulet", nom: "Poulet", cle: "poulet", de: "de poulet", famille: "viandes", regles: [{ mots: ["poulets?", "coquelets?", "poulardes?"], dans: ALIM }] },

  // ------------------------------------------------------------ fromages et produits laitiers
  { slug: "reblochon", nom: "Reblochon", cle: "reblochon", de: "de reblochon", famille: "laitiers", regles: [{ mots: ["reblochons?"], dans: ALIM }] },
  { slug: "brie", nom: "Brie", cle: "brie", de: "de brie", famille: "laitiers", regles: [{ mots: ["brie#", "bries#"], dans: ALIM }] },
  {
    slug: "fromage-de-chevre", nom: "Fromage de chèvre", cle: "fromage de chèvre", de: "de fromage de chèvre", famille: "laitiers",
    regles: [{ mots: ["chevres?#", "crottins?", "picodons?", "rocamadour", "sainte.maure", "valencay", "selles.sur.cher", "pelardons?"], dans: ALIM }],
  },
  {
    slug: "fromage-au-lait-cru", nom: "Fromage au lait cru", cle: "fromage au lait cru", de: "de fromage au lait cru", famille: "laitiers",
    regles: [{ mots: ["lait cru"], dans: ALIM }],
  },
  {
    slug: "beurre", nom: "Beurre", cle: "beurre", de: "de beurre", famille: "laitiers",
    regles: [{ mots: ["beurres?#"], dans: ALIM }],
    sauf: ["pur beurre", "au beurre", "beurres? de (cacahuetes?|karite|cacao|noix|amandes?)", "petits? beurres?", "beurre de noisette"],
  },
  {
    slug: "fromage", nom: "Fromage", cle: "fromage", de: "de fromage", famille: "laitiers",
    regles: [{
      mots: [
        "fromages?", "camemberts?", "reblochons?", "brie#", "coulommiers", "comte#", "roqueforts?", "munsters?", "morbiers?",
        "raclettes?", "tommes?", "mozzarellas?", "fetas?#", "chevres?#", "crottins?", "saint.nectaire", "maroilles", "mont.d.or",
        "emmentals?", "gruyeres?", "cantals?", "beaufort", "epoisses", "langres", "livarots?", "pont.l.eveque", "ricottas?",
        "mascarpone", "burratas?", "halloumi", "bleus? d", "fourme",
      ],
      dans: ALIM,
    }],
  },

  // ------------------------------------------------------------ poissons et fruits de mer
  { slug: "saumon", nom: "Saumon", cle: "saumon", de: "de saumon", famille: "mer", regles: [{ mots: ["saumons?", "gravlax"], dans: ALIM }] },
  { slug: "thon", nom: "Thon", cle: "thon", de: "de thon", famille: "mer", regles: [{ mots: ["thons?#"], dans: ALIM }] },
  { slug: "crevettes", nom: "Crevettes", cle: "crevettes", de: "de crevettes", famille: "mer", regles: [{ mots: ["crevettes?", "gambas", "scampis?"], dans: ALIM }] },
  { slug: "moules", nom: "Moules", cle: "moules", de: "de moules", famille: "mer", regles: [{ mots: ["moules?#"], dans: ALIM }], sauf: ["a la louche", "moules? a (gateau|tarte|cake|muffins?)"] },
  {
    slug: "huitres-coquillages", nom: "Huîtres et coquillages", cle: "huîtres", de: "d'huîtres et de coquillages", famille: "mer",
    regles: [{ mots: ["huitres?", "coquillages?", "palourdes?", "coques#", "praires?", "tellines?", "bulots?", "coquilles? saint.jacques", "couteaux?#", "amandes? de mer", "bigorneaux?"], dans: ALIM }],
  },

  // ------------------------------------------------------------ fruits, légumes et épicerie
  {
    slug: "fruits-secs", nom: "Fruits secs et fruits à coque", cle: "fruits secs", de: "de fruits secs et de fruits à coque", famille: "epicerie",
    regles: [{
      mots: [
        "fruits? secs?", "fruits? a coques?", "noix#", "amandes?", "pistaches?", "noisettes?", "cacahuetes?", "arachides?",
        "raisins? secs?", "abricots? secs?", "figues? seches?", "dattes?", "pruneaux?", "noix de cajou", "noix de pecan",
      ],
      dans: ALIM,
    }],
    sauf: ["noix de (coco|muscade|saint.jacques|jambon|veau|boeuf|beurre)", "amandes? de mer"],
  },
  {
    slug: "fruits-rouges", nom: "Fruits rouges", cle: "fruits rouges", de: "de fruits rouges", famille: "epicerie",
    regles: [{ mots: ["fruits? rouges?", "framboises?", "myrtilles?", "groseilles?", "fraises?#", "mures#", "cassis"], dans: ALIM }],
    sauf: ["gout (fraise|framboise|fruits rouges)", "parfums? (fraise|framboise|fruits rouges)", "aromes?"],
  },
  {
    slug: "epices", nom: "Épices", cle: "épices", de: "d'épices", famille: "epicerie",
    regles: [{
      mots: ["epices?", "curry", "paprika", "cumin", "piments?#", "curcuma", "cannelle", "gingembre", "ras el hanout", "muscade", "origan", "herbes de provence", "poivres? (noir|blanc|moulu|en grains|vert|rouge)"],
      dans: ALIM,
    }],
  },
  {
    slug: "salade", nom: "Salade", cle: "salade", de: "de salade", famille: "epicerie",
    regles: [{ mots: ["salades?", "laitues?", "roquette", "mache#", "jeunes pousses", "mesclun", "batavias?", "iceberg"], dans: ALIM }],
  },
  {
    slug: "graines-sesame", nom: "Graines et sésame", cle: "graines", de: "de graines et de sésame", famille: "epicerie",
    regles: [{ mots: ["graines?", "sesame", "tahin", "tahini", "chia#", "lin#", "psyllium"], dans: ALIM }],
  },
  { slug: "riz", nom: "Riz", cle: "riz", de: "de riz", famille: "epicerie", regles: [{ mots: ["riz#"], dans: ALIM }] },
  { slug: "farine", nom: "Farine", cle: "farine", de: "de farine", famille: "epicerie", regles: [{ mots: ["farines?"], dans: ALIM }] },
  {
    slug: "plats-cuisines", nom: "Plats cuisinés", cle: "plats cuisinés", de: "de plats cuisinés", famille: "epicerie",
    regles: [{
      mots: [
        "plats? cuisines?", "plats? prepares?", "lasagnes?", "hachis", "parmentier", "couscous", "paellas?", "chili con carne",
        "blanquette", "bourguignon", "choucroute", "cassoulet", "tajines?", "risotto", "brandade", "moussaka", "gratins?",
      ],
      dans: ALIM,
    }],
  },

  // ------------------------------------------------------------ desserts et douceurs
  {
    slug: "buche-de-noel", nom: "Bûche de Noël", cle: "bûche de Noël", de: "de bûches de Noël", famille: "desserts",
    regles: [{ mots: ["buches?#"], dans: ALIM }],
    sauf: ["buches? de (chevre|brebis|lait)", "buchettes?", "buche cendree"],
  },
  { slug: "chocolat", nom: "Chocolat", cle: "chocolat", de: "de chocolat", famille: "desserts", regles: [{ mots: ["chocolats?", "cacao"], dans: ALIM }] },
  {
    slug: "glace", nom: "Glace", cle: "glace", de: "de glaces", famille: "desserts",
    regles: [{ mots: ["glaces?#", "glacees?", "sorbets?", "esquimaux?", "cones? glaces?", "batonnets? glaces?"], dans: ALIM }],
    sauf: ["the glace", "thes glaces", "marrons? glaces?", "sucre glace", "glace royale", "fruits? glaces?", "cafe glace"],
  },

  // ------------------------------------------------------------ bébé, jouets et objets
  {
    slug: "bebe", nom: "Bébé : lait infantile et puériculture", cle: "produits bébé", de: "de produits pour bébé", famille: "objets",
    regles: [
      {
        mots: [
          "laits? infantiles?", "laits? (1er|2e|3e|1|2|3|premier|deuxieme|troisieme) age", "laits? de croissance",
          "preparations? (pour nourrissons|infantiles?|de suite)", "petits? pots?", "cereales? (bebe|infantiles?)",
          "purees? bebe", "compotes? bebe",
        ],
        dans: ALIM,
      },
      {
        mots: [
          "biberons?", "tetines?", "sucettes?", "sieges? auto", "rehausseurs?", "poussettes?", "landaus?",
          "lits? (bebe|parapluie|pliants?|d.enfants?|cododo)", "berceaux?", "couffins?", "transats?", "chaises? hautes?",
          "parcs? (bebe|pour bebe|pour enfants?)", "porte.bebes?", "baignoires? (bebe|pour bebe)", "ecoute.bebes?", "babyphones?",
          "anneaux? de dentition", "trotteurs?", "barrieres? de securite",
        ],
        hors: HORS_ALIM,
      },
    ],
  },
  {
    slug: "peluche", nom: "Peluche", cle: "peluche", de: "de peluches", famille: "objets",
    regles: [{ mots: ["peluches?", "doudous?"], hors: HORS_ALIM }],
  },
  {
    slug: "jouet", nom: "Jouet", cle: "jouet", de: "de jouets", famille: "objets",
    regles: [{
      mots: [
        "jouets?", "peluches?", "doudous?", "hochets?", "figurines?", "slimes?", "pates? a modeler", "toupies?", "puzzles?",
        "poupees?", "jeux? (d.eveil|de construction|de bain|educatifs?|de societe)", "ballons? (gonflables?|sauteurs?)",
        "voitures? (telecommandees?|miniatures?)", "cubes? (d.eveil|de construction)",
      ],
      hors: HORS_ALIM,
    }],
  },
  {
    slug: "parfum", nom: "Parfum", cle: "parfum", de: "de parfums", famille: "objets",
    regles: [{ mots: ["parfums?", "eaux? de (parfum|toilette|cologne)", "brumes? (parfumees?|corporelles?)"], dans: ["hygiene-beaute"] }],
  },
  {
    slug: "bijoux", nom: "Bijoux", cle: "bijoux", de: "de bijoux", famille: "objets",
    regles: [{ mots: ["bijoux", "colliers?", "bracelets?", "boucles? d.oreilles?", "bagues?#", "pendentifs?", "piercings?", "chaines? de cheville"], hors: HORS_ALIM }],
  },
  {
    slug: "velo", nom: "Vélo", cle: "vélo", de: "de vélos", famille: "objets",
    regles: [{ mots: ["velos?", "bicyclettes?", "vtt#", "draisiennes?", "vae#"], hors: HORS_ALIM }],
  },
];

/** Seuil minimal de fiches (depuis 2021) pour publier la page d'un type. */
export const SEUIL_PAGE_PRODUIT = 10;

export const typeProduit = (slug: string): TypeProduit | undefined => TYPES_PRODUITS.find((t) => t.slug === slug);

// ------------------------------------------------------------ motifs

const alternatives = (mots: string[], finDeMot: string) => mots.map((m) => m.replaceAll("#", finDeMot)).join("|");

/** Expression PostgreSQL (opérateur ~) d'une liste de motifs, cherchés en début de mot. */
export const motifSql = (mots: string[]): string => `\\m(${alternatives(mots, "\\M")})`;

/** Même expression pour JavaScript, sur un texte déjà sans accents et en minuscules. */
const motifJs = (mots: string[]): RegExp => new RegExp(`(?<![a-z0-9])(${alternatives(mots, "(?![a-z0-9])")})`);

/** Texte comparé aux motifs : minuscules, sans accents (comme sans_accents() en base). */
// unaccent sépare aussi les ligatures (« bœuf » → « boeuf ») ; NFD ne le fait pas.
export const texteSansAccents = (texte: string): string =>
  texte.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replaceAll("œ", "oe").replaceAll("æ", "ae").replaceAll("’", "'");

const compiles = new Map<string, { regles: { re: RegExp; dans?: string[]; hors?: string[] }[]; sauf: RegExp | null }>();
function compile(t: TypeProduit) {
  let c = compiles.get(t.slug);
  if (!c) {
    c = {
      regles: t.regles.map((r) => ({ re: motifJs(r.mots), ...(r.dans ? { dans: r.dans } : {}), ...(r.hors ? { hors: r.hors } : {}) })),
      sauf: t.sauf ? motifJs(t.sauf) : null,
    };
    compiles.set(t.slug, c);
  }
  return c;
}

/** Types de produits d'une fiche, du plus précis au plus général. */
export function typesDeFiche(libelle: string, modeles: string | null, categorie: string): TypeProduit[] {
  const texte = texteSansAccents(`${libelle} ${modeles ?? ""}`);
  return TYPES_PRODUITS.filter((t) => {
    const c = compile(t);
    if (c.sauf?.test(texte)) return false;
    return c.regles.some((r) => (!r.dans || r.dans.includes(categorie)) && !r.hors?.includes(categorie) && r.re.test(texte));
  });
}
