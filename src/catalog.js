// Wire and simulation APIs still use slots. Content and new saves reference
// stable IDs so an insertion cannot silently select a different entry.
export function checkIds(items, kind) {
  const seen = new Set()
  for (const { id } of items) {
    if (typeof id !== 'string' || !/^[a-z][a-zA-Z0-9-]*$/.test(id) || seen.has(id))
      throw new Error(`Invalid or duplicate ${kind} ID: ${id}`)
    seen.add(id)
  }
  return items
}

export function indexById(items, id) {
  if (typeof id !== 'string') throw new Error('Expected a catalog ID')
  const index = items.findIndex((item) => item.id === id)
  if (index < 0) throw new Error(`Unknown catalog ID: ${id}`)
  return index
}

// Optional picks use null for the default and -1 for an explicitly empty slot.
export const savedId = (items, slot) => (slot == null || slot === -1 ? slot : items[slot].id)
export const savedSlot = (items, id) => (id == null || id === -1 ? id : indexById(items, id))
