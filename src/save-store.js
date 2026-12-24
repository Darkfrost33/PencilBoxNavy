// Storage keys identify separate saves. Each one has its own version history.
// migrations[n] maps the payload at version n to n + 1 without writing it back.
const identity = (value) => value
export function createSaveStore(key, { encode = identity, decode, migrations = [identity] }) {
  const version = migrations.length
  let pending = null
  let sessionOnly = false

  function unpack(raw, recover = () => null) {
    const record = JSON.parse(raw)
    if (!record || typeof record !== 'object' || Array.isArray(record)) return null
    const { version: from = 0, ...payload } = record
    if (!Number.isInteger(from) || from < 0 || from > version) return null
    let data = payload
    for (let i = from; i < version; i++) data = migrations[i](data)
    return decode(data, recover)
  }

  function read() {
    // Decode a fresh copy even when storage is unavailable. Editors mutate drafts.
    if (pending !== null) return unpack(pending)
    try {
      const raw = localStorage.getItem(key)
      sessionOnly = false
      if (raw == null) return null
      // A decoder may salvage part of a damaged save for this session.
      // Validation before a write never accepts that degraded result.
      const value = unpack(raw, (recovered) => {
        sessionOnly = true
        return recovered
      })
      if (value == null) sessionOnly = true
      return value
    } catch {
      sessionOnly = true
      return null
    }
  }

  function write(value) {
    const next = JSON.stringify({ ...encode(value), version })
    if (unpack(next) == null) return false
    // Recheck the actual record on every edit. Another tab may have updated it
    // since read(), and a write may be the first operation for this key.
    pending = next
    sessionOnly = true
    try {
      const raw = localStorage.getItem(key)
      if (raw != null && unpack(raw) == null) return false
      if (raw !== next) localStorage.setItem(key, next)
      pending = null
      sessionOnly = false
      return true
    } catch {
      return false
    }
  }

  return { read, write, get sessionOnly() { return sessionOnly } }
}
