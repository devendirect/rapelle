// Familles de risques (regroupement Rappelle, colonne risque.famille du
// pipeline) et explications « en clair » des risques les plus fréquents.
// Les explications reprennent les préconisations sanitaires publiées avec les
// fiches officielles, sans rien y ajouter.

export const FAMILLES: Record<string, { nom: string; description: string }> = {
  microbiologique: { nom: "Bactéries et micro-organismes", description: "Rendent malade après le repas." },
  physique: { nom: "Accidents et blessures", description: "Objets, jouets, véhicules et appareils." },
  chimique: { nom: "Substances chimiques", description: "Substances interdites ou au-dessus des seuils autorisés." },
  "corps-etranger": { nom: "Corps étrangers", description: "Verre, métal, plastique trouvés dans le produit." },
  allergene: { nom: "Allergènes", description: "Un allergène manque sur l'étiquette." },
  conformite: { nom: "Étiquetage et fabrication", description: "Le produit ne correspond pas à ce qui est écrit." },
  biotoxine: { nom: "Toxines naturelles", description: "Toxines produites par des algues ou des poissons." },
  environnement: { nom: "Environnement", description: "Pollution ou non-conformité environnementale." },
  parasite: { nom: "Parasites", description: "Présence de parasites." },
  autre: { nom: "Non précisé", description: "La source ne classe pas ces risques." },
};

export const ORDRE_FAMILLES = ["microbiologique", "physique", "chimique", "corps-etranger", "allergene", "conformite", "biotoxine", "environnement", "parasite", "autre"];

export interface EnClair {
  resume: string;
  texte: string;
  attention?: string;
}

export const EN_CLAIR: Record<string, EnClair> = {
  "listeria-monocytogenes": {
    resume: "La bactérie la plus souvent en cause dans les rappels alimentaires.",
    texte: "La listériose donne de la fièvre, parfois avec maux de tête et courbatures. Les signes peuvent apparaître jusqu'à 8 semaines après le repas.",
    attention: "Femmes enceintes, personnes âgées ou immunodéprimées : soyez particulièrement attentifs à ces signes.",
  },
  salmonella: {
    resume: "Une bactérie fréquente, surtout dans la viande.",
    texte: "Les salmonelles provoquent des troubles digestifs brutaux (diarrhée, vomissements), souvent avec fièvre et maux de tête, 6 à 72 heures après le repas.",
    attention: "Jeunes enfants, femmes enceintes, personnes âgées ou immunodéprimées : les symptômes peuvent être plus marqués.",
  },
  "clostridium-botulinum": {
    resume: "Une maladie rare mais grave, liée surtout aux conserves.",
    texte: "Le botulisme provoque des signes neurologiques (vision floue, paupières tombantes, difficulté à parler ou à avaler, bouche sèche, faiblesse musculaire), en général 12 à 72 heures après le repas, parfois jusqu'à 10 jours.",
    attention: "Au moindre de ces signes, consultez sans attendre en signalant le produit consommé.",
  },
  "escherichia-coli": {
    resume: "Certaines souches d'E. coli peuvent provoquer des infections graves.",
    texte: "Les signes habituels sont des diarrhées, parfois sanglantes, des douleurs abdominales et des vomissements, quelques jours après le repas.",
    attention: "Les jeunes enfants et les personnes âgées sont les plus exposés aux complications.",
  },
  "allergene-non-declare": {
    resume: "Un ingrédient allergisant manque sur l'étiquette.",
    texte: "Le produit contient un ingrédient qui peut provoquer une allergie (lait, moutarde, sulfites…) mais qui n'est pas indiqué sur l'étiquette. Chaque fiche précise lequel.",
    attention: "Le risque concerne uniquement les personnes allergiques à cet ingrédient.",
  },
  "corps-etranger-inerte": {
    resume: "Des morceaux de verre, de métal ou de plastique peuvent être présents.",
    texte: "Le risque est une blessure de la bouche, de la gorge ou du système digestif. Par précaution, les fiches recommandent de ne pas consommer le produit.",
  },
};
