# Bouton pour afficher le mot de passe saisi

> Date : 2026-12-07

Tout champ `BaseInput` de `type="password"` porte désormais, à droite du cadre,
un bouton œil (icônes lucide `Eye` / `EyeOff`) qui bascule la saisie entre
masquée et visible. Comme les 11 champs mot de passe de l'application passent
par `BaseInput`, ils en bénéficient tous sans modification : connexion,
inscription (acheteur et agence), réinitialisation, changement de mot de passe
et suppression du compte.

- Le bouton est de `type="button"` (il ne soumet pas le formulaire), désactivé
  quand le champ l'est, et relié au champ par `aria-controls`.
- Son libellé accessible (`aria-label` et `title`) suit l'état :
  `common.passwordVisibility.show` / `common.passwordVisibility.hide`, ajoutées
  dans les 9 langues.
- La saisie revient masquée à chaque nouveau rendu de la page (l'état n'est pas
  mémorisé).

Tests : `tests/inertia/base_input_password.spec.ts` (état initial, bascule,
champ désactivé, absence du bouton hors mot de passe).
