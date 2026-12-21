import { editions } from './editions.js'
import { MAPS, mapSketch } from './grounds.js'
import { attributes } from './charts.js'
import { copyRoster } from './loadouts.js'
import { sides, createMatch, FLEET, mobility } from './game.js'
import { AMMO, CLASS, portrait, outfit } from './roster.js'
import { icon } from './icons.js'
import * as audio from './sound.js'

const cache = new Map()
export function preview(board, ammo, side = 0, type = null, skin = -1) {
  const key = [type, side, ammo, skin].join('/')
  if (!cache.has(key)) cache.set(key, board.preview(FLEET[type], side, ammo, skin))
  return cache.get(key)
}
const steps = [
  { title: '选择角色', key: 'pilots', icon: 'student', list: CLASS },
  { title: '选择笔盒', key: 'types', icon: 'tin', list: FLEET },
  { title: '选择橡皮', key: 'ammo', icon: 'gum', list: AMMO },
]
function info(pending, side, stage, index) {
  const hero = steps[stage].list[index]
  if (stage === 0)
    return { name: hero.name, tag: hero.role, detail: '自动技能', tip: hero.trait + ' · ' + hero.desc }
  if (stage === 1) {
    const hull = pending.ship?.(index) || outfit(hero, side, pending.pilots[side])
    return {
      name: hull.name,
      tag: hull.type,
      detail: hull.desc,
      tip: `耐久 ${hull.hp} · 10 点体力转向 ${mobility(hull).turn} / 移动 ${mobility(hull).move}`,
    }
  }
  return { name: hero.name, tag: '', detail: hero.desc, tip: hero.desc }
}
export function choose(panel, board, pending, { saved, warn, start, cancel, seat = null }) {
  const first = pending.ship ? 1 : 0
  const last = pending.allowed?.ammo.length === 1 ? 1 : 2
  let step = first,
    side = seat ?? 0,
    returnStep = 0,
    priorCPU
  const player = () => (seat !== null ? sides[side] : side ? (pending.cpu ? 'CPU' : '2P') : '1P')
  panel.innerHTML = `<div class="pageHead">
   <span id="playerFlag"></span>
   <div class="stepTrack"></div>
   <button id="editCPU" title="给电脑选角色和装备" aria-label="设置电脑搭配"></button>
 </div>
 <div class="album">
   <div class="shelf"><div class="options" role="group" aria-labelledby="panelTitle"></div><div class="shelfPager" hidden><button aria-label="上一页">‹</button><b></b><button aria-label="下一页">›</button></div></div>
   <div class="feature" aria-live="polite"></div>
 </div>
 <div class="pageFoot">
   <button class="paper" id="previousStep">${icon('arrow')}<span></span></button>
   <button id="reuse" title="使用这名玩家上次开战的搭配">${icon('undo')}沿用上次</button>
   <button class="paper" id="mapPicker"></button>
   <small id="replaceNote" hidden>将替换当前对局</small>
   <button class="primary" id="nextStep"><span></span>${icon('arrow')}</button>
 </div>`
  const el = (s) => panel.querySelector(s)
  const opts = el('.options'),
    feature = el('.feature')
  const finishes = [-1, ...(pending.availableSkins ?? editions.map((_, i) => i))]
  const defaultSkin = () => pending.skin ?? pending.pilots[side]
  const chosenSkin = () => pending.skins[side] ?? defaultSkin()
  function finishPicker() {
    const options = finishes.map(
      (id) =>
        '<option value="' +
        id +
        '" ' +
        (id === chosenSkin() ? 'selected' : '') +
        '>' +
        (editions[id]?.name || '原版涂装') +
        '</option>',
    )
    return (
      '<span class="finishes"><button aria-label="上一款涂装">‹</button><select aria-label="笔盒涂装">' +
      options.join('') +
      '</select><button aria-label="下一款涂装">›</button></span>'
    )
  }
  function changeSkin(id) {
    pending.skins[side] = id === defaultSkin() ? null : id
    audio.play('slide')
    draw()
  }
  function showItem(index) {
    const { key } = steps[step]
    if (step === 0 && pending.pilots[side] !== index) pending.skins[side] = null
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
    return preview(board, pending.ammo[side], side, index, chosenSkin())
  }
  function image(index) {
    if (!step) return portrait(index)
    const src = step === 1 ? casePreview(index) : preview(board, index)
    return `<img alt="" draggable="false" src="${src}">`
  }
  function draw() {
    const stage = steps[step]
    panel.dataset.step = stage.key
    panel.dataset.team = side
    el('#playerFlag').textContent = player()
    el('.stepTrack').innerHTML = steps
      .slice(first, last + 1)
      .map(({ title, icon: symbol, key, list }, n) => {
        const i = n + first
        if (i < step) {
          const chosen = pending[key][side]
          const thumb = i === 0 ? portrait(chosen) : `<img alt="" src="${casePreview(chosen)}">`
          return `<button class="step done" title="重选${list[chosen].name}" aria-label="返回${title}">${thumb}</button>`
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
    el('#editCPU').hidden = !!first || !pending.cpu || !!side
    el('#editCPU').innerHTML = portrait(pending.pilots[1]) + '电脑' + icon('pencil')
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
          return `<button class="pick" data-option="${i}" aria-label="${name}${tag ? '，' + tag : ''}" title="${name} · ${tip}">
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
      step < last
        ? '下一步'
        : first
          ? '保存配装'
          : seat !== null
            ? '准备就绪'
            : final
              ? '开始决斗'
              : pending.cpu
                ? '完成'
                : '轮到 2P'
    const mapBtn = el('#mapPicker')
    mapBtn.hidden = !final || !!first || seat > 0
    if (!mapBtn.hidden) {
      const boats = createMatch(pending.types).boats
      const id = pending.map || 0
      mapBtn.innerHTML = mapSketch(id, boats) + '<span>' + MAPS[id].name + ' ›</span>'
      mapBtn.title = '选择场地 · ' + MAPS[id].hint
      mapBtn.onclick = () => {
        audio.play('key')
        panel.querySelector('.album').hidden = true
        el('.pageHead').hidden = true
        el('.pageFoot').hidden = true
        const view = document.createElement('div')
        view.className = 'atlases'
        view.innerHTML =
          '<h2>选择场地</h2><div class="atlas">' +
          MAPS.map(
            (m, i) =>
              '<button data-map-id="' +
              i +
              '" aria-pressed="' +
              (i === id) +
              '">' +
              mapSketch(i, boats) +
              '<b>' +
              m.name +
              '</b><small>' +
              m.hint +
              '</small></button>',
          ).join('') +
          '</div><button class="paper clubBack">返回</button>'
        function close() {
          view.remove()
          el('.album').hidden = el('.pageHead').hidden = el('.pageFoot').hidden = false
          draw()
        }
        view.querySelector('.clubBack').onclick = close
        view.querySelectorAll('[data-map-id]').forEach(
          (btn, i) =>
            (btn.onclick = () => {
              audio.play('click')
              pending.map = i
              close()
            }),
        )
        panel.append(view)
        panel.scrollTop = 0
      }
    }
    el('#previousStep span').textContent =
      step > first || (seat === null && side && !pending.cpu) ? '上一步' : seat !== null ? '退出房间' : '返回'
    el('#reuse').hidden = !saved || step !== 0 || warn
    if (saved) el('#reuse').title = steps.map(({ key, list }) => list[saved[key][side]].name).join(' · ')
    el('#replaceNote').hidden = !warn || !final
    panel.scrollTop = 0
  }
  function confirmed() {
    if (seat !== null) return start()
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
  const cards = g.boats.map(
    (b) => `<div>${portrait(b.pilot)}<strong>${b.perk.name}</strong><small>${b.name}</small></div>`,
  )
  return `<span class="ringing">下课啦！</span><div class="versus">${cards.join('<b>VS</b>')}</div><span class="duel">${g.boats[1].boss ? (g.boats[1].boss.id === 'doubleCheck' ? '班长考核 · ' : '首领战 · ') + g.boats[1].boss.name : g.boats.length > 2 ? '各自为战' : '开始决斗'}</span><small>点击跳过</small>`
}
