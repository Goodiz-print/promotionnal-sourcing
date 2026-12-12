import type { SpecDecisions } from '#shared/types/catalogue_spec'

const PENS = 'ecriture-stylos-bille-roller-gel'
const BOTTLES = 'boissons-gourdes-et-bouteilles'
const CAPS = 'casquettes-chapeaux-casquettes'
const HEADWEAR_SIZE = 'taille-couvre-chef'

/**
 * Décisions prises à la main sur les classeurs du référentiel (11 déc. 2026),
 * en attendant la relecture de Virgile. Tout le reste se déduit des lignes par
 * `shared/helpers/catalogue_spec.ts` : un oui/non, un nombre ou un texte est
 * partagé par libellé et unité, une liste est propre à sa sous-catégorie.
 *
 * Règle intangible : aucun slug déjà en base n'est renommé ni supprimé.
 */
export const SPEC_DECISIONS: SpecDecisions = {
  // Une seule liste fermée de matières : ces champs ne créent pas d'attribut,
  // ils rattachent `material` à la sous-catégorie.
  materialLabels: ['Matière', 'Composition'],

  // Libellés de matière absents de la liste fermée (ni libellé ni synonyme).
  // Un slug = synonyme sans ambiguïté, ajouté à la matière. `null` = en attente
  // de Virgile : rien n'est créé, rien n'est rattaché.
  materialSynonyms: {
    '100 % coton': 'cotton',
    'Coton brossé': 'cotton',
    'Papier kraft': 'paper',
    'Métal': 'metal',
    'Bambou (habillage)': null,
    'Bambou / fibre': null,
    'Émail': null,
    'Cuir / PU': null,
    'ABS / PC (trolleys)': null,
    'Coton / polyester': null,
    'Polyester technique': null,
    'Tri-blend': null,
    'Lin / chanvre': null,
    'Polaire': null,
    'Polyester / élasthanne': null,
    'Mesh / polyester': null,
    'Lin': null,
    'Paille': null,
    'Carton recyclé': null,
    'Tissu': null,
    'Sherpa': null,
    'TPE': null,
    'PVC': null,
    'Caoutchouc': null,
    'Satin': null,
    'Tubulaire': null,
    'Tyvek': null,
    'Mousse PU': null,
    'Textile': null,
    'Cire': null,
  },

  labelAliases: { 'Isotherme (double paroi)': 'Isotherme' },

  // Même concept et mêmes valeurs d'une sous-catégorie à l'autre : un seul
  // attribut, dont la liste réunit celles des lignes.
  sharedListLabels: ['Genre', 'Âge minimum', 'Coupe', 'Type de maille', 'Étanchéité', 'Manches'],

  // Attributs partagés au slug imposé (slugs déjà en base, taille commune).
  sharedSlugs: {
    'Stylet tactile': 'touch-stylus',
    'Isotherme': 'insulated',
    'Contenance|ml': 'bottle-capacity',
    'Grammage|g/m²': 'cap-weight',
    'Tailles disponibles': 'size',
  },

  // Listes d'une sous-catégorie au slug imposé : slugs déjà en base, et la
  // taille des couvre-chefs, commune aux trois sous-catégories.
  categorySlugs: {
    [`${PENS}|Type d'encre`]: 'ink-type',
    [`${PENS}|Couleur d'encre`]: 'ink-color',
    [`${PENS}|Mécanisme`]: 'pen-mechanism',
    [`${BOTTLES}|Type de bouchon`]: 'bottle-cap',
    [`${CAPS}|Nombre de panneaux`]: 'cap-panels',
    [`${CAPS}|Type`]: 'cap-type',
    [`${CAPS}|Fermeture`]: 'cap-closure',
    [`${CAPS}|Taille`]: HEADWEAR_SIZE,
    'casquettes-chapeaux-bonnets|Taille': HEADWEAR_SIZE,
    'casquettes-chapeaux-chapeaux-et-bobs|Taille': HEADWEAR_SIZE,
  },

  fixedAttributes: {
    // Attribut de taille commun avec l'intégration Midocean : slug et valeurs
    // fixés par contrat, le premier chantier arrivé le crée.
    size: {
      slug: 'size',
      name: 'Tailles disponibles',
      isMultiple: true,
      values: [
        { slug: 'xxs', label: 'XXS' },
        { slug: 'xs', label: 'XS' },
        { slug: 's', label: 'S' },
        { slug: 'm', label: 'M' },
        { slug: 'l', label: 'L' },
        { slug: 'xl', label: 'XL' },
        { slug: '2xl', label: '2XL', synonyms: ['XXL'] },
        { slug: '3xl', label: '3XL' },
        { slug: '4xl', label: '4XL' },
        { slug: '5xl', label: '5XL' },
        { slug: 'kids', label: 'Tailles enfant' },
      ],
      valueAliases: { 'tailles enfant': 'kids' },
    },
  },

  variantAxisSlugs: ['color', 'color-shade', 'size'],
}

/** Attributs à plusieurs valeurs par produit mais filtrés en OU (couleur, matière). */
export const MULTIPLE_ANY_SLUGS: readonly string[] = ['color', 'color-shade', 'material']
