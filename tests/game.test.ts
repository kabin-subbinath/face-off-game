import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Course, laneWidth, locations, powerInfo, powers, routeLength, sectionAt, zoneAt } from '../src/game/course'
import type { Kind } from '../src/game/course'
import { LocalMatch, Runner, stepTime } from '../src/game/session'

const mute = () => {}
function advance(match: LocalMatch, seconds: number) {
  for (let i = 0; i < seconds * 120; i++) match.advance(stepTime)
}
function single(kind: Kind, at = 4, lane = 0) {
  const r = new Runner(1, 123, mute)
  r.track.items.length = 0
  r.track.items.push({ at, kind, lane, height: 1, taken: false })
  return r
}
function step(r: Runner, seconds = 0.6) {
  for (let i = 0; i < seconds * 120; i++) r.step(stepTime)
}

test('seeded race is deterministic, bounded, and cycles all zones', () => {
  const a = new Course(5533)
  const b = new Course(5533)
  const zones = new Set<number>()
  const pickups = new Set<Kind>()
  for (let d = 0; d < 20000; d += 17) {
    a.extend(d)
    b.extend(d)
    assert.deepEqual(a.items, b.items)
    assert.ok(a.items.length < 95)
    zones.add(zoneAt(d))
    for (const item of a.items) pickups.add(item.kind)
  }
  assert.equal(zones.size, 11)
  for (const p of [...powers, 'train', 'car', 'truck', 'gate', 'cones', 'barrier'] as Kind[]) assert.ok(pickups.has(p))
})

test('lane limits, jumps, slides and moving vehicle collision volumes', () => {
  for (const kind of ['cones', 'barrier', 'gate', 'train', 'car', 'truck'] as const) {
    const idle = single(kind)
    step(idle)
    assert.equal(idle.hit, kind)
    const dodge = single(kind)
    dodge.move('left')
    dodge.move('left')
    step(dodge)
    assert.equal(dodge.dead, false)
    assert.equal(dodge.x, -laneWidth)
    const jump = single(kind)
    jump.move('jump')
    step(jump)
    assert.equal(jump.dead, kind !== 'cones' && kind !== 'barrier' && kind !== 'car')
    const slide = single(kind)
    slide.move('slide')
    step(slide)
    assert.equal(slide.dead, kind !== 'gate')
  }
  const train = single('train', 1, 1)
  step(train, 0.29)
  train.move('right')
  step(train)
  assert.ok(train.dead)
})

test('all pickups change the simulation and shield absorbs exactly one hit', () => {
  for (const kind of powers) {
    const r = single(kind)
    r.track.items.push({ kind: 'coin', height: 1, at: 6, lane: kind === 'magnet' ? -1 : 0, taken: false })
    step(r)
    assert.ok(r.timers[kind] > powerInfo[kind].duration - 1 || kind === 'shield')
    assert.equal(r.coins, kind === 'double' ? 2 : 1)
    assert.equal(r.score, Math.floor(r.distance * 10) + r.coins * 25)
    if (kind === 'boost') assert.ok(r.speed > 18)
    if (kind === 'slow') assert.ok(r.speed < 8)
  }
  const r = single('shield')
  for (const at of [6, 28]) r.track.items.push({ kind: 'truck', at, lane: 0, height: 0, taken: false })
  step(r)
  assert.equal(r.timers.shield, 0)
  assert.equal(r.dead, false)
  step(r, 2)
  assert.ok(r.dead)
})

test('same-tick draws, correct independent controls, winner by survival, fresh restart', () => {
  for (const survivor of [null, 1, 2] as const) {
    const match = new LocalMatch('versus', 1, mute, 123)
    advance(match, 3)
    assert.equal(match.phase, 'running')
    if (survivor) match.move(survivor, 'right')
    advance(match, 5)
    assert.equal(match.phase, 'finish')
    assert.equal(match.winner, survivor)
    advance(match, 2)
    assert.equal(match.phase, 'results')
    const results = match.snapshot()
    match.move(1, 'left')
    advance(match, 0.6)
    assert.deepEqual(match.snapshot(), results)
    if (survivor) assert.ok(match.runners[survivor - 1].coins < match.runners[2 - survivor].coins)
  }
  const solo = new LocalMatch('solo', 2, mute)
  assert.equal(solo.runners.length, 1)
  assert.equal(solo.runners[0].player, 2)
  assert.equal(solo.runners[0].score, 0)
})

test('timed powers expire, coins cannot be collected twice, and boost breaks traffic', () => {
  const r = single('boost')
  r.track.items.push({ kind: 'truck', at: 7, lane: 0, height: 0, taken: false },
    { kind: 'coin', at: 11, lane: 0, height: 1.1, taken: false })
  step(r, 1)
  assert.ok(!r.dead)
  assert.equal(r.coins, 1)
  r.track.items.length = 0
  step(r, 4.5)
  assert.equal(r.coins, 1)
  assert.equal(r.timers.boost, 0)
  assert.ok(r.speed > 12 && r.speed < 16)
  const magnet = single('magnet')
  step(magnet)
  magnet.track.items.length = 0
  step(magnet, 9)
  assert.equal(magnet.timers.magnet, 0)
})

test('coin routes remain traversable at high speed through repeated zone changes', () => {
  for (const seed of [12, 222, 91834, 134939]) {
    const r = new Runner(1, seed, mute)
    let handled = 0
    while (!r.dead && r.distance < 5000) {
      const target = r.track.items.find(obj => obj.at > r.distance && obj.at > handled && obj.kind !== 'coin' && !(obj.kind in powerInfo))
      if (target && target.at < r.distance + 15) {
        const trail = r.track.items.find(obj => obj.kind === 'coin' && obj.at === target.at)
        if (trail) {
          if (r.lane !== trail.lane) r.move(r.lane > trail.lane ? 'left' : 'right')
          const gap = (target.at - r.distance) / r.speed
          if (gap < 0.38 && r.lane === trail.lane) {
            const hazard = r.track.items.find(obj => obj.at === target.at && obj.kind !== 'coin' && obj.lane === trail.lane)
            if (hazard) r.move(hazard.kind === 'gate' ? 'slide' : 'jump')
            handled = target.at
          }
        }
      }
      r.step(stepTime)
    }
    assert.ok(!r.dead, `Seed ${seed} reached ${r.distance}m, hit ${r.hit}`)
    assert.ok(r.speed > 20 || r.timers.slow)
    assert.ok(r.coins > 400)
  }
})
test('route order: city, then the seven villages in order, then round again', () => {
  const order: string[] = []
  for (let d = 0; d <= routeLength; d += 1) {
    const name = locations[zoneAt(d)]
    if (order.at(-1) !== name) order.push(name)
  }
  assert.deepEqual(order, ['Chennai City', 'Central Station', 'Neon Tunnel', 'Skyline Works',
    'Kavalkinaru', 'Panagudi', 'Pambankulam', 'Kalanthapanai', 'Vadalivillai', 'Vallioor', 'Tirunelveli', 'Chennai City'])
  // Sections line up with the 20 m scenery chunks, so each board sits at a boundary.
  for (let d = 0; d < routeLength * 3; d += 37) {
    const { start, end } = sectionAt(d)
    assert.ok(start % 20 === 0 && end % 20 === 0 && d >= start && d < end)
  }
})
