let joinMarked = false

export function markJoin() {
  if (joinMarked) return
  performance.mark('join')
  joinMarked = true
}

export function markFirstRemoteLoc() {
  if (performance.getEntriesByName('first-remote-loc').length) return
  performance.mark('first-remote-loc')
  try {
    performance.measure('join-to-first-remote', 'join', 'first-remote-loc')
    const m = performance.getEntriesByName('join-to-first-remote').pop()
    if (m) console.info(`[perf] 首屏见他人位置: ${m.duration.toFixed(0)}ms`)
  } catch {
    /* marks may be missing */
  }
}

export function resetPerfMarks() {
  joinMarked = false
  performance.clearMarks('join')
  performance.clearMarks('first-remote-loc')
  performance.clearMeasures('join-to-first-remote')
}
