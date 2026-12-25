// Familles de risques (regroupement Rappelle, colonne risque.famille du
// pipeline) et explications « en clair » de chaque risque.
// Les explications reprennent les préconisations sanitaires publiées avec les
// fiches officielles et les connaissances sanitaires établies, sans alarmisme.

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
    texte: "La listériose donne de la fièvre, parfois avec maux de tête et courbatures. Les signes peuvent apparaître jusqu'à 1 à 2 mois après le repas.",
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
  "autre-contaminant-chimique": {
    resume: "Une substance chimique dépasse ce qui est autorisé.",
    texte: "Par exemple l'oxyde d'éthylène (à l'origine de nombreux rappels en 2021 et 2022), des nitrosamines dans du caoutchouc, ou un composant d'emballage qui passe dans l'aliment. Le risque vient surtout d'une exposition répétée. La fiche nomme la substance.",
  },
  "residus-pesticides": {
    resume: "Un résidu de pesticide dépasse la limite autorisée.",
    texte: "Les limites sont fixées avec de larges marges de sécurité : le risque vient d'une consommation répétée sur une longue période, pas d'un repas isolé. Par précaution, le produit est retiré de la vente.",
  },
  blessures: {
    resume: "Le produit peut casser, se détacher ou mal fonctionner et blesser.",
    texte: "Coupure, chute, choc ou pincement selon le produit. Pour un véhicule, une pièce défectueuse peut provoquer un accident : la réparation est en général gratuite chez le concessionnaire.",
    attention: "Cessez d'utiliser le produit en attendant l'échange, la réparation ou le remboursement prévu par la fiche.",
  },
  etouffement: {
    resume: "Une petite pièce peut être avalée ou inhalée.",
    texte: "Une pièce peut se détacher et bloquer la gorge, ou un emballage peut couvrir le nez et la bouche. Ce risque concerne surtout les jouets et les articles de puériculture.",
    attention: "Les enfants de moins de 3 ans sont les plus exposés : mettez le produit hors de leur portée tout de suite.",
  },
  incendie: {
    resume: "Le produit peut chauffer anormalement ou prendre feu.",
    texte: "Batterie, chargeur, appareil électrique, ou pièce d'un véhicule : un défaut peut provoquer une surchauffe, une fonte ou un départ de feu.",
    attention: "Débranchez l'appareil et ne le laissez pas en charge sans surveillance.",
  },
  "choc-electrique": {
    resume: "Une partie sous tension peut devenir accessible.",
    texte: "Isolation insuffisante, prise ou câble défectueux, chargeur mal conçu : toucher l'appareil peut provoquer une électrocution.",
    attention: "Débranchez l'appareil et cessez de l'utiliser.",
  },
  brulures: {
    resume: "Le produit peut brûler la peau.",
    texte: "Il peut devenir très chaud, projeter un liquide brûlant ou contenir une substance corrosive.",
  },
  "dommages-internes": {
    resume: "Avalé, le produit peut blesser l'intérieur du corps.",
    texte: "C'est le cas des petits aimants puissants et des piles bouton : avalés, ils peuvent perforer l'intestin ou brûler l'œsophage en quelques heures.",
    attention: "Si un enfant a pu avaler un aimant ou une pile bouton, consultez immédiatement, même sans symptôme.",
  },
  strangulation: {
    resume: "Un cordon ou une ouverture peut serrer le cou.",
    texte: "Cordons de vêtements d'enfant ou de stores, sangles, ouvertures où la tête peut se coincer : ce sont les causes les plus fréquentes.",
    attention: "Les jeunes enfants sont les plus exposés.",
  },
  coincement: {
    resume: "Un doigt ou une main peut se coincer dans le produit.",
    texte: "Charnière, mécanisme pliant ou ouverture trop étroite peuvent pincer ou bloquer une partie du corps.",
  },
  noyade: {
    resume: "Un produit de flottaison peut ne pas protéger comme prévu.",
    texte: "Bouée, gilet, siège de bain : le produit peut se dégonfler, se retourner ou ne pas maintenir la tête hors de l'eau.",
    attention: "Ne laissez jamais un enfant sans surveillance dans l'eau, même avec ce type de produit.",
  },
  "dommage-vue": {
    resume: "Le produit peut abîmer les yeux.",
    texte: "Laser trop puissant, lunettes de soleil qui filtrent mal les ultraviolets, projection de liquide ou de pièce.",
  },
  intoxication: {
    resume: "Le produit peut être toxique s'il est avalé, respiré ou touché.",
    texte: "Produit ménager, cosmétique, jouet contenant une substance toxique, complément alimentaire mal dosé : la fiche précise le produit en cause.",
    attention: "En cas d'ingestion ou de contact, appelez un centre antipoison.",
  },
  "anomalie-etiquetage": {
    resume: "L'étiquette est erronée ou incomplète.",
    texte: "Mauvaise date, ingrédient mal indiqué, mode d'emploi ou mise en garde absente. La fiche précise l'erreur et ce qu'elle change pour vous.",
  },
  "substance-interdite": {
    resume: "Le produit contient une substance interdite en Europe.",
    texte: "Colorant, conservateur, composé chimique ou ingrédient non autorisé dans ce type de produit. La fiche nomme la substance.",
  },
  "additifs-aromes": {
    resume: "Un additif ou un arôme n'est pas conforme.",
    texte: "Il dépasse la dose autorisée, ou n'est pas autorisé dans ce produit (colorant, édulcorant, conservateur). La fiche précise lequel.",
  },
  "depassement-seuils-securite": {
    resume: "Une mesure dépasse la limite de sécurité.",
    texte: "Teneur d'une substance, niveau sonore, émission : la fiche précise ce qui a été mesuré.",
  },
  "defaut-etancheite": {
    resume: "L'emballage peut être mal fermé ou abîmé.",
    texte: "De l'air ou des microbes ont pu entrer, et le produit peut se dégrader avant sa date limite. Pour une conserve ou un bocal, un couvercle bombé ou un liquide trouble sont des signes d'alerte.",
  },
  "defaut-fabrication": {
    resume: "Le produit n'a pas été fabriqué comme prévu.",
    texte: "Cuisson ou traitement thermique insuffisant, recette erronée, pièce mal assemblée : le risque dépend du défaut, décrit dans la fiche.",
  },
  "autre-contaminant-biologique": {
    resume: "Des moisissures, levures ou une bactérie moins courante ont été détectées.",
    texte: "La fiche nomme le contaminant. Les signes possibles sont le plus souvent digestifs.",
  },
  "modifications-organoleptiques": {
    resume: "Le produit peut avoir un goût, une odeur ou un aspect anormal.",
    texte: "Ce n'est pas toujours dangereux, mais c'est souvent le signe d'une altération : par précaution, ne le consommez pas.",
  },
  aflatoxines: {
    resume: "Des toxines de moisissures, surtout sur les fruits à coque et les épices.",
    texte: "Les aflatoxines se forment sur les fruits à coque, les fruits secs, le maïs et les épices mal stockés. Elles sont nocives pour le foie en cas d'exposition répétée ; une consommation ponctuelle présente peu de risque immédiat.",
  },
  patuline: {
    resume: "Une toxine de moisissure, surtout dans les produits à base de pomme.",
    texte: "On la trouve dans des jus et compotes faits avec des fruits abîmés. Le risque vient d'une exposition répétée.",
  },
  norovirus: {
    resume: "Un virus très contagieux, souvent lié aux coquillages.",
    texte: "Il provoque une gastro-entérite (vomissements, diarrhée) 1 à 2 jours après le repas, qui dure en général peu de temps. Huîtres et fruits rouges surgelés sont les produits le plus souvent en cause.",
    attention: "Buvez beaucoup pour éviter la déshydratation, surtout chez les jeunes enfants et les personnes âgées.",
  },
  "staphylococcus-aureus": {
    resume: "Une bactérie qui produit des toxines dans l'aliment.",
    texte: "Elle provoque des vomissements et des douleurs abdominales soudains, souvent 30 minutes à 8 heures après le repas, en général sans fièvre.",
  },
  "bacillus-cereus": {
    resume: "Une bactérie des plats cuisinés mal conservés.",
    texte: "Fréquente dans le riz, les pâtes et les plats préparés, elle provoque vomissements ou diarrhée de 30 minutes à 15 heures après le repas, en général pendant moins de 24 heures.",
  },
  "biotoxines-marines": {
    resume: "Des toxines de microalgues accumulées dans les coquillages.",
    texte: "Selon la toxine, elles provoquent des troubles digestifs ou, plus rarement, des fourmillements et des troubles neurologiques, peu après le repas. La cuisson ne les détruit pas.",
  },
  datura: {
    resume: "Des graines d'une plante toxique mêlées aux récoltes.",
    texte: "Le datura peut se mêler au sarrasin, au maïs, au millet ou au soja. Ses alcaloïdes provoquent bouche sèche, troubles de la vision, cœur rapide ou confusion, en général dans les heures qui suivent.",
    attention: "Au moindre de ces signes, consultez rapidement ou appelez un centre antipoison.",
  },
  "metaux-lourds": {
    resume: "Plomb, cadmium, mercure ou arsenic au-dessus des limites.",
    texte: "Ces métaux s'accumulent dans l'organisme : le risque vient d'une exposition répétée, pas d'une consommation isolée.",
    attention: "Pour un jouet, un bijou ou un ustensile, cessez de l'utiliser, en particulier avec de jeunes enfants.",
  },
  "residus-medicaments-veterinaires": {
    resume: "Des résidus de médicaments pour animaux dépassent les limites.",
    texte: "Antibiotiques ou antiparasitaires retrouvés dans la viande, le lait, le miel ou les œufs. Le risque vient surtout d'une exposition répétée.",
  },
  hap: {
    resume: "Des composés formés par le fumage ou une cuisson très chaude.",
    texte: "Les hydrocarbures aromatiques polycycliques apparaissent lors du fumage, du séchage ou d'une cuisson à très haute température. Le risque vient d'une exposition répétée.",
  },
  "corps-etranger-non-inerte": {
    resume: "Un élément d'origine naturelle a été trouvé dans le produit.",
    texte: "Insecte, débris de plante ou d'animal : le risque est une blessure ou une contamination. Par précaution, ne consommez pas le produit.",
  },
  "risque-environnemental": {
    resume: "Le produit ne respecte pas une règle de protection de l'environnement.",
    texte: "Il contient par exemple une substance persistante ou polluante. Il ne présente pas forcément de danger direct pour vous ; la fiche précise la conduite à tenir.",
  },
  vibrio: {
    resume: "Une bactérie des eaux de mer, surtout dans les fruits de mer crus.",
    texte: "Les vibrions provoquent surtout des troubles digestifs (diarrhée, crampes, vomissements, parfois fièvre), de quelques heures à 2 ou 3 jours après le repas. Une cuisson complète les détruit.",
    attention: "Personnes âgées, immunodéprimées ou atteintes d'une maladie du foie : les formes graves sont plus fréquentes, consultez rapidement.",
  },
  "clostridium-perfringens": {
    resume: "Une bactérie qui se multiplie dans les plats cuisinés mal refroidis.",
    texte: "Elle donne des diarrhées et des douleurs abdominales, en général sans fièvre ni vomissements, 8 à 24 heures après le repas. Les troubles passent le plus souvent en un ou deux jours.",
  },
  brucella: {
    resume: "Une maladie transmise surtout par les produits au lait cru.",
    texte: "La brucellose donne une fièvre qui va et vient, des sueurs, une grande fatigue et des douleurs articulaires. Les signes peuvent apparaître de une à plusieurs semaines après la consommation.",
    attention: "Femmes enceintes : signalez cette consommation à votre médecin ou à votre sage-femme.",
  },
  ogm: {
    resume: "Le produit contient un OGM non autorisé ou non signalé.",
    texte: "Le rappel porte sur la réglementation : cet organisme génétiquement modifié n'est pas autorisé en Europe, ou sa présence n'est pas indiquée sur l'étiquette. Il ne présente pas forcément de danger pour la santé.",
  },
  pseudomonas: {
    resume: "Une bactérie qui altère les produits et peut infecter les personnes fragiles.",
    texte: "Elle est rarement dangereuse pour une personne en bonne santé. Elle peut provoquer des infections chez les personnes fragiles, surtout par contact (crèmes, produits d'hygiène, eau).",
    attention: "Personnes immunodéprimées ou hospitalisées : n'utilisez pas le produit et signalez-le à votre médecin.",
  },
  "lesion-auditive": {
    resume: "Le produit peut émettre un son trop fort pour l'oreille.",
    texte: "Un volume trop élevé, même bref, peut abîmer l'audition, surtout chez les enfants qui tiennent un jouet près de l'oreille. Arrêtez de l'utiliser.",
  },
  parasites: {
    resume: "Des parasites ont été trouvés dans le produit.",
    texte: "Selon le parasite, ils peuvent provoquer des troubles digestifs ou une réaction allergique. Une cuisson complète ou une congélation prolongée les détruit en général ; la fiche précise la conduite à tenir.",
  },
  campylobacter: {
    resume: "Une bactérie fréquente dans la volaille crue ou mal cuite.",
    texte: "Elle provoque une diarrhée, parfois sanglante, avec douleurs abdominales et fièvre, 2 à 5 jours après le repas. Les troubles durent en général moins d'une semaine.",
  },
  "dioxines-pcb": {
    resume: "Des polluants qui s'accumulent dans l'organisme.",
    texte: "Les dioxines et les PCB sont des polluants industriels persistants. Le risque vient d'une exposition répétée sur de longues périodes, pas d'une consommation isolée.",
  },
  "hepatite-e": {
    resume: "Un virus transmis surtout par la viande de porc crue ou peu cuite.",
    texte: "L'hépatite E passe souvent inaperçue. Elle peut donner fatigue, fièvre, nausées et jaunisse, 2 à 9 semaines après le repas.",
    attention: "Femmes enceintes, personnes immunodéprimées ou atteintes d'une maladie du foie : signalez cette consommation à votre médecin.",
  },
  "perturbation-electromagnetique": {
    resume: "L'appareil peut perturber d'autres appareils électriques.",
    texte: "Il émet des ondes au-delà des limites autorisées et peut brouiller radios, télévisions ou autres équipements. Il ne présente pas forcément de danger direct pour vous.",
  },
  "autre-risque": {
    resume: "La fiche officielle ne classe pas ce risque.",
    texte: "Le risque est décrit seulement dans le texte de la fiche. Lisez-le et appliquez la consigne, par précaution.",
  },
};
