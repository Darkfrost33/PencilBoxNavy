import campaign from '../data/campaign.json' with { type: 'json' }
import arenas from '../data/arenas.json' with { type: 'json' }
import messages from './localization.mjs'

// Keep shared pilot slots and free-play maps identical in both editions.
// Only the campaign, tournament boards and specialist ships belong to the Cup.
export function gameEdition(development) {
  const worldCup = development
  const features = { development, worldCup }
  const omitted = new Set()
  if (!development) omitted.add('dev')
  if (!worldCup) {
    for (const group of ['international', 'cup', 'naval']) omitted.add(group)
    for (const stage of campaign.international.stages) omitted.add('stage.' + stage.id)
    for (const arena of arenas) if (arena.tournament) omitted.add('arena.' + arena.id)
  }
  const text = Object.fromEntries(Object.entries(messages).filter(([key]) => {
    const [group, id] = key.split('.')
    return !omitted.has(group) && !omitted.has(group + '.' + id)
  }))
  const json = (value) => ({ loader: 'json', contents: JSON.stringify(value) })
  return {
    // Native Node imports see neither restriction. Inline both at each use so
    // the bundler can discard unreachable screens and their module imports.
    define: { 'import.meta.release': String(!development), 'import.meta.schoolOnly': String(!worldCup) },
    template(html) {
      return html.replace(/<button data-requires="(\w+)"([\s\S]*?<\/button>)/g, (_, feature, button) => {
        if (!Object.hasOwn(features, feature)) throw new Error('Unknown build feature: ' + feature)
        return features[feature] ? '<button' + button : ''
      })
    },
    plugin: {
      name: 'game-edition',
      setup(builder) {
        builder.onLoad({ filter: /[\\/]scripts[\\/]localization\.mjs$/ }, () => json(text))
        if (worldCup) return
        builder.onLoad({ filter: /[\\/]data[\\/]campaign\.json$/ }, () => json({ ...campaign, international: null }))
        builder.onLoad({ filter: /[\\/]data[\\/]arenas\.json$/ }, () => json(arenas.filter(a => !a.tournament)))
        builder.onLoad({ filter: /[\\/]data[\\/]naval\.json$/ }, () => json([]))
        builder.onLoad({ filter: /[\\/]styles[\\/]cup\.css$/ }, () => ({ loader: 'css', contents: '' }))
      },
    },
  }
}
