import messages from './localization.mjs'

// The debug build adds a console without changing the campaign or combat rules.
export function gameEdition(development) {
  const text = Object.fromEntries(Object.entries(messages).filter(([key]) =>
    development || !key.startsWith('dev.') && key !== 'home.developer'))
  const json = (value) => ({ loader: 'json', contents: JSON.stringify(value) })
  return {
    define: { 'import.meta.release': String(!development) },
    template(html) {
      return html.replace(/<button data-requires="(\w+)"([\s\S]*?<\/button>)/g, (_, feature, button) => {
        if (feature !== 'development') throw new Error('Unknown build feature: ' + feature)
        return development ? '<button' + button : ''
      })
    },
    plugin: {
      name: 'game-edition',
      setup(builder) {
        builder.onLoad({ filter: /[\\/]scripts[\\/]localization\.mjs$/ }, () => json(text))
      },
    },
  }
}
