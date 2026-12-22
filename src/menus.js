import { t } from './i18n.js'
import { editions } from './editions.js'
import { ARENAS, MAPS, mapSketch, mapFor } from './grounds.js'
import { stageNumber } from './season.js'
import { formation } from './formations.js'
import { attributes } from './charts.js'
import { copyRoster } from './loadouts.js'
import { sides, createMatch, FLEET, mobility } from './game.js'
import { AMMO, CLASS, portrait, outfit, defaultSkin as pilotSkin } from './roster.js'
import { icon } from './icons.js'
import * as audio from './sound.js'

const cache = new Map()
export function preview(board, ammo, side = 0, type = null, skin = -1, teamPaint = false, pilot) {
  // International competitors bring their own case geometry, even when the
  // underlying hull and the team paint are identical.
  const perk = CLASS[pilot]
  const key = [type, side, ammo, skin, teamPaint, perk?.id].join('/')
  // Bound the number of full-size data URLs when browsing large collections.
  if (cache.has(key)) return cache.get(key)
  const spec = perk && type != null ? { ...FLEET[type], perk } : FLEET[type]
  const image = board.preview(spec, side, ammo, skin, teamPaint)
  if (cache.size >= 64) cache.delete(cache.keys().next().value)
  cache.set(key, image)
  return image
}
const steps = [
  { title: t('pick.pilot'), key: 'pilots', icon: 'student', list: CLASS },
  { title: t('pick.hull'), key: 'types', icon: 'tin', list: FLEET },
  { title: t('pick.ammo'), key: 'ammo', icon: 'gum', list: AMMO },
]
function info(pending, side, stage, index) {
  const hero = steps[stage].list[index]
  if (stage === 0)
    return { name: hero.name, tag: hero.role, detail: t('pick.auto'), tip: hero.trait + ' · ' + hero.desc }
  if (stage === 1) {
    const hull = pending.ship?.(index) || outfit(hero, side, pending.pilots[side])
    return {
      name: hull.name,
      tag: hull.type,
      detail: hull.desc,
      tip: t('pick.stats', { hp: hull.hp, ...mobility(hull) }),
    }
  }
  return { name: hero.name, tag: '', detail: hero.desc, tip: hero.desc }
}
export function choose(panel, board, pending, { saved, warn, start, cancel, seat = null, edit }) {
  // A custom room opens just the selected category. It uses exactly the same
  // thumbnails, skill descriptions, stat bars and finishes as a regular duel.
  const first = edit ? edit.step : pending.ship ? 1 : 0
  const last = edit ? edit.step : pending.allowed?.ammo.length === 1 ? 1 : 2
  let step = first,
    side = seat ?? 0,
    returnStep = 0,
    priorCPU
  const player = () => edit ? edit.label : seat !== null ? sides[side] : side ? (pending.cpu ? 'CPU' : '2P') : '1P'
  panel.innerHTML = `<div class="pageHead">
   <span id="playerFlag"></span>
   <div class="stepTrack"></div>
   <button id="editCPU" title="${t('pick.cpuTitle')}" aria-label="${t('pick.cpuLabel')}"></button>
 </div>
 <div class="album">
   <div class="shelf"><div class="options" role="group" aria-labelledby="panelTitle"></div><div class="shelfPager" hidden><button aria-label="${t('pick.previousPage')}">‹</button><b></b><button aria-label="${t('pick.nextPage')}">›</button></div></div>
   <div class="feature" aria-live="polite"></div>
 </div>
 <div class="pageFoot">
   <button class="paper" id="previousStep">${icon('arrow')}<span></span></button>
   <button id="reuse" title="${t('pick.lastLoadout')}">${icon('undo')}${t('pick.reuse')}</button>
   <button class="paper" id="mapPicker"></button>
   <small id="replaceNote" hidden>${t('pick.replace')}</small>
   <button class="primary" id="nextStep"><span></span>${icon('arrow')}</button>
 </div>`
  const el = (s) => panel.querySelector(s)
  const opts = el('.options'),
    feature = el('.feature')
  const finishes = [-1, ...(pending.availableSkins ?? editions.map((_, i) => i))]
  const defaultSkin = () => pending.skin ?? pilotSkin(pending.pilots[side])
  const chosenSkin = () => pending.skins[side] ?? defaultSkin()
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
    pending.skins[side] = id === defaultSkin() ? null : id
    audio.play('slide')
    draw()
  }
  function showItem(index) {
    const { key } = steps[step]
    if (!edit && step === 0 && pending.pilots[side] !== index) pending.skins[side] = null
    pending[key][side] = index
    const opt = opts.querySelector('[data-option="' + index + '"]')
    for (const item of opts.children) {
      item.setAttribute('aria-pressed', item === opt)
    }
    const { name, tag, detail, tip } = info(pending, side, step, index)
    feature.innerHTML = `<div class="caption"><div><b>${name}</b>${step === 1 ? finishPicker() : tag ? `<em>${tag}</em>` : ''}</div>
      <span class="perk"><i>★</i>${detail}</span></div>${attributes(step, pending, side, index)}`
    feature.title = tip
    if (step === 1) {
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
    return preview(board, pending.ammo[side], edit?.team ?? side, index, chosenSkin(), !!edit, pending.pilots[side])
  }
  function image(index) {
    if (!step) return portrait(index)
    const src = step === 1 ? casePreview(index) : preview(board, index)
    return `<img alt="" draggable="false" src="${src}">`
  }
  function draw() {
    const stage = steps[step]
    panel.dataset.step = stage.key
    panel.dataset.team = edit?.team ?? side
    el('#playerFlag').textContent = player()
    el('.stepTrack').innerHTML = steps
      .slice(first, last + 1)
      .map(({ title, icon: symbol, key, list }, n) => {
        const i = n + first
        if (i < step) {
          const chosen = pending[key][side]
          const thumb = i === 0 ? portrait(chosen) : `<img alt="" src="${casePreview(chosen)}">`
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
            step = i + first
            audio.play('key')
            draw()
          }),
      )
    el('#editCPU').hidden = !!edit || !!first || !pending.cpu || !!side
    if (!el('#editCPU').hidden) el('#editCPU').innerHTML = portrait(pending.pilots[1]) + t('pick.cpu') + icon('pencil')
    const capacity = step ? 6 : 12
    const choices = pending.allowed?.[stage.key] || stage.list.map((_, i) => i)
    const total = Math.ceil(choices.length / capacity)
    opts.classList.toggle('wide', !!step && choices.length > 4)
    opts.classList.toggle('pair', !!step && choices.length === 2)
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
          const { name, tag, tip } = info(pending, side, step, i)
          return `<button class="pick" data-option="${i}" aria-label="${name}${tag ? ' · ' + tag : ''}" title="${name} · ${tip}">
       ${image(i)}${step ? `<small>${name}</small>` : ''}<i class="tick">${icon('tick')}</i></button>`
        })
        .join('')
      Array.from(opts.children).forEach(
        (item, i) =>
          (item.onclick = () => {
            showItem(choices[i + offset])
            audio.play('key')
          }),
      )
      showItem(pending[stage.key][side])
    }
    browse(Math.floor(choices.indexOf(pending[stage.key][side]) / capacity))
    const final = step === 2 && (seat !== null || (pending.cpu ? !side : side))
    el('#nextStep span').textContent =
      edit ? t('local.confirm') : step < last
        ? t('pick.next')
        : first
          ? t('pick.save')
          : seat !== null
            ? t('pick.ready')
            : final
              ? t('pick.start')
              : pending.cpu
                ? t('pick.done')
                : t('pick.second')
    const mapBtn = el('#mapPicker')
    mapBtn.hidden = !!edit || !final || !!first || seat > 0
    if (!mapBtn.hidden) {
      const boats = createMatch(pending.types).boats
      const id = pending.map || 0
      // Keep the compact map index used by the lobby separate from local arena IDs.
      const events = seat === null ? ARENAS.filter((a) => a.ground.starts[boats.length]) : []
      const event = events.find((a) => a.id === pending.arena)
      const map = event?.ground ?? MAPS[id]
      const previewMap = (entry) =>
        mapSketch(entry.base, formation(boats.length, undefined, entry.ground), entry.ground)
      mapBtn.innerHTML = (event ? previewMap(event) : mapSketch(id, boats)) + '<span>' + map.name + ' ›</span>'
      mapBtn.title = t('pick.map') + ' · ' + map.hint
      mapBtn.onclick = () => {
        audio.play('key')
        panel.querySelector('.album').hidden = true
        el('.pageHead').hidden = true
        el('.pageFoot').hidden = true
        const view = document.createElement('div')
        view.className = 'atlases'
        view.innerHTML =
          '<h2>' + t('pick.map') + '</h2><div class="atlas">' +
          events.map((a) =>
            `<button class="worldMap" data-arena="${a.id}" aria-pressed="${a === event}">
              ${previewMap(a)}<b>${a.ground.name}</b><small>${a.ground.hint}</small>
            </button>`,
          ).join('') +
          MAPS.map(
            (m, i) =>
              '<button data-map-id="' +
              i +
              '" aria-pressed="' +
              (!event && i === id) +
              '">' +
              mapSketch(i, boats) +
              '<b>' +
              m.name +
              '</b><small>' +
              m.hint +
              '</small></button>',
          ).join('') +
          '</div><button class="paper clubBack">' + t('pick.back') + '</button>'
        function close() {
          view.remove()
          el('.album').hidden = el('.pageHead').hidden = el('.pageFoot').hidden = false
          draw()
        }
        view.querySelector('.clubBack').onclick = close
        view.querySelectorAll('[data-arena]').forEach((btn, i) => {
          btn.onclick = () => {
            audio.play('click')
            pending.arena = events[i].id
            pending.map = events[i].base
            close()
          }
        })
        view.querySelectorAll('[data-map-id]').forEach(
          (btn, i) =>
            (btn.onclick = () => {
              audio.play('click')
              pending.map = i
              delete pending.arena
              close()
            }),
        )
        panel.append(view)
        panel.scrollTop = 0
      }
    }
    el('#previousStep span').textContent =
      step > first || (seat === null && side && !pending.cpu) ? t('pick.previous') : seat !== null ? t('room.exit') : t('pick.back')
    el('#reuse').hidden = !saved || step !== 0 || warn
    if (saved) el('#reuse').title = steps.map(({ key, list }) => list[saved[key][side]].name).join(' · ')
    el('#replaceNote').hidden = !warn || !final
    panel.scrollTop = 0
  }
  function confirmed() {
    if (edit || seat !== null) return start()
    if (pending.cpu && side) {
      side = 0
      step = returnStep
    } else if (!pending.cpu && !side) {
      side = 1
      step = 0
    } else {
      start()
      return
    }
    draw()
  }
  function next() {
    if (step !== 2 || first || (pending.cpu ? side : !side)) audio.play('key')
    if (step === last) confirmed()
    else {
      step++
      draw()
    }
  }
  function previous() {
    audio.play('key')
    if (step > first) step--
    else if (side && seat === null) {
      side = 0
      if (pending.cpu) {
        for (const { key } of steps) pending[key][1] = priorCPU[key][1]
        pending.skins[1] = priorCPU.skins[1]
        step = returnStep
      } else step = 2
    } else {
      cancel()
      return
    }
    draw()
  }
  el('#editCPU').onclick = () => {
    audio.play('key')
    priorCPU = copyRoster(pending)
    returnStep = step
    side = 1
    step = 0
    draw()
  }
  el('#reuse').onclick = () => {
    for (const { key } of steps) pending[key][side] = saved[key][side]
    pending.skins[side] = saved.skins[side]
    audio.play('key')
    confirmed()
  }
  el('#previousStep').onclick = previous
  el('#nextStep').onclick = next
  draw()
}
export function opening(g) {
  const cup = g.campaignId === 'international'
  const cards = g.boats.map(
    (b) => {
      const country = cup ? `<em>${t('country.' + b.perk.country)}</em>` : ''
      return `<div>${portrait(b.pilot)}${country}<strong>${b.perk.name}</strong><small>${b.name}</small></div>`
    },
  )
  const boss = g.boats[1].boss
  const title = cup ? t('international.stage', { number: stageNumber(g.stage) }) : t('intro.bell')
  const mode = cup ? mapFor(g).name : boss
    ? t(boss.id === 'doubleCheck' ? 'intro.rep' : 'intro.boss', { name: boss.name })
    : g.boats.length > 2 ? t('intro.free') : t('intro.duel')
  return `<span class="ringing">${title}</span><div class="versus">${cards.join('<b>VS</b>')}</div><span class="duel">${mode}</span><small>${t('intro.skip')}</small>`
}
