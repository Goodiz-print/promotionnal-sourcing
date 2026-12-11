# ADR 0009 : filtres communs et filtres par catégorie du catalogue

- **Statut** : accepté
- **Date** : 2026-12-11
- **Complète** : ADR 0002 (recherche Meilisearch hybride)
- **Doc du chantier** : [`docs/catalogue-filters.md`](../catalogue-filters.md)

## Contexte

Virgile a livré deux classeurs qui servent de spécification aux filtres du catalogue : 12 filtres communs à tout le catalogue (dans un ordre imposé), 158 filtres propres à 45 sous-catégories et 137 champs de fiche en plus, soit 295 champs par catégorie.

Le modèle actuel (`attributes`, `attribute_values`, `category_attributes`, `category_attribute_ranges`, `product_attributes`, tables de traduction) convient. Ce qui manque :

- seuls 11 filtres sur 3 sous-catégories sont chargés ;
- rien n'écrit un nombre ni un oui / non sur un produit ;
- deux valeurs cochées dans un même filtre se combinent en ET, ce qui vide la liste dès la deuxième case ;
- sans catégorie choisie, ni la couleur ni la matière ne s'affichent ;
- une catégorie parente n'inclut pas ses sous-catégories ;
- les compteurs de catégorie ignorent les autres filtres.

## Décisions

Prises par Malo le 11 décembre 2026.

1. **Les 295 champs sont chargés d'un coup**, filtres et champs de fiche.
2. **Le formulaire fournisseur est piloté par la catégorie** : il propose les champs de la sous-catégorie du produit.
3. **Pas de moteur d'import Excel / CSV de produits** (issue #77). « Import » désigne ici le chargement du contenu des classeurs dans le référentiel.
4. **Le classeur fait foi tant que Virgile n'a pas validé**, puis l'admin reprend la main (`managed_by`, ci-dessous).
5. **OU dans un filtre, ET entre filtres.** Exception : les listes multiples (tailles disponibles…) et les certifications se combinent en ET.
6. **« Type » reste un attribut filtrable** : l'arbre des catégories reste à deux niveaux.
7. **Matière : une seule liste fermée.** Les libellés hors liste attendent Virgile.
8. **La facette « Techniques de marquage » et la case « Fabriqué en Europe » sont supprimées** de la barre. Les données des produits restent.
9. **Champs obligatoires : alerte non bloquante.**
10. **Le référentiel complet est réservé au développement et au staging**, par configuration. La production garde ses 3 sous-catégories tant que les lignes ne sont pas validées.
11. Une branche et une PR par incrément.
12. **Un seul attribut de taille** (`size`), commun avec l'intégration Midocean : `xxs`, `xs`, `s`, `m`, `l`, `xl`, `2xl` (« XXL »), `3xl`, `4xl`, `5xl`, `kids`. Le filtre lit le produit, pas la déclinaison.

## Modèle de données

Aucune table nouvelle. Uniquement des colonnes ajoutées, avec un défaut en base : les migrations passent avant la bascule, l'ancienne version de l'application tourne quelques minutes sur le nouveau schéma et écrit sans ces colonnes.

| Table                 | Colonne (défaut)                      | Rôle                                                                 |
| --------------------- | ------------------------------------- | -------------------------------------------------------------------- |
| `attributes`          | `is_multiple boolean` (`false`)       | liste multiple : un produit porte plusieurs valeurs                  |
| `attributes`          | `filter_mode varchar` (`any`)         | `any` = OU, `all` = ET entre les valeurs cochées                     |
| `attributes`          | `is_variant_axis boolean` (`false`)   | proposé sur chaque déclinaison (couleur, nuance, taille)             |
| `attributes`          | `managed_by varchar` (`admin`)        | `spec` = ligne gérée par le référentiel versionné                    |
| `attribute_values`    | `position integer` (`0`)              | ordre du classeur                                                    |
| `attribute_values`    | `managed_by varchar` (`admin`)        | idem                                                                 |
| `category_attributes` | `is_default_visible boolean` (`true`) | faux = le filtre est rangé sous « plus de filtres »                  |
| `category_attributes` | `managed_by varchar` (`admin`)        | idem                                                                 |
| `product_attributes`  | `value_boolean boolean null`          | oui / non ; une ligne absente = inconnu                              |
| `product_attributes`  | `source varchar` (`manual`)           | `feed` = écrite par un import de flux ; rétro-remplie à la migration |

`is_multiple` et `filter_mode` sont deux réglages distincts : la couleur et la matière sont multiples (un produit en porte plusieurs) mais se filtrent en OU ; les tailles disponibles se filtrent en ET.

### Contraintes sur `product_attributes`

- **Une ligne porte exactement une valeur** : `CHECK (num_nonnulls(attribute_value_id, value_number, value_string, value_boolean) = 1)`.
- **Un attribut scalaire n'a qu'une ligne par produit** : index unique partiel `(product_id, attribute_id) WHERE attribute_value_id IS NULL`. Plusieurs valeurs de liste restent permises (unicité existante `(product_id, attribute_id, attribute_value_id)`).
- `filter_mode`, `managed_by` et `source` sont bornés par un `CHECK`.

Ces contraintes sont posées hors transaction (index `CONCURRENTLY`, `CHECK` ajouté `NOT VALID` puis validé) pour ne pas bloquer les écritures des imports. La migration compte d'abord les lignes en infraction et s'arrête avec un message clair s'il y en a.

## Conséquences

- Le référentiel (attributs, valeurs, liens de catégorie) devient un jeu de données versionné, chargé par écart à chaque déploiement, sans jamais supprimer une valeur portée par un produit (incrément 2).
- La traduction des filtres en requête existe en un seul endroit, pour Meilisearch comme pour PostgreSQL (incrément 3).
- Les lignes `managed_by = spec` sont réécrites à chaque déploiement : l'admin en est averti à l'écran. La bascule `CATALOGUE_REFERENTIAL_MODE=bootstrap` rend la main à l'admin.
- Les imports de flux n'écrivent pas encore `source = feed` sur leurs nouvelles lignes : c'est le rôle du chantier des connecteurs. D'ici là, seul le rétro-remplissage de la migration le pose.

## Hypothèses en attente de validation par Virgile

Appliquées telles quelles en attendant : matières hors liste non créées (seuls les synonymes sans ambiguïté sont rapprochés) ; 13 filtres numériques sans tranches rendus par deux champs min et max ; « Dimensions » en texte = champ de fiche, pas un filtre ; « Norme » des vêtements de travail = liste propre à la sous-catégorie ; « Papier recyclé / FSC » et « Norme EN 71 » = oui / non saisis ; prix = prix unitaire le plus bas de la grille ; Europe = UE / EEE et inclut la France, origine inconnue sous aucune case ; nouveautés = 6 mois ; « Tailles enfant » = une valeur `kids` ; stock masqué ; prix par deux champs, sans curseur.
