import { editions } from './editions.js'
import { portrait, AMMO } from './roster.js'
import { sides } from './game.js'

function readiness(b, current) {
  const p = b.perk
  if (b.spent) return '本局已用'
  if (p.when === '每局一次') return '本局可用 1 次'
  if (p.skill === 'sprint') return current && b.sprinted ? '本回合已用' : '每回合 1 次'
  if (p.skill === 'vip') return '开局已触发'
  if (p.skill === 'memory') return Number.isFinite(b.lastPower) ? '已记住上次力度' : '首炮后生效'
  if (p.skill === 'spring')
    return b.springCount
      ? '已叠 ' + b.springCount + ' 层'
      : b.springEnd
        ? b.springEnd > 0
          ? '下次收短'
          : '下次伸长'
        : '尚未叠加'
  return p.when
}
function status(b) {
  return [
    b.shield ? '环绕盾 ×' + b.shield + ' · 仅拦截撞上盾面的橡皮' : '',
    b.painted ? '颜料 · 下次受击 +18' : '',
    b.stuck ? '黏附 · 体力 −20' : '',
    b.detained ? (b.punished ? '锁尺 · 体力 −20' : '禁止调尺') : '',
    b.disabled.length ? '损失 1 门炮' : '',
  ]
    .filter(Boolean)
    .join('　')
}
export function traitBook(dialog) {
  let selected
  const close = () => dialog.close()
  dialog.onclick = (e) => {
    if (e.target === dialog) close()
  }
  function draw(g) {
    const b = g.boats[selected]
    if (!b?.hp) return close()
    const { perk, boss } = b
    const text = status(b)
    dialog.style.setProperty('--inkTeam', ['#1761a7', '#bf3920', '#086b4d', '#8136a0'][selected])
    dialog.innerHTML = `<article>
   <button class="closeCard" aria-label="关闭特性">×</button>
   <div class="identity">${portrait(b.pilot)}<div><small>${sides[b.side]}　/　${perk.role}</small><h2 id="traitName">${perk.name}</h2><span>${editions[b.skin]?.name || b.name} · ${AMMO[b.loads[0]].name}</span></div></div>
   <section><div><b>★ ${perk.trait || '尚未装备特性'}</b><em>${readiness(b, g.turn === selected) || ''}</em></div>
   <p>${perk.desc || '闯关获胜后，可以在整备页装备学到的特性。'}</p></section>
   ${boss ? `<section class="cheat"><div><b>专属技 · ${boss.name}</b><em>${b.bossUsed ? '本局已用' : boss.id === 'doubleCheck' ? (b.disabled.length ? '已打断' : '第二炮触发') : '首领专属'}</em></div><p>${boss.desc}</p></section>` : ''}
   ${text ? '<div class="currentStatus">' + text + '</div>' : ''}
   <footer>${g.boats
     .filter((o) => o.hp > 0)
     .map(
       (o) =>
         '<button data-view="' +
         o.side +
         '" aria-pressed="' +
         (o.side === selected) +
         '" aria-label="查看' +
         o.perk.name +
         '">' +
         portrait(o.pilot) +
         '</button>',
     )
     .join('')}</footer>
   </article>`
    dialog.querySelector('.closeCard').onclick = close
    for (const btn of dialog.querySelectorAll('[data-view]'))
      btn.onclick = () => {
        selected = Number(btn.dataset.view)
        draw(g)
        dialog.querySelector('[aria-pressed=true]')?.focus({ preventScroll: true })
      }
  }
  return {
    open(g, i) {
      selected = i
      draw(g)
      dialog.showModal()
    },
    update(g) {
      if (dialog.open) draw(g)
    },
    close,
  }
}
