// Skyver markører fra hverandre så trykkflatene ikke ligger oppå hverandre (WCAG 2.2, 2.5.8). Ren modul: piksler inn, piksler ut.

/**
 * Flytter punkter som ligger nærmere hverandre enn `minDistance` så de akkurat får den avstanden.
 * Punkter som ligger fritt blir stående. Samme input gir alltid samme resultat.
 * @param {{ id: string, x: number, y: number }[]} points
 * @param {number} minDistance
 * @returns {{ id: string, x: number, y: number }[]} i samme rekkefølge som inngangen
 */
export function spreadPoints(points, minDistance) {
  const out = points.map((p) => ({ id: p.id, x: p.x, y: p.y }))
  for (let round = 0; round < 50; round += 1) {
    let moved = false
    for (let i = 0; i < out.length; i += 1) {
      for (let j = i + 1; j < out.length; j += 1) {
        const dx = out[j].x - out[i].x
        const dy = out[j].y - out[i].y
        const distance = Math.hypot(dx, dy)
        if (distance >= minDistance - 0.01) continue
        const angle = distance === 0 ? (j - i) * 2.399963 : Math.atan2(dy, dx) // gylne vinkel når punktene ligger nøyaktig på hverandre
        const push = (minDistance - distance) / 2
        out[i].x -= Math.cos(angle) * push; out[i].y -= Math.sin(angle) * push
        out[j].x += Math.cos(angle) * push; out[j].y += Math.sin(angle) * push
        moved = true
      }
    }
    if (!moved) break
  }
  return out
}
