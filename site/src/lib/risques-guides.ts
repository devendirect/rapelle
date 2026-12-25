// Guides santé des risques les plus fréquents dans les rappels : ce qu'est la maladie,
// les symptômes et leur délai, qui est le plus exposé, que faire si l'on a consommé le
// produit, les bons gestes à la maison. Chaque fait vient des pages officielles citées en
// source, relues à la date indiquée ; les chiffres qui divergent d'une source à l'autre
// sont attribués à leur source. À relire une fois par an (date `relu`).

export interface SourceGuide {
  nom: string;
  url: string;
  /** Date indiquée par la page, en toutes lettres : « page mise à jour le 19 septembre 2025 ». */
  maj?: string;
}

export interface SectionGuide {
  titre: string;
  paragraphes?: string[];
  liste?: string[];
}

export interface Guide {
  /** Titre du guide (h2), par exemple « Listériose : symptômes, délais et bons gestes ». */
  titre: string;
  sections: SectionGuide[];
  sources: SourceGuide[];
  /** Date de relecture des sources, « AAAA-MM-JJ ». */
  relu: string;
}

const SPF = "Santé publique France";
const FICHES = "Consigne des fiches RappelConso";
const RAPPELCONSO = { nom: `${FICHES} (DGCCRF)`, url: "https://rappel.conso.gouv.fr" };

export const GUIDES: Record<string, Guide> = {
  "listeria-monocytogenes": {
    titre: "Listériose : symptômes, délais et bons gestes",
    sections: [
      {
        titre: "Qu'est-ce que la listériose ?",
        paragraphes: [
          "La listériose est une infection due à une bactérie, Listeria monocytogenes, que l'on attrape en mangeant un aliment contaminé. Elle est rare, mais grave dans ses formes invasives : Santé publique France compte 400 à 600 cas de listériose invasive déclarés par an en France, et des décès dans environ 20 % de ces cas.",
          "Les aliments en cause sont surtout des produits consommés crus ou peu cuits : charcuteries, fromages au lait cru, poissons fumés ou marinés.",
        ],
      },
      {
        titre: "Symptômes et délai d'apparition",
        paragraphes: [
          "Les premiers signes sont le plus souvent de la fièvre et des courbatures, comme une grippe. Dans les formes graves, l'infection touche le système nerveux (maux de tête, fièvre, nausées, vomissements) ou le sang (fièvre, frissons).",
          "Le délai est long et variable. Selon l'Institut Pasteur, il va de quelques heures à 4 jours pour la forme digestive, de quelques jours pour les formes graves, et jusqu'à 1 à 2 mois chez la femme enceinte. C'est pourquoi un rappel peut concerner un produit mangé il y a plusieurs semaines.",
        ],
      },
      {
        titre: "Qui est le plus exposé ?",
        paragraphes: [
          "Les femmes enceintes, les nouveau-nés, les personnes âgées et les personnes dont les défenses immunitaires sont affaiblies (traitement, maladie). Pendant la grossesse, la mère peut n'avoir qu'une petite fièvre alors que l'infection menace le bébé : fausse couche, accouchement prématuré, infection du nouveau-né.",
          "Toute fièvre inexpliquée chez une femme enceinte justifie une consultation médicale en urgence (sante.fr).",
        ],
      },
      {
        titre: "Vous avez mangé un produit rappelé ?",
        liste: [
          "Sans symptôme : pas besoin de consulter ni de prendre un traitement par précaution. Surveillez l'apparition de fièvre ou de maux de tête pendant les 2 mois qui suivent.",
          "En cas de fièvre, seule ou avec maux de tête, consultez votre médecin en lui signalant ce que vous avez mangé et quand.",
          "Femme enceinte : consultez en urgence au moindre épisode de fièvre.",
        ],
      },
      {
        titre: "Les bons gestes à la maison",
        liste: [
          "Réfrigérateur à 4 °C au plus, nettoyé toutes les deux semaines avec un produit javellisé.",
          "Restes et plats préparés : pas plus de 3 jours, et réchauffés à cœur (plus de 70 °C) avant de les manger.",
          "Viandes et poissons bien cuits ; légumes et herbes aromatiques bien lavés ; aliments crus et cuits séparés.",
          "Pendant la grossesse, éviter : fromages au lait cru (surtout à pâte molle), croûtes de fromage, fromage râpé, charcuteries (jambon, pâté, rillettes, foie gras, produits en gelée), poissons fumés, coquillages crus, tarama, surimi, graines germées crues.",
        ],
      },
    ],
    sources: [
      { nom: `${SPF} — Listériose, la maladie`, url: "https://www.santepubliquefrance.fr/listeriose/la-maladie", maj: "page mise à jour le 19 septembre 2025" },
      { nom: "Institut Pasteur — Listériose, fiche maladie", url: "https://www.pasteur.fr/fr/centre-medical/fiches-maladies/listeriose", maj: "page mise à jour en avril 2024" },
      { nom: "Santé.fr — Listériose", url: "https://www.sante.fr/listeriose-1", maj: "page mise à jour le 13 août 2026" },
    ],
    relu: "2026-12-25",
  },

  salmonella: {
    titre: "Salmonellose : symptômes, délais et bons gestes",
    sections: [
      {
        titre: "Qu'est-ce que la salmonellose ?",
        paragraphes: [
          "Une infection digestive due à des bactéries, les salmonelles, que l'on attrape le plus souvent en mangeant un aliment d'origine animale contaminé, cru ou peu cuit : viandes hachées, volailles, certaines charcuteries, œufs crus, fromages au lait cru. Plus rarement, des fruits et légumes crus sont en cause. Elle est différente de la fièvre typhoïde.",
        ],
      },
      {
        titre: "Symptômes et délai d'apparition",
        paragraphes: [
          "Une gastro-entérite qui commence brutalement : douleurs au ventre, diarrhée, nausées, vomissements, souvent de la fièvre et des maux de tête. Les signes apparaissent en moyenne 12 à 72 heures après le repas, et la diarrhée dure souvent plusieurs jours.",
          "La maladie guérit le plus souvent seule et la mortalité est faible chez l'adulte en bonne santé, mais des complications sont possibles (infection du sang notamment).",
        ],
      },
      {
        titre: "Qui est le plus exposé ?",
        paragraphes: [
          "Les jeunes enfants, les personnes âgées, les femmes enceintes, les malades et les personnes immunodéprimées, chez qui la déshydratation et les complications sont plus à craindre.",
        ],
      },
      {
        titre: "Vous avez mangé un produit rappelé ?",
        liste: [
          "Sans symptôme dans les 3 jours qui suivent : rien à faire de particulier.",
          "En cas de symptômes, buvez beaucoup pour éviter la déshydratation, et consultez votre médecin en lui signalant ce que vous avez mangé, surtout pour un jeune enfant, une personne âgée ou fragile.",
        ],
      },
      {
        titre: "Les bons gestes à la maison",
        liste: [
          "Viandes hachées et volailles toujours bien cuites.",
          "Œufs gardés au réfrigérateur et consommés dans les 2 semaines ; pas de préparations à base d'œufs crus (mayonnaise, mousse au chocolat maison) pour les personnes fragiles.",
          "Mains lavées après avoir touché des aliments crus, et après un contact avec des reptiles ou autres animaux de compagnie exotiques.",
        ],
      },
    ],
    sources: [
      { nom: `${SPF} — Salmonellose, la maladie`, url: "https://www.santepubliquefrance.fr/salmonellose/la-maladie", maj: "page mise à jour le 4 septembre 2026" },
      RAPPELCONSO,
    ],
    relu: "2026-12-25",
  },

  "clostridium-botulinum": {
    titre: "Botulisme : symptômes, urgence et bons gestes",
    sections: [
      {
        titre: "Qu'est-ce que le botulisme ?",
        paragraphes: [
          "Une intoxication due à une toxine produite par une bactérie, Clostridium botulinum, qui se développe sans air, dans des conserves ou des salaisons mal préparées. Le botulisme est rare mais grave : Santé publique France a identifié 74 foyers entre 2018 et 2024, soit 122 malades, dont 107 ont été hospitalisés.",
          "En France, les aliments les plus souvent en cause sont les salaisons et charcuteries faites à la maison, et les conserves familiales ou artisanales.",
        ],
      },
      {
        titre: "Symptômes et délai d'apparition",
        paragraphes: [
          "Une atteinte des nerfs, sans fièvre : vision floue ou double, paupières qui tombent, bouche sèche, difficulté à avaler ou à parler, parfois troubles digestifs. Puis une paralysie qui gagne le corps de haut en bas, des deux côtés, et peut atteindre la respiration.",
          "Les signes apparaissent en moyenne 12 à 72 heures après le repas, parfois dès 2 heures et jusqu'à 8 jours.",
        ],
      },
      {
        titre: "Vous avez mangé un produit rappelé ?",
        liste: [
          "Au moindre de ces signes, appelez le 15 ou rendez-vous aux urgences en signalant le produit consommé : un traitement (antitoxine) est plus utile s'il est donné tôt.",
          "Ne goûtez jamais un produit rappelé pour vérifier s'il est bon.",
          "Gardez l'emballage : il aide les médecins et les autorités à retrouver l'origine.",
        ],
      },
      {
        titre: "Les bons gestes à la maison",
        liste: [
          "Pour les conserves et salaisons faites à la maison, suivez des méthodes éprouvées (stérilisation, salage suffisant).",
          "La toxine est détruite par la chaleur : 10 minutes d'ébullition suffisent, d'après Santé publique France. Mais un produit rappelé ne doit pas être consommé, même cuit.",
        ],
      },
    ],
    sources: [
      { nom: `${SPF} — Botulisme, la maladie`, url: "https://www.santepubliquefrance.fr/botulisme/la-maladie", maj: "page mise à jour le 30 juillet 2025" },
      RAPPELCONSO,
    ],
    relu: "2026-12-25",
  },

  "escherichia-coli": {
    titre: "E. coli : symptômes, enfants et bons gestes",
    sections: [
      {
        titre: "Pourquoi certaines E. coli sont-elles dangereuses ?",
        paragraphes: [
          "La plupart des bactéries E. coli sont sans danger. Certaines souches, dites STEC, produisent une toxine qui peut provoquer chez le jeune enfant un syndrome hémolytique et urémique (SHU), une atteinte grave des reins. C'est la principale cause d'insuffisance rénale aiguë chez l'enfant de moins de 3 ans en France : Santé publique France compte en moyenne 150 cas de SHU chez l'enfant chaque année depuis 10 ans. La mortalité est inférieure à 1 %, mais le risque de séquelles à long terme est important.",
        ],
      },
      {
        titre: "Symptômes",
        paragraphes: [
          "La maladie commence par des douleurs au ventre et des diarrhées, souvent glaireuses et sanglantes, parfois simples. Chez certains enfants, le SHU apparaît ensuite.",
        ],
      },
      {
        titre: "Les aliments en cause",
        paragraphes: [
          "Surtout la viande de bœuf, en particulier hachée, et le lait et les produits laitiers non pasteurisés. Aussi le jus de pomme non pasteurisé, les légumes crus, l'eau non traitée et le contact avec des vaches, moutons ou chèvres.",
        ],
      },
      {
        titre: "Vous avez mangé un produit rappelé ?",
        liste: [
          "Si un enfant a de la diarrhée, surtout avec du sang, après avoir mangé le produit, consultez rapidement un médecin en signalant ce qu'il a mangé.",
          "Sans symptôme, rien à faire, sinon surveiller les jours qui suivent.",
        ],
      },
      {
        titre: "Les bons gestes à la maison",
        liste: [
          "Viande hachée et préparations à base de viande hachée bien cuites à cœur (70 °C), jamais rosées, surtout pour les enfants.",
          "Pas de lait cru ni de fromage au lait cru pour les enfants de moins de 5 ans.",
          "Mains lavées avant de cuisiner et après avoir touché de la viande crue ; légumes bien lavés.",
        ],
      },
    ],
    sources: [
      { nom: `${SPF} — Syndrome hémolytique et urémique pédiatrique, la maladie`, url: "https://www.santepubliquefrance.fr/syndrome-hemolytique-et-uremique-pediatrique/la-maladie", maj: "page mise à jour le 30 octobre 2025" },
      RAPPELCONSO,
    ],
    relu: "2026-12-25",
  },

  "allergene-non-declare": {
    titre: "Allergène non déclaré : qui est concerné, que faire",
    sections: [
      {
        titre: "De quoi s'agit-il ?",
        paragraphes: [
          "Le produit contient un ingrédient allergisant qui ne figure pas sur l'étiquette, souvent après une erreur d'emballage ou une contamination sur la chaîne de fabrication. Pour une personne allergique à cet ingrédient, il peut provoquer une réaction grave. Pour les autres, il ne présente pas de risque particulier.",
          "Le règlement européen n° 1169/2011, dit INCO, impose d'indiquer sur l'étiquette 14 allergènes :",
        ],
        liste: [
          "céréales contenant du gluten (blé, seigle, orge, avoine, épeautre, kamut)",
          "crustacés ; mollusques ; poissons",
          "œufs ; lait (y compris le lactose)",
          "arachides ; fruits à coque (amande, noisette, noix, cajou, pécan, macadamia, noix du Brésil, pistache…)",
          "soja ; céleri ; moutarde ; graines de sésame ; lupin",
          "sulfites (anhydride sulfureux) au-delà de 10 mg par kilo ou par litre",
        ],
      },
      {
        titre: "Quels risques ?",
        paragraphes: [
          "Chez une personne allergique, les réactions vont de l'urticaire à l'œdème de Quincke (gonflement du visage, de la gorge) et au choc anaphylactique, qui peut être mortel.",
        ],
      },
      {
        titre: "Vous avez ce produit ?",
        liste: [
          "La fiche de rappel précise quel allergène manque sur l'étiquette : vérifiez-le avant tout.",
          "Si vous, ou une personne qui mange chez vous, êtes allergique à cet ingrédient : ne consommez pas le produit et rapportez-le au magasin.",
          "Sinon, vous pouvez le consommer sans risque particulier, ou le rapporter pour être remboursé.",
          "En cas de gêne pour respirer, de gonflement du visage ou de malaise après l'avoir mangé, appelez le 15.",
        ],
      },
    ],
    sources: [
      { nom: "Service-public.fr — Quels allergènes doivent être mentionnés sur un produit alimentaire ?", url: "https://entreprendre.service-public.gouv.fr/vosdroits/F32192", maj: "page vérifiée le 23 octobre 2025" },
      { nom: "Santé.fr — Allergènes alimentaires (DGCCRF)", url: "https://www.sante.fr/allergenes-alimentaires" },
      RAPPELCONSO,
    ],
    relu: "2026-12-25",
  },
};
