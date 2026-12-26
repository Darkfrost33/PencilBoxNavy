import { t } from './i18n.js'
import { editions } from './editions.js'
import { attributes } from './charts.js'
import { FLEET, mobility } from './game.js'
import { AMMO, portrait } from './roster.js'
import { icon } from './icons.js'
import * as audio from './sound.js'

const cache = new Map()
export function preview(board, ammo, type = null, skin = -1) {
  const key = [type, ammo, skin].join('/')
  if (cache.has(key)) return cache.get(key)
  const image = board.preview(FLEET[type], 0, ammo, skin)
  if (cache.size >= 64) cache.delete(cache.keys().next().value)
  cache.set(key, image)
  return image
}
const steps = [
  { title: t('pick.hull'), key: 'types', icon: 'tin', list: FLEET },
  { title: t('pick.ammo'), key: 'ammo', icon: 'gum', list: AMMO },
]
export function choose(panel, board, options) {
  const { allowed, ship, save, cancel } = options
  // Keep the draft separate until the player confirms the final unlocked category.
  const kit = { types: options.hull, ammo: options.ammo, skin: options.skin }
  const last = allowed?.ammo.length === 1 ? 0 : 1
  let step = 0
  function info(index) {
    const { key, list } = steps[step]
    const item = key === 'types' ? ship(index) : list[index]
    const tip = key === 'types' ? t('pick.stats', { hp: item.hp, ...mobility(item) }) : item.desc
    return { item, tip }
  }
  panel.innerHTML = `<div class="pageHead">
   <div class="stepTrack"></div>
 </div>
 <div class="album">
   <div class="shelf"><div class="options" role="group" aria-labelledby="panelTitle"></div><div class="shelfPager" hidden><button aria-label="${t('pick.previousPage')}">‹</button><b></b><button aria-label="${t('pick.nextPage')}">›</button></div></div>
   <div class="feature" aria-live="polite"></div>
 </div>
 <div class="pageFoot">
   <button class="paper" id="previousStep">${icon('arrow')}<span></span></button>
   <button class="primary" id="nextStep"><span></span>${icon('arrow')}</button>
 </div>`
  const el = (s) => panel.querySelector(s)
  const opts = el('.options'),
    feature = el('.feature')
  const finishes = [-1, ...(options.availableSkins ?? editions.map((_, i) => i))]
  const chosenSkin = () => kit.skin ?? options.defaultSkin
  function finishPicker() {
    const options = finishes.map(
      (id) =>
        '<option value="' +
        id +
        '" ' +
        (id === chosenSkin() ? 'selected' : '') +
        '>' +
        (editions[id]?.name || t('pick.original')) +
        '</option>',
    )
    return (
      '<span class="finishes"><button aria-label="' + t('pick.prevSkin') + '">‹</button><select aria-label="' + t('pick.skin') + '">' +
      options.join('') +
      '</select><button aria-label="' + t('pick.nextSkin') + '">›</button></span>'
    )
  }
  function changeSkin(id) {
    kit.skin = id === options.defaultSkin ? null : id
    audio.play('slide')
    draw()
  }
  function showItem(index) {
    const { key } = steps[step]
    kit[key] = index
    const opt = opts.querySelector('[data-option="' + index + '"]')
    for (const item of opts.children) {
      item.setAttribute('aria-pressed', item === opt)
    }
    const { item, tip } = info(index)
    feature.innerHTML = `<div class="caption"><div><b>${item.name}</b>${key === 'types' ? finishPicker() : ''}</div>
      <span class="perk"><i>★</i>${item.desc}</span></div>${attributes(key, item)}`
    feature.title = tip
    if (key === 'types') {
      const select = feature.querySelector('select')
      select.onchange = () => changeSkin(Number(select.value))
      feature.querySelectorAll('.finishes button').forEach(
        (button, k) =>
          (button.onclick = () => {
            changeSkin(finishes[(select.selectedIndex + (k ? 1 : -1) + finishes.length) % finishes.length])
          }),
      )
    }
  }
  function casePreview(index) {
    return preview(board, kit.ammo, index, chosenSkin())
  }
  function image(index) {
    const src = step === 0 ? casePreview(index) : preview(board, index)
    return `<img alt="" draggable="false" src="${src}">`
  }
  function draw() {
    const stage = steps[step]
    panel.dataset.step = stage.key
    el('.stepTrack').innerHTML = steps
      .slice(0, last + 1)
      .map(({ title, icon: symbol, key, list }, i) => {
        if (i < step) {
          const chosen = kit[key]
          const thumb = `<img alt="" src="${casePreview(chosen)}">`
          return `<button class="step done" title="${t('pick.reselect', { name: list[chosen].name })}" aria-label="${t('pick.return', { title })}">${thumb}</button>`
        }
        return `<div class="step ${i === step ? 'current' : ''}" aria-label="${title}">${icon(symbol)}${i === step ? `<h2 id="panelTitle">${title}</h2>` : ''}</div>`
      })
      .join('<i></i>')
    el('.stepTrack')
      .querySelectorAll('button')
      .forEach(
        (btn, i) =>
          (btn.onclick = () => {
            step = i
            audio.play('key')
            draw()
          }),
      )
    const capacity = 6
    const choices = allowed?.[stage.key] || stage.list.map((_, i) => i)
    const total = Math.ceil(choices.length / capacity)
    opts.classList.toggle('wide', choices.length > 4)
    opts.classList.toggle('pair', choices.length === 2)
    const pager = el('.shelfPager')
    pager.hidden = total <= 1
    function browse(page) {
      pager.querySelector('b').textContent = page + 1 + ' / ' + total
      pager.firstElementChild.disabled = page === 0
      pager.lastElementChild.disabled = page === total - 1
      pager.firstElementChild.onclick = () => browse(page - 1)
      pager.lastElementChild.onclick = () => browse(page + 1)
      const offset = page * capacity
      opts.innerHTML = choices
        .slice(offset, offset + capacity)
        .map((i) => {
          const { item: { name, type }, tip } = info(i)
          return `<button class="pick" data-option="${i}" aria-label="${name}${type ? ' · ' + type : ''}" title="${name} · ${tip}">
       ${image(i)}<small>${name}</small><i class="tick">${icon('tick')}</i></button>`
        })
        .join('')
      Array.from(opts.children).forEach(
        (item, i) =>
          (item.onclick = () => {
            showItem(choices[i + offset])
            audio.play('key')
          }),
      )
      showItem(kit[stage.key])
    }
    browse(Math.floor(choices.indexOf(kit[stage.key]) / capacity))
    el('#nextStep span').textContent = t(step === last ? 'pick.save' : 'pick.next')
    el('#previousStep span').textContent = t(step ? 'pick.previous' : 'pick.back')
    panel.scrollTop = 0
  }
  function next() {
    audio.play('key')
    if (step === last) return save({ hull: kit.types, ammo: kit.ammo, skin: kit.skin })
    step++
    draw()
  }
  function previous() {
    audio.play('key')
    if (!step) return cancel()
    step--
    draw()
  }
  el('#previousStep').onclick = previous
  el('#nextStep').onclick = next
  draw()
}
export function opening(g) {
  const cards = g.boats.map(
    (b) => `<div>${portrait(b.pilot)}<strong>${b.perk.name}</strong><small>${b.name}</small></div>`,
  )
  const boss = g.boats[1].boss
  const title = t('intro.fight')
  const mode = boss
    ? t(boss.id === 'doubleCheck' ? 'intro.rep' : 'intro.boss', { name: boss.name })
    : g.boats.length > 2 ? t('intro.free') : t('intro.duel')
  return `<span class="ringing">${title}</span><div class="versus">${cards.join('<b>VS</b>')}</div><span class="duel">${mode}</span><small>${t('intro.skip')}</small>`
}
