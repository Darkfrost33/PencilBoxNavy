import { MAPS, mapSketch } from './grounds.js'
import { attributes } from './charts.js'
import { copyRoster } from './loadouts.js'
import { createMatch, FLEET } from './game.js'
import { AMMO, CLASS, portrait, outfit } from './roster.js'
import { icon } from './icons.js'
import * as audio from './sound.js'

const cache = new Map()
export function preview(board, ammo, side = 0, type = null) {
  const key = [type, side, ammo].join('/')
  if (!cache.has(key)) cache.set(key, board.preview(FLEET[type], side, ammo))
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
      tip: `耐久 ${hull.hp} · 每点转向 ${+hull.turn.toFixed(1)}° / 移动 ${+(hull.speed * 5).toFixed(1)} cm`,
    }
  }
  return { name: hero.name, tag: '', detail: hero.desc, tip: hero.desc }
}
export function choose(panel, board, pending, { saved, warn, start, cancel }) {
  const first = pending.ship ? 1 : 0
  let step = first,
    side = 0,
    returnStep = 0,
    priorCPU
  const player = () => (side ? (pending.cpu ? 'CPU' : '2P') : '1P')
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
  function showItem(index) {
    const { key } = steps[step]
    pending[key][side] = index
    const opt = opts.querySelector('[data-option="' + index + '"]')
    for (const item of opts.children) {
      item.setAttribute('aria-pressed', item === opt)
    }
    const { name, tag, detail, tip } = info(pending, side, step, index)
    feature.innerHTML = `<div class="caption"><div><b>${name}</b>${tag ? `<em>${tag}</em>` : ''}</div>
      <span class="perk"><i>★</i>${detail}</span></div>${attributes(step, pending, side, index)}`
    feature.title = tip
  }
  function image(index) {
    if (!step) return portrait(index)
    const src = step === 1 ? preview(board, pending.ammo[side], side, index) : preview(board, index)
    return `<img alt="" draggable="false" src="${src}">`
  }
  function draw() {
    const stage = steps[step]
    panel.dataset.step = stage.key
    panel.dataset.team = side
    el('#playerFlag').textContent = player()
    el('.stepTrack').innerHTML = steps
      .slice(first)
      .map(({ title, icon: symbol, key, list }, n) => {
        const i = n + first
        if (i < step) {
          const chosen = pending[key][side]
          const thumb =
            i === 0
              ? portrait(chosen)
              : `<img alt="" src="${preview(board, pending.ammo[side], side, chosen)}">`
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
    const total = Math.ceil(stage.list.length / capacity)
    opts.classList.toggle('wide', !!step && stage.list.length > 4)
    const pager = el('.shelfPager')
    pager.hidden = total <= 1
    function browse(page) {
      pager.querySelector('b').textContent = page + 1 + ' / ' + total
      pager.firstElementChild.disabled = page === 0
      pager.lastElementChild.disabled = page === total - 1
      pager.firstElementChild.onclick = () => browse(page - 1)
      pager.lastElementChild.onclick = () => browse(page + 1)
      const offset = page * capacity
      opts.innerHTML = stage.list
        .slice(offset, offset + capacity)
        .map((option, n) => {
          const i = offset + n
          const { name, tag, tip } = info(pending, side, step, i)
          return `<button class="pick" data-option="${i}" aria-label="${name}${tag ? '，' + tag : ''}" title="${name} · ${tip}">
       ${image(i)}${step ? `<small>${name}</small>` : ''}<i class="tick">${icon('tick')}</i></button>`
        })
        .join('')
      Array.from(opts.children).forEach(
        (item, i) =>
          (item.onclick = () => {
            showItem(i + offset)
            audio.play('key')
          }),
      )
      showItem(pending[stage.key][side])
    }
    browse(Math.floor(pending[stage.key][side] / capacity))
    const final = step === 2 && (pending.cpu ? !side : side)
    el('#nextStep span').textContent =
      step < 2 ? '下一步' : first ? '保存配装' : final ? '开始决斗' : pending.cpu ? '完成' : '轮到 2P'
    const mapBtn = el('#mapPicker')
    mapBtn.hidden = !final || !!first
    if (!mapBtn.hidden) {
      const boats = createMatch().boats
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
    el('#previousStep span').textContent = step > first || (side && !pending.cpu) ? '上一步' : '返回'
    el('#reuse').hidden = !saved || step !== 0 || warn
    if (saved) el('#reuse').title = steps.map(({ key, list }) => list[saved[key][side]].name).join(' · ')
    el('#replaceNote').hidden = !warn || !final
    panel.scrollTop = 0
  }
  function confirmed() {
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
    if (step === 2) confirmed()
    else {
      step++
      draw()
    }
  }
  function previous() {
    audio.play('key')
    if (step > first) step--
    else if (side) {
      side = 0
      if (pending.cpu) {
        for (const { key } of steps) pending[key][1] = priorCPU[key][1]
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
  return `<span class="ringing">下课啦！</span><div class="versus">${cards[0]}<b>VS</b>${cards[1]}</div><span class="duel">开始决斗</span><small>点击跳过</small>`
}
export const rules =
  '<div class="rules"><p><b>移动</b>蓝色十字拖笔盒，点桌面转向。白虚线标出移动方向。</p>' +
  '<p><b>调尺</b>黄色尺子光标出现后，往盒里推能飞更远，往外拉打得更近、更重。</p>' +
  '<p><b>确认</b>绿影松手执行，红影取消。每回合 6 点行动力，调尺全程用 1 点。</p>' +
  '<p><b>发射</b>拖动蓄力旁的滑块，左垫尺尾压低、右垫支点抬高。按住红钮或空格蓄力，松开发射。</p>' +
  '<p><b>补给</b>把盒身中心移进圈内再开炮。护盾挡一次伤害，修补回 20 点。大幅移动也让电脑更难瞄准。</p>' +
  '<p><b>场地</b>画纸能爬坡，尺桥能过缝，带星文具可打飞撞船。风车每回合换向。</p>' +
  '<p><b>击沉</b>耐久归零或最后一把尺子掉落。双子号掉一把只损失该炮。</p><footer>单人闯关每胜一场加 1 点，解锁对手特性，可装备 1 个。</footer></div>'
