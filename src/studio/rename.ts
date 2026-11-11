// Renaming a design: the rules and copy. Pure: no ECS. The server takes 1 to 120 characters after trimming.

export const MAX_NAME = 120
export const RENAME_LABEL = 'Rename'
export const SAVE_LABEL = 'Save'
export const CANCEL_LABEL = 'Cancel'
export const NAME_EMPTY = 'Give the design a name.'
export const NAME_TOO_LONG = 'Names can be up to 120 characters.'

/** Why `name` can't be saved, or null when it can. */
export function renameError(name: string): string | null {
  const n = name.trim()
  if (!n) return NAME_EMPTY
  if (n.length > MAX_NAME) return NAME_TOO_LONG
  return null
}
