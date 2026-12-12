import type { ReferenceQuery } from '#shared/types/search'

/**
 * Jeu de requêtes de référence (ADR 0002, décision 8), éprouvé sur le seed `full`
 * (`database/seeders/product_seeder.ts`). Il se rejoue à chaque changement du
 * pipeline de recherche — texte vectorisé, modèle d'embeddings, ratio sémantique,
 * quantification — par `node ace search:evaluate`.
 *
 * Chaque requête dit ce qu'elle éprouve (`kind`) et ce qu'elle doit renvoyer :
 *
 * - `rank: N` : les fiches attendues doivent occuper les `N` premières places. C'est
 *   la forme des requêtes par mots-clés : une recherche **hybride** complète la
 *   liste avec les voisins sémantiques qui passent le seuil de pertinence, donc
 *   « exactement ces fiches » ne peut être exigé que de ce qui est filtré ;
 * - `exact` : le résultat doit être **exactement** `expected`. Réservé aux requêtes
 *   à filtres (catégorie, facettes) : un filtre est strict, il garantit le ET quoi
 *   que le sémantique ajoute — c'est la propriété que le produit promet ;
 * - `requiresEmbeddings` : sens seulement avec des vecteurs — ignorée tant que
 *   l'embedder est coupé.
 *
 * Le seed compte douze fiches : sept bilingues FR/EN, cinq rédigées dans une
 * seule langue (fr, en, de, es, it). Toutes portent leur nom dans les neuf
 * langues du site, comme l'écrit la traduction automatique des noms.
 */
export const REFERENCE_QUERIES: ReferenceQuery[] = [
  {
    id: 'kw-crayon',
    kind: 'keyword',
    query: 'crayon',
    expected: ['crayon-hb-bleu', 'crayon-aquarelle-bleu', 'crayon-hb-rouge'],
    rank: 3,
  },
  {
    id: 'kw-stylo-bille',
    kind: 'keyword',
    query: 'stylo bille',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
  },
  {
    id: 'kw-tote-bag',
    kind: 'keyword',
    query: 'tote bag',
    expected: ['sac-coton-bleu'],
    rank: 1,
  },
  {
    // Champs cherchables ajoutés avec la barre de recherche globale : la marque…
    id: 'kw-marque',
    kind: 'keyword',
    query: 'EuroCaps',
    expected: ['casquette-6-panneaux-marine'],
    rank: 1,
  },
  {
    // … et un terme absent du nom, porté par les mots-clés et la description.
    id: 'kw-mot-cle',
    kind: 'keyword',
    query: 'baseball',
    expected: ['casquette-6-panneaux-marine'],
    rank: 1,
  },
  {
    // Une requête en anglais trouve des fiches saisies en français et en anglais :
    // le document porte les noms de toutes les langues dans un même attribut.
    id: 'multi-pencil-en',
    kind: 'multilingual',
    query: 'pencil',
    expected: ['crayon-hb-bleu', 'crayon-aquarelle-bleu', 'crayon-hb-rouge'],
    rank: 3,
  },
  {
    id: 'typo-crayon',
    kind: 'typo',
    query: 'cryaon',
    expected: ['crayon-hb-bleu', 'crayon-aquarelle-bleu', 'crayon-hb-rouge'],
    rank: 3,
  },
  {
    id: 'typo-ballpoint',
    kind: 'typo',
    query: 'ballpoit pen',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
  },
  {
    // Le ET fiable : catégorie « crayon » ET couleur « bleu » ne renvoie que les
    // crayons bleus — ni le stylo bleu, ni le sac bleu, quoi que le sémantique ajoute.
    id: 'et-crayon-bleu',
    kind: 'criteria',
    query: 'crayon',
    category: 'crayon',
    attributes: [{ attribute: 'color', value: 'blue' }],
    expected: ['crayon-hb-bleu', 'crayon-aquarelle-bleu'],
    exact: true,
  },
  {
    id: 'et-bleu-coton',
    kind: 'criteria',
    query: 'bleu',
    attributes: [
      { attribute: 'color', value: 'blue' },
      { attribute: 'material', value: 'cotton' },
    ],
    expected: ['sac-coton-bleu'],
    exact: true,
  },
  {
    id: 'et-bleu-stylo',
    kind: 'criteria',
    query: 'bleu',
    category: 'stylo',
    attributes: [{ attribute: 'color', value: 'blue' }],
    expected: ['stylo-bille-bleu'],
    exact: true,
  },
  {
    // Aucun crayon noir : le filtre ne laisse rien passer, même si le mot-clé existe
    // et que d'autres fiches noires existent (le stylo noir n'est pas un crayon).
    id: 'et-crayon-noir-vide',
    kind: 'criteria',
    query: 'crayon',
    category: 'crayon',
    attributes: [{ attribute: 'color', value: 'black' }],
    expected: [],
    exact: true,
  },
  {
    // Sans mot en commun avec les fiches : seul le sémantique peut les rapprocher.
    // Les deux stylos doivent précéder le reste.
    id: 'sem-ecrire',
    kind: 'semantic',
    query: 'something to write with',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'sem-es-boligrafo-azul',
    kind: 'semantic',
    query: 'bolígrafo azul',
    expected: ['stylo-bille-bleu'],
    rank: 3,
    requiresEmbeddings: true,
  },
  // ---------------------------------------------------------------------------
  // Entre langues : la fiche attendue est rédigée dans une autre langue que la
  // requête (fiches monolingues du seed, ou bilingues FR/EN cherchées dans une
  // troisième langue). Elles passent grâce aux noms traduits dans les langues du
  // site, cherchables et vectorisés : sans eux, 18 de ces requêtes échouent.
  // Puis nuances (synonymes, tournures) et demandes vagues, qui ne nomment pas
  // le produit : la fiche attendue doit figurer dans les trois premières.
  // Limites mesurées, hors du jeu : `docs/search.md`, « Entre langues ».
  // ---------------------------------------------------------------------------
  {
    id: 'x-de-kugelschreiber',
    kind: 'multilingual',
    query: 'Kugelschreiber',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-pt-caneta',
    kind: 'multilingual',
    query: 'caneta esferográfica',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-pl-dlugopis',
    kind: 'multilingual',
    query: 'długopis',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-it-matita',
    kind: 'multilingual',
    query: 'matita',
    expected: ['crayon-hb-bleu', 'crayon-aquarelle-bleu', 'crayon-hb-rouge'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    // « aquarelpotlood » est un mot composé : Meilisearch ne le découpe pas, le
    // crayon aquarelle n'est donc pas exigé.
    id: 'x-nl-potlood',
    kind: 'multilingual',
    query: 'potlood',
    expected: ['crayon-hb-bleu', 'crayon-hb-rouge'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    // « blyertspenna » désigne le crayon graphite : le crayon aquarelle
    // (« akvarellpenna ») n'en est pas un.
    id: 'x-sv-blyertspenna',
    kind: 'multilingual',
    query: 'blyertspenna',
    expected: ['crayon-hb-bleu', 'crayon-hb-rouge'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-fr-gourde',
    kind: 'multilingual',
    query: 'gourde',
    expected: ['trinkflasche-edelstahl', 'gourde-sport-tritan'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-en-water-bottle',
    kind: 'multilingual',
    query: 'water bottle',
    expected: ['trinkflasche-edelstahl', 'gourde-sport-tritan'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-de-trinkflasche',
    kind: 'multilingual',
    query: 'Trinkflasche',
    expected: ['trinkflasche-edelstahl', 'gourde-sport-tritan'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-es-botella',
    kind: 'multilingual',
    query: 'botella de agua',
    expected: ['trinkflasche-edelstahl', 'gourde-sport-tritan'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'x-fr-carnet',
    kind: 'multilingual',
    query: 'carnet de notes',
    expected: ['cuaderno-reciclado-a5'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-en-notebook',
    kind: 'multilingual',
    query: 'notebook',
    expected: ['cuaderno-reciclado-a5'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-de-notizbuch',
    kind: 'multilingual',
    query: 'Notizbuch',
    expected: ['cuaderno-reciclado-a5'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-fr-parapluie',
    kind: 'multilingual',
    query: 'parapluie',
    expected: ['ombrello-pieghevole-nero'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-en-umbrella',
    kind: 'multilingual',
    query: 'umbrella',
    expected: ['ombrello-pieghevole-nero'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-de-regenschirm',
    kind: 'multilingual',
    query: 'Regenschirm',
    expected: ['ombrello-pieghevole-nero'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-es-paraguas',
    kind: 'multilingual',
    query: 'paraguas',
    expected: ['ombrello-pieghevole-nero'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-fr-tasse',
    kind: 'multilingual',
    query: 'tasse à café',
    expected: ['white-ceramic-mug'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-de-kaffeebecher',
    kind: 'multilingual',
    query: 'Kaffeebecher',
    expected: ['white-ceramic-mug'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-it-tazza',
    kind: 'multilingual',
    query: 'tazza',
    expected: ['white-ceramic-mug'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-es-gorra',
    kind: 'multilingual',
    query: 'gorra',
    expected: ['casquette-6-panneaux-marine'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-sv-keps',
    kind: 'multilingual',
    query: 'keps',
    expected: ['casquette-6-panneaux-marine'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-de-stofftasche',
    kind: 'multilingual',
    query: 'Stofftasche',
    expected: ['sac-coton-bleu'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'x-es-bolsa-tela',
    kind: 'multilingual',
    query: 'bolsa de tela',
    expected: ['sac-coton-bleu'],
    rank: 1,
    requiresEmbeddings: true,
  },
  {
    id: 'nuance-bouteille-isotherme',
    kind: 'semantic',
    query: 'bouteille isotherme',
    expected: ['trinkflasche-edelstahl'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'nuance-thermos',
    kind: 'semantic',
    query: 'thermos',
    expected: ['trinkflasche-edelstahl'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'nuance-couvre-chef',
    kind: 'semantic',
    query: 'couvre-chef',
    expected: ['casquette-6-panneaux-marine'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'nuance-cabas',
    kind: 'semantic',
    query: 'cabas réutilisable',
    expected: ['sac-coton-bleu'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'vague-pluie',
    kind: 'semantic',
    query: 'se protéger de la pluie',
    expected: ['ombrello-pieghevole-nero'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'vague-notes-reunion',
    kind: 'semantic',
    query: 'prendre des notes en réunion',
    expected: ['cuaderno-reciclado-a5'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    id: 'vague-de-schreiben',
    kind: 'semantic',
    query: 'etwas zum Schreiben',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 2,
    requiresEmbeddings: true,
  },
  {
    id: 'vague-hydratation-sport',
    kind: 'semantic',
    query: 'rester hydraté pendant le sport',
    expected: ['gourde-sport-tritan'],
    rank: 3,
    requiresEmbeddings: true,
  },
  {
    // Jeu image (ADR 0007) : un texte projeté dans l'espace des images doit
    // retrouver les fiches dont la photo le montre. Ignorée tant que la similarité
    // visuelle est éteinte ou que ces fiches n'ont pas d'image vectorisée (le seed
    // n'a pas de photos : à éprouver sur de vraies fiches). Les requêtes « une
    // fiche se retrouve par sa propre image » sont dérivées de l'index
    // (`SearchEvaluationService#selfImageQueries`).
    id: 'img-texte-stylo',
    kind: 'image',
    query: 'stylo bille',
    expected: ['stylo-bille-bleu', 'stylo-bille-noir'],
    rank: 3,
  },
  {
    id: 'img-texte-sac',
    kind: 'image',
    query: 'tote bag en coton',
    expected: ['sac-coton-bleu'],
    rank: 2,
  },
]
