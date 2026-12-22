// The build embeds just the validated sheet. Node tests read the same CSV directly.
import messages from '../scripts/localization.mjs'

const preference = 'pencilbox.language'
const supported = ['zh', 'en']
function readLanguage() {
  const hash = globalThis.location?.hash
  if (hash === '#lang=en' || hash === '#lang=zh') return hash.slice(6)
  try {
    const saved = globalThis.window?.localStorage.getItem(preference)
    if (supported.includes(saved)) return saved
  } catch {
    // Some file viewers do not provide storage.
  }
  return 'zh'
}
export const language = readLanguage()

export function translate(locale, key, params = {}) {
  const row = messages[key]
  if (!Object.hasOwn(messages, key)) throw new Error('Unknown localization key ' + key)
  const value = row[locale] ?? row.zh
  if (!value.includes('{')) return value
  return value.replace(/\{(\w+)\}/g, (_, name) => {
    if (!Object.hasOwn(params, name)) throw new Error('Missing ' + name + ' for ' + key)
    return params[name]
  })
}
export const t = (key, params) => translate(language, key, params)

// Translate text nodes in place so icons, keyboard hints and element IDs survive.
export function localizePage(params) {
  document.documentElement.lang = language === 'zh' ? 'zh-CN' : language
  document.title = t('app.title')
  const fill = (text) => text.replace(/\{\{([\w.-]+)\}\}/g, (_, key) => t(key, params))
  function visit(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.data.includes('{{')) node.data = fill(node.data)
      return
    }
    if (node.nodeName === 'SCRIPT' || node.nodeName === 'STYLE') return
    for (const attr of node.attributes ?? []) {
      if (attr.value.includes('{{')) attr.value = fill(attr.value)
    }
    for (const child of (node instanceof HTMLTemplateElement ? node.content : node).childNodes) visit(child)
  }
  visit(document.body)
  const round = document.getElementById('round')
  const [before, after] = t('hud.round', { round: '|' }).split('|')
  round.before(before)
  round.after(after)
  // Only offered at home. Rebuild catalog strings and cached canvas textures together.
  const next = language === 'zh' ? 'en' : 'zh'
  const button = document.getElementById('language')
  button.textContent = translate(next, 'app.language')
  button.lang = next
  button.onclick = () => {
    try {
      localStorage.setItem(preference, next)
      if (location.hash.startsWith('#lang=')) location.hash = ''
    } catch {
      location.hash = 'lang=' + next
    }
    location.reload()
  }
}
