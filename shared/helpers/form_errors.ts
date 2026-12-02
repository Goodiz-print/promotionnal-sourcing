/**
 * Erreur de validation d'un champ tableau : celle du champ lui-même, sinon la
 * première d'un de ses éléments (`field.0.key`…). Sert aux formulaires Inertia
 * qui n'affichent qu'un message pour toute la liste.
 */
export function arrayFieldError(
  errors: Partial<Record<string, string>>,
  field: string
): string | undefined {
  if (errors[field]) return errors[field]
  const key = Object.keys(errors).find((name) => name.startsWith(`${field}.`))
  return key ? errors[key] : undefined
}
