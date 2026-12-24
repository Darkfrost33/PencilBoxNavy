const paths = {
  student:
    '<circle cx="12" cy="8" r="5.3"/><path d="M3 22v-2a6 6 0 0 1 6-6l3 3 3-3a6 6 0 0 1 6 6v2M6.8 8Q11 9 12 5q2 3 5 3m-5 9v4"/>',
  tin: '<g transform="rotate(-20 12 12)"><rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 14h20M7 13v3m10-3v3M7 9h6"/></g>',
  gum: '<g transform="rotate(-32 12 12)"><rect x="2" y="6" width="20" height="12" rx="2"/><path d="M9 6v12M2 14h20m-10-5h6"/></g>',
  pencil: '<path d="m4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-7 2zM4 15l5 5m4-14 5 5"/>',
  tick: '<path d="M4 12l5 5L20 6" stroke-width="3.6"/>',
  sound: '<path d="M3 10h4l5-5v14l-5-5H3Z" fill="currentColor"/><path d="M16 9q3 3 0 6m3-9q6 6 0 12"/>',
  mute: '<path d="M3 10h4l5-5v14l-5-5H3Z" fill="currentColor"/><path d="m16 10 5 5m0-5-5 5"/>',
  help: '<path stroke-width="3.3" d="M7 8a5 4.6 0 1 1 7 4.2Q12 13 12 15"/><circle stroke="none" cx="12" cy="20" r="1.95" fill="currentColor"/>',
  pause:
    '<g fill="currentColor" stroke-width="1"><rect x="5" y="4" width="4.5" height="16" rx="1"/><rect x="14.5" y="4" width="4.5" height="16" rx="1"/></g>',
  flag: '<path d="M4 22V3m1 1c5-5 9 4 16 0v11c-8 4-10-4-16-1Z" fill="currentColor" stroke-width="1.7"/>',
  swap: '<path d="M5 6h14l-4-4m4 16H5l4 4" stroke-width="2.6"/><path d="m2 10 10 2 10-2-4 5H6Z" fill="currentColor" stroke-width="1.4"/>',
  camera:
    '<path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v9q0 2-2 2H4q-2 0-2-2V9q0-2 1-2Z"/><circle cx="12" cy="13" r="3.8"/>',
  bolt: '<path d="M13 1 3 14h7l-1 9 12-14h-8l3-8Z" fill="#ffbd28" stroke="#1c3049" stroke-width="1.7"/>',
  // The same cyan rim and gold star as the orbiting plates in status.js.
  shield:
    '<path d="M12 1.5 22 4v7q0 7-10 12Q2 18 2 11V4Z" fill="#80f9ff" stroke="#10233d" stroke-width="2"/>' +
    '<path d="M12 4.5 19 6v5q0 5-7 9-7-4-7-9V6Z" fill="#0879c9" stroke="none"/>' +
    '<path d="m12 5.4 1.9 3.8 4.2.6-3 3 .7 4.2-3.8-2-3.8 2 .7-4.2-3-3 4.2-.6Z" fill="#ffda4a" stroke="#12488f" stroke-width=".8"/>',
  a: '<path d="M19 19v-3a8 8 0 0 0-8-8H4m6-5L4 8l6 6" stroke-width="3.3"/>',
  d: '<path d="M5 19v-3a8 8 0 0 1 8-8h7m-6-5 6 5-6 6" stroke-width="3.3"/>',
  w: '<path d="M12 21V4M5 11l7-7 7 7" stroke-width="3.4"/>',
  s: '<path d="M12 3v17m-7-7 7 7 7-7" stroke-width="3.4"/>',
  aim: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="1.5"/><path d="M12 1v5M12 18v5M1 12h5m12 0h5"/>',
  move: '<path d="M2 12h20M12 2v20M9 5l3-3 3 3m-6 14 3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3"/>',
  undo: '<path d="m8 4-6 6 6 6M3 10h11c5 0 7 4 7 9" stroke-width="3"/>',
  blast:
    '<g transform="rotate(-34 12 12)" stroke-width="1.6"><rect x="6" y="7" width="17" height="10" rx="2.2" fill="#fff6d9"/><path d="M12 7v10m5-10v10" stroke="#df4329"/><path d="M4 9H2m1 3h-5m6 3H0"/></g>',
  cross: '<path d="m6 6 12 12M6 18 18 6" stroke-width="3"/>',
  arrow: '<path d="m9 5 7 7-7 7" stroke-width="3.3"/>',
  lock: '<rect x="4" y="10" width="16" height="12" rx="2"/><path d="M7 10V7a5 5 0 0 1 10 0v3m-5 5v2"/>',
  anchor: '<circle cx="12" cy="5" r="3"/><path d="M12 8v13m-4-10h8M3 14q2 7 9 7t9-7m-18 0 3 2m15-2-3 2"/>',
  play: '<path d="m6 4 14 8-14 8z" fill="currentColor"/>',
}
export const icon = (key) =>
  '<svg viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  paths[key] +
  '</svg>'
