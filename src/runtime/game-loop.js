// Browser clock. The session owns simulation steps and the view draws the last
// one. Fast-forward stops immediately when the next seat is human-controlled.
export function startLoop(app) {
  const { ids, view, board, reduce } = app
  let age = 0, lastDraw = 0, frame
  function loop() {
    frame = requestAnimationFrame(loop)
    const { session, g } = app
    const ms = performance.now(), stamp = ms / 1000
    const dt = Math.min(ms - app.previousMs, 108) / 1000
    app.previousMs = ms
    if (ids.traits.open) return
    if (app.menu === 'intro' && stamp >= app.introEnd) app.nav.resume()
    if (app.menu && !app.dirty) return

    const steps = session.cpuTurn ? app.cpuRate : 1
    let renderTime = dt
    for (let i = 0; !app.menu && i < steps; i++) {
      if (i && !session.cpuTurn) break
      renderTime = dt * (i + 1)
      age += dt
      const moving = session.voyage || g.phase === 'snap' || g.phase === 'flight'
      session.update(dt)
      if (session !== app.session) return
      if (moving || session.voyage || g.phase === 'snap') {
        board.shadows()
        app.dirty = true
      }
      view.tick(dt, stamp)
    }
    const movingView = Math.abs(+board.top - board.high) > 0.001
    if (!app.dirty && !board.moving && !session.flight && !movingView && g.phase !== 'snap') {
      const shield = g.boats.some(b => b.shield && b.hp) || board.pickup === 'shield'
      if (stamp - lastDraw < (shield ? 0.016 : reduce ? 0.5 : 0.05)) return
    }
    lastDraw = stamp
    view.draw(renderTime, age)
    app.dirty = false
  }
  app.previousMs = performance.now()
  frame = requestAnimationFrame(loop)
  return () => cancelAnimationFrame(frame)
}
