import campaign from '../data/campaign.json' with { type: 'json' }
import { savedId, savedSlot } from './catalog.js'
import { FLEET } from './fleet.js'
import { CLASS, AMMO } from './roster.js'
import { editions } from './editions.js'
import { t } from './i18n.js'
import { createSaveStore } from './save-store.js'
import {
  availableGear, completedIds, restoreProgress, rookie, validSeason,
} from './season-progress.js'

// Keep development campaigns separate even if both builds share one origin.
export function campaignKey(id, development = !import.meta.release) {
  const key = development ? 'pencilbox.arcade.v1' : 'pencilbox.arcade.release'
  return id === 'recess' ? key : key + '.' + id
}

function references(s, convert) {
  const fields = {
    hull: convert(FLEET, s.hull),
    ammo: convert(AMMO, s.ammo),
    trait: convert(CLASS, s.trait),
  }
  if ('skin' in s) fields.skin = convert(editions, s.skin)
  return fields
}
function encodeSeason(s) {
  const stages = completedIds(s)
  const ids = { campaign: campaign.id, stages, ...references(s, savedId) }
  // Keep the version-one format readable by the original classroom release.
  return { ids, levels: s.levels, cupUnlocked: false }
}

// Unversioned development profiles used chapter counts and optional equipment IDs.
function migrateSeason(s) {
  if (s.international || s.cup || s.ids?.cup || s.cupUnlocked) throw new Error('Unsupported campaign')
  if (s.ids) {
    if (s.ids.campaign !== campaign.id) throw new Error('Unknown campaign')
    Object.assign(s, references(s.ids, savedSlot))
  }
  if (!validSeason(s)) throw new Error(t('season.invalid'))
  return encodeSeason(s)
}

function decodeSeason({ ids, levels, cupUnlocked }) {
  // Never overwrite a profile that holds progress outside the classroom.
  if (ids?.campaign !== campaign.id || cupUnlocked !== false || ids.cup !== undefined) return null
  const progress = restoreProgress(ids.stages)
  if (!progress) return null
  const s = { ...progress, levels, ...references(ids, savedSlot) }
  if (!validSeason(s)) return null
  const starter = rookie()
  const allowed = availableGear(s.cleared)
  if (!allowed.types.includes(s.hull)) s.hull = starter.hull
  if (!allowed.ammo.includes(s.ammo)) s.ammo = starter.ammo
  return s
}

const store = createSaveStore(campaignKey(campaign.id), {
  encode: encodeSeason,
  migrations: [migrateSeason],
  decode: decodeSeason,
})
export const seasonSessionOnly = () => store.sessionOnly
export const readSeason = () => store.read() ?? rookie()
export function saveSeason(s) {
  if (!validSeason(s)) throw new Error(t('season.invalid'))
  return store.write(s)
}
