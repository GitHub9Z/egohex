import assert from 'node:assert/strict'
import test from 'node:test'
import {
  DEFAULT_PIXEL_PET, PET_ACCESSORIES, PET_BREEDS, PET_OUTFITS, PET_STAGES, petGroup, petGrowth, petOrder, petQuote, petWallet, pixelPetStorageKey, publicPet,
} from '../src/lib/pixelPet.ts'
import { climbPath, finishStep } from '../src/components/pixel-pet/petClimb.ts'
import { postPetRoute } from '../src/components/pixel-pet/postPetRoute.ts'
import { createMotionPicker, createPetBehavior, finishGround, motionsFor, reactionFor } from '../src/components/pixel-pet/petBehavior.ts'
import { WIDTH, HEIGHT, GROUND, motionSeconds, petFrame } from '../src/components/pixel-pet/petRig.ts'

test('博客仅暴露公开造型，按品种校正种类，不携带经验值或存储字段', () => {
  const saved = {
    userId: 'author', _id: 'private', updatedAt: 'yesterday', xp: 300, level: 8,
    breed: 'tuxedo', species: 'dog', outfit: 'hoodie', accessory: 'scarf',
  }
  assert.deepEqual(publicPet(saved), {
    species: 'cat', breed: 'tuxedo', level: 8, form: 'baby', outfit: 'hoodie', accessory: 'scarf',
  })
  assert.deepEqual(publicPet({ breed: 'unknown', outfit: 'invalid' }), publicPet(DEFAULT_PIXEL_PET))
  assert.notEqual(pixelPetStorageKey('a'), pixelPetStorageKey('b'))
})

test('小宠按品种还原真实物种，幼崽侧影可区分，动作不混入猫狗专属动作', () => {
  const group = PET_BREEDS.filter(b => petGroup(b.species) === 'small')
  assert.equal(group.length, 6)
  const shapes = new Set()
  for (const breed of group) {
    const look = { ...DEFAULT_PIXEL_PET, breed: breed.id, outfit: 'bee', accessory: 'scarf' }
    const pet = publicPet(look)
    assert.equal(pet.species, breed.species)
    assert.equal(pet.outfit, 'bee')
    assert.equal(pet.accessory, 'scarf')
    assert.ok(!motionsFor(pet.species).some(m => ['fetch', 'knead', 'playBow'].includes(m)))
    shapes.add(Buffer.from(petFrame(breed, { ...DEFAULT_PIXEL_PET, form: 'baby' }, 'idle', 0)).toString('base64'))
  }
  assert.equal(shapes.size, group.length)
})

test('每个品种的服装配饰搭配均可区分，造型可保存', () => {
  const unique = new Set()
  for (const breed of PET_BREEDS) {
    for (const outfit of PET_OUTFITS) {
      assert.equal(publicPet({ breed: breed.id, outfit: outfit.id }).outfit, outfit.id)
      for (const item of PET_ACCESSORIES) {
        const frame = petFrame(breed, { outfit: outfit.id, accessory: item.id }, 'idle', 0)
        unique.add(Buffer.from(frame).toString('base64'))
      }
    }
  }
  assert.equal(unique.size, PET_BREEDS.length * PET_ACCESSORIES.length * PET_OUTFITS.length)
})

test('各品种的所有成长形态与动作都有变化，像素仅为黑色或透明，轮廓不越界', () => {
  for (const breed of PET_BREEDS) {
    for (const [motion, duration] of Object.entries(motionSeconds)) {
      for (const { id: form } of PET_STAGES) {
        const poses = new Set()
        for (let i = 0; i < 24; i++) {
          const name = [breed.id, form, motion, i].join(' ')
          const outfit = PET_OUTFITS[i % PET_OUTFITS.length].id
          const pixels = petFrame(breed, { form, outfit, accessory: i % 2 ? 'cap' : 'scarf' }, motion, i * duration / 24)
          assert.equal(pixels.length, WIDTH * HEIGHT)
          assert.ok(pixels.includes(1), name)
          for (let k = 0; k < pixels.length; k++) {
            if (!pixels[k]) continue
            const x = k % WIDTH
            const y = Math.floor(k / WIDTH)
            if (pixels[k] !== 1 || x === 0 || x === WIDTH - 1 || y === 0 || y > GROUND) {
              assert.fail(`${name} 位置 (${x}, ${y})`)
            }
          }
          if (i % 2 === 0) {
            const pose = petFrame(breed, { form, outfit: 'raincoat', accessory: 'cap' }, motion, i * duration / 24)
            poses.add(Buffer.from(pose).toString('base64'))
          }
        }
        assert.ok(poses.size > 2, breed.id + motion + form)
      }
    }
  }
})

test('走路时始终有脚着地，跑步能腾空，跳跃收腿，步态可循环', () => {
  for (const breed of PET_BREEDS) {
    const bottom = (motion, time) => Math.floor(petFrame(breed, DEFAULT_PIXEL_PET, motion, time).lastIndexOf(1) / WIDTH)
    for (const motion of ['walk', 'run']) {
      const duration = motionSeconds[motion]
      const heights = Array.from({ length: 48 }, (_, i) => bottom(motion, i * duration / 48))
      assert.equal(Math.max(...heights), GROUND)
      assert.equal(Math.min(...heights) < GROUND, motion === 'run')
      assert.deepEqual(petFrame(breed, DEFAULT_PIXEL_PET, motion, 0), petFrame(breed, DEFAULT_PIXEL_PET, motion, duration))
    }
    assert.ok(bottom('jump', motionSeconds.jump / 2) < GROUND - 8)
  }
})
test('自动进化按影响力阈值解锁，允许固定已获得的体型，客户端等级和经验不参与', () => {
  const pet = { ...DEFAULT_PIXEL_PET, level: 99, xp: 999999, influence: 5000, form: 'star' }
  for (const [value, form] of [[-1, 'baby'], [29, 'baby'], [30, 'junior'], [149, 'junior'], [150, 'adult'], [599, 'adult'], [600, 'star']]) {
    assert.equal(publicPet(pet, value).form, form)
  }
  assert.equal(publicPet({ ...pet, evolution: 'junior' }, 700).form, 'junior')
  assert.equal(publicPet({ ...pet, evolution: 'star' }, 35).form, 'junior')
  assert.equal(petGrowth(90).progress, .5)
  assert.equal(petGrowth(600).next, undefined)
  assert.equal(petGrowth(10).next.min, 30)
})

test('每个品种的四种骨架都有区别并保持站立时的落脚位置', () => {
  for (const breed of PET_BREEDS) {
    let previous = 0
    for (const { id: form } of PET_STAGES) {
      const pixels = petFrame(breed, { ...DEFAULT_PIXEL_PET, form }, 'idle', 0)
      const ink = pixels.reduce((sum, pixel) => sum + pixel, 0)
      assert.ok(ink > previous, breed.id + form)
      assert.equal(Math.floor(pixels.lastIndexOf(1) / WIDTH), GROUND)
      previous = ink
    }
  }
})
function seededRandom(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

test('自由活动有停顿，近期动作不重复，猫狗各有四种专属动作', () => {
  function sample(species, seed) {
    const random = seededRandom(seed)
    const position = { x: .85, facing: -1 }
    const tick = createPetBehavior(species, 'baby', motionSeconds, 'auto', position, undefined, random)
    const actions = []
    let last
    for (let i = 0; i < 30000; i++) {
      const { action, gait } = tick(i * .05, i < 15000 ? 52 : 280)
      assert.ok(gait >= 0 && gait <= 1)
      assert.ok(position.x >= 0 && position.x <= 1)
      if (action !== last && action !== 'idle') {
        assert.equal(last, 'idle')
        assert.ok(!actions.slice(-3).includes(action))
        actions.push(action)
      }
      last = action
    }
    assert.deepEqual(new Set(['idle', ...actions]), new Set(motionsFor(species)))
    return actions
  }
  for (const species of ['dog', 'cat']) {
    assert.equal(motionsFor(species).length, 20)
    assert.notDeepEqual(sample(species, 1), sample(species, 23))
  }
  assert.deepEqual(motionsFor('dog').filter(m => !motionsFor('cat').includes(m)), ['dig', 'beg', 'playBow', 'fetch'])
  assert.deepEqual(motionsFor('cat').filter(m => !motionsFor('dog').includes(m)), ['groom', 'pounce', 'knead', 'arch'])
})

test('点击回应不连重复，回应后回到指定动作，暂停后不补跑', () => {
  const random = seededRandom(9)
  for (const species of ['dog', 'cat']) {
    let previous
    for (let i = 0; i < 100; i++) {
      const action = reactionFor(species, previous, random)
      assert.notEqual(action, previous)
      assert.ok(motionsFor(species).includes(action))
      previous = action
    }
  }
  const position = { x: .5, facing: 1 }
  const tick = createPetBehavior('cat', 'adult', motionSeconds, 'run', position, 'paw', random)
  assert.equal(tick(0, 200).action, 'paw')
  for (let i = 1; i <= 100; i++) tick(i / 20, 200)
  const before = position.x
  assert.equal(tick(300, 200).action, 'run')
  assert.ok(Math.abs(position.x - before) * 200 <= 14)
})
test('起跳和翻滚只在离地或旋转期间向前移动，边缘处先转身', () => {
  for (const action of ['jump', 'pounce', 'roll']) {
    const pos = { x: .97, facing: 1 }
    const tick = createPetBehavior('cat', 'adult', motionSeconds, action, pos)
    const duration = motionSeconds[action]
    let landing
    let turns = 0
    for (let i = 0; i <= Math.floor((duration + .4) * 100); i++) {
      const facing = pos.facing
      const frame = tick(i / 100, 200)
      if (pos.facing !== facing) {
        assert.ok(frame.turn > .95)
        turns++
      }
      if (frame.action === 'idle' || frame.time < duration * .17) assert.equal(pos.x, .97)
      if (frame.time > duration * .83) {
        landing ??= pos.x
        assert.equal(pos.x, landing)
      }
    }
    assert.equal(turns, 1)
    assert.equal(pos.facing, -1)
    assert.ok(landing < .8 && landing > .55)
  }
})
test('双端都能从操作栏上到行业标签旁，所有中间帧避开标签、正文和操作按钮', () => {
  const samples = [
    { spacer: { left: 220, right: 375, top: 240, bottom: 283 }, width: 48, height: 43, left: 207, right: 384,
      shelf: { left: 151, top: 195, bottom: 238 } },
    { spacer: { left: 287, right: 661, top: 157, bottom: 193 }, width: 40, height: 36, left: 240, right: 675,
      shelf: { left: 153, top: 114, bottom: 155 } },
  ]
  for (const sample of samples) {
    const { spacer, width, height, left, right, shelf } = sample
    const route = postPetRoute(sample)
    assert.equal(route.length, right - width - shelf.left)
    for (let i = 0; i <= 200; i++) {
      const offset = route.at(Math.abs(i - 100) / 100, i / 60)
      const x = spacer.left + offset.x
      const y = spacer.bottom + offset.y
      assert.ok(x >= shelf.left && x + width <= right)
      assert.ok(y - height >= shelf.top && y <= spacer.bottom)
      assert.ok(x >= left || y <= shelf.bottom)
      if (i === 100) assert.equal(y, shelf.bottom)
    }
    const tight = postPetRoute({ ...sample, shelf: { ...shelf, top: shelf.bottom - height + 1 } })
    assert.equal(tight.length, right - left - width)
    assert.equal(tight.at(0, 0).y, 0)
    assert.equal(postPetRoute({ ...sample, right: left + width - 1 }), undefined)
  }
})

test('自由活动主动探索新卡片，宽卡片也能跑到另一端', () => {
  for (const lane of [300, 1200]) {
    const pos = { x: .9, facing: -1 }
    const tick = createPetBehavior('dog', 'baby', motionSeconds, 'auto', pos, undefined, seededRandom(23))
    let min = pos.x
    let max = pos.x
    for (let i = 0; i <= 1200; i++) {
      tick(i / 20, lane)
      min = Math.min(min, pos.x)
      max = Math.max(max, pos.x)
    }
    assert.ok(max - min > .72)
  }
})
const mobileCard = {
  left: 203, right: 389, floor: 283, ceiling: 195, rightSide: true,
  leftSide: { start: 175, top: 240 },
  gutter: { left: 1, right: 62, top: 62, landing: 36, apex: 218 },
}

test('攀爬沿真实卡片、头像下边栏和评论控件运动，转角不瞬移，不凭空造墙', () => {
  const path = climbPath(mobileCard, .6, 320, 283)
  let last = path.at(0)
  const sides = new Set()
  for (let i = 1; i < 2700; i++) {
    const p = path.at(i / 60)
    assert.ok(Math.abs(p.angle - last.angle) < .09, '转角平稳')
    assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < 6, '运动连续')
    if (Math.abs(p.angle) === Math.PI / 2) sides.add(Math.round(p.x))
    if (p.x < 60 && p.action !== 'jump') assert.ok(p.y >= mobileCard.gutter.top + 22)
    if (p.grip) assert.ok(p.grip.progress >= 0 && p.grip.progress <= 1)
    last = p
  }
  assert.deepEqual(sides, new Set([389, 203, 1]))
  assert.equal(climbPath({ ...mobileCard, rightSide: false, gutter: undefined, leftSide: undefined }, .6, 300, 283), undefined)
})

test('大跳在原地蓄力，落到头像下，停留后回到出发点，窄卡片回退', () => {
  const path = climbPath(mobileCard, .6, 316, 283, true)
  assert.equal(path.at(.15).x, 316)
  const samples = Array.from({ length: Math.floor(path.duration * 60) }, (_, i) => path.at(i / 60))
  assert.ok(samples.find(p => p.y < 220 && p.action === 'jump'))
  assert.ok(samples.find(p => p.x === 36 && p.y === 283))
  assert.ok(samples.find(p => p.x < 36 && p.action === 'sniff'))
  assert.equal(Math.round(path.at(path.duration).x), 316)
  assert.equal(climbPath({ ...mobileCard, gutter: undefined }, .6, 316, 283, true), undefined)
})

test('攀爬各阶段只绘制宠物，爪子轮流接触支撑面', () => {
  for (const breed of PET_BREEDS) {
    for (let i = 0; i < 24; i++) {
      const pixels = petFrame(breed, DEFAULT_PIXEL_PET, 'climb', i * motionSeconds.climb / 24)
      assert.equal(Math.floor(pixels.lastIndexOf(1) / WIDTH), GROUND)
      // A long muzzle can enter the last columns, but no solid vertical rail.
      for (let x = WIDTH - 4; x < WIDTH; x++) {
        let streak = 0
        for (let y = 0; y < HEIGHT; y++) {
          streak = pixels[y * WIDTH + x] ? streak + 1 : 0
          assert.ok(streak < 8, breed.id)
        }
      }
      for (const ascending of [false, true]) {
        const grip = { progress: i / 23, ascending, inside: true }
        const turn = petFrame(breed, { form: 'star', outfit: 'dino', accessory: 'cap' }, 'climb', 0, 'idle', 0, grip)
        assert.ok(turn.lastIndexOf(1) < WIDTH * (GROUND + 1))
      }
    }
  }
})
test('上下墙始终头朝上，落地转身有收腿过渡，边界速度连续', () => {
  const area = { left: 0, right: 280, floor: 110, ceiling: 19, rightSide: true }
  const path = climbPath(area, 1, 140, 110)
  let last = path.at(0)
  let turns = 0
  let backedDown = false
  for (let i = 1; i < 1200; i++) {
    const p = path.at(i / 60)
    if (p.angle === -Math.PI / 2) {
      assert.equal(p.facing, 1)
      if (last.y < p.y) backedDown = true
    }
    if (p.facing !== last.facing) {
      turns++
      assert.equal(p.angle, 0)
      assert.equal(p.y, area.floor)
      assert.ok(p.turn > .95 && last.turn > .95)
    }
    if (p.action !== last.action) {
      assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < .25)
      assert.ok(Math.abs(p.gait - last.gait) < .1)
    }
    last = p
  }
  assert.ok(backedDown && turns >= 3)
})

test('自动攀爬从真实站位起步并原地收步，中途换动作保留当前落脚点', () => {
  for (const [x, y] of [[175, 240], [265, 283], [346, 283]]) {
    const trip = climbPath(mobileCard, .6, x, y, false, false, -1)
    for (const time of [0, trip.duration]) {
      const sample = trip.at(time)
      assert.ok(Math.hypot(sample.x - x, sample.y - y) < .01)
      assert.equal(sample.facing, -1)
      assert.equal(sample.angle, 0)
      const adjacent = trip.at(time === 0 ? .01 : time - .01)
      assert.ok(Math.hypot(sample.x - adjacent.x, sample.y - adjacent.y) < .05)
    }
  }
  const wall = { x: 389, y: 233, angle: -Math.PI / 2, facing: 1, gait: .8, action: 'climb', cycle: .3 }
  const exit = finishStep(wall, 354, 283, .6)
  assert.equal(exit.at(0).x, wall.x)
  assert.equal(exit.at(0).y, wall.y)
  assert.equal(exit.at(0).angle, wall.angle)
  assert.equal(exit.at(exit.duration).x, 354)
  assert.equal(exit.at(exit.duration).y, 283)
  assert.equal(Math.abs(exit.at(exit.duration).angle), 0)
})

test('自由活动中的走跑换向逐步制动，跨帧移动与步频一致', () => {
  for (const move of ['walk', 'run']) {
    const pos = { x: .85, facing: 1 }
    const tick = createPetBehavior('cat', 'adult', motionSeconds, move, pos)
    let last = tick(0, 180)
    let turns = 0
    for (let i = 1; i < 1000; i++) {
      const before = { ...pos }
      const current = tick(i / 60, 180)
      if (before.facing !== pos.facing) {
        assert.ok(current.turn > .95)
        assert.equal(pos.x, before.x)
        turns++
      }
      if (current.action === move && last.action === move && current.time > last.time) {
        const distance = Math.abs(before.x - pos.x) * 180
        const speed = move === 'run' ? 137.5 : 23
        assert.ok(Math.abs(distance - (current.time - last.time) * speed) < .01)
      }
      last = current
    }
    assert.ok(turns > 0)
  }
})
test('中途切换动作沿原步幅制动，跳跃与翻滚先落地，再开始下一段', () => {
  for (const action of ['walk', 'run', 'jump', 'pounce', 'roll', 'sit', 'sleep', 'groom']) {
    const pos = { x: .25, facing: 1 }
    const tick = createPetBehavior('cat', 'adult', motionSeconds, action, pos)
    const dt = motionSeconds[action] / 100
    let pose
    for (let i = 0; i <= 47; i++) pose = tick(i * dt, 360)
    const origin = pos.x
    const stop = finishGround(pose, pos, motionSeconds)
    const pixels = sample => petFrame(PET_BREEDS[7], DEFAULT_PIXEL_PET, sample.action,
      sample.time, 'idle', sample.gait, undefined, sample.turn, .6, 0, sample.weight)
    assert.deepEqual(pixels(stop.at(0, 360)), pixels(pose), action + ' 起始姿势')
    let lastX = origin
    for (let i = 1; i <= 60; i++) {
      stop.at(stop.duration * i / 60, 360)
      assert.ok(pos.x >= lastX && pos.x <= 1)
      lastX = pos.x
    }
    const last = stop.at(stop.duration, 360)
    if (action === 'walk' || action === 'run') {
      assert.ok(pos.x > origin)
      assert.equal(last.gait, 0)
    } else if (['jump', 'pounce', 'roll'].includes(action)) {
      assert.ok(Math.abs((lastX - .25) * 360 - pose.stride * 360) < .01)
    }
    assert.deepEqual(pixels(last), pixels({ action: 'idle', time: 0, gait: 0 }), action + ' 收步')
  }
})

test('上墙转角处各品种的前后爪交接支撑，长吻和尾巴不穿过卡片边界', () => {
  const area = { left: 0, right: 280, floor: 110, ceiling: 19, rightSide: true }
  const path = climbPath(area, 1, 140, 110)
  const frames = Array.from({ length: 160 }, (_, i) => path.at(i / 60)).filter(p => p.grip?.corner)
  assert.ok(frames.length > 40)
  for (const breed of PET_BREEDS) {
    for (const { id: form } of PET_STAGES) {
      for (const p of frames) {
        const pix = petFrame(breed, { form, outfit: 'dino', accessory: 'none' }, 'climb', 0, 'idle', 0, p.grip)
        const { sin, cos } = p.grip.corner
        let gap = Infinity
        for (let i = 0; i < pix.length; i++) {
          if (!pix[i]) continue
          const u = (i % WIDTH) - WIDTH / 2 + .5
          const v = Math.floor(i / WIDTH) - GROUND - .5
          gap = Math.min(gap, area.right - p.x - u * cos - v * sin, area.floor - p.y + u * sin - v * cos)
        }
        assert.ok(gap >= -1 && gap <= 2, breed.id + ' ' + form + ' ' + gap)
      }
    }
  }
})
test('头像区大跳途中换动作会沿原弧线落地，转身后再回到操作栏', () => {
  const path = climbPath(mobileCard, .6, 316, 283, true)
  const midair = path.at(.8)
  assert.equal(midair.action, 'jump')
  assert.ok(midair.flight)
  const exit = finishStep(midair, 265, 283, .6)
  let last = exit.at(0)
  let landed = false
  let turns = 0
  for (let i = 0; i <= exit.duration * 60; i++) {
    const p = exit.at(i / 60)
    if (!landed) {
      const original = path.at(.8 + i / 60)
      assert.ok(Math.hypot(p.x - original.x, p.y - original.y) < .01)
      if (p.x === 36 && p.y === 283) landed = true
    }
    if (p.facing !== last.facing) {
      turns++
      assert.ok(landed && p.turn > .95)
    }
    assert.ok(Math.hypot(p.x - last.x, p.y - last.y) < 8)
    last = p
  }
  assert.ok(landed)
  assert.equal(turns, 1)
  assert.equal(exit.at(exit.duration).x, 265)
  assert.equal(exit.at(exit.duration).facing, exit.facing)
})
test('前爪先离地再先着地，后腿跟进缓冲，各体型的支撑脚不滑动', () => {
  for (const breed of PET_BREEDS) {
    for (const { id: form } of PET_STAGES) {
      const label = breed.id + ' ' + form
      function feet(phase) {
        const pixels = petFrame(breed, { form, outfit: 'none', accessory: 'none' }, 'jump', phase * motionSeconds.jump)
        const row = pixels.subarray(GROUND * WIDTH, (GROUND + 1) * WIDTH)
        return [row.indexOf(1), row.lastIndexOf(1)]
      }
      const standing = feet(0)
      assert.equal(feet(.21)[0], standing[0], label)
      assert.ok(feet(.21)[1] < WIDTH / 2, label)
      assert.deepEqual(feet(.42), [-1, -1], label)
      assert.ok(feet(.62)[0] >= WIDTH / 2, label)
      for (let i = 62; i <= 90; i += 2) assert.equal(feet(i / 100)[1], standing[1], label)
      assert.deepEqual(feet(.74), standing, label)
    }
  }
})

test('高低落点共用重力，短边先过顶，腾空横速匀定，落地后不平移', () => {
  const path = climbPath(mobileCard, .6, 175, 240, true)
  const { flight } = path.at(0)
  const { takeoff, touchdown, peak, duration } = flight
  const sample = air => path.at(duration * (takeoff + air * (touchdown - takeoff)))
  assert.ok(peak < .5)
  assert.ok(Math.abs(sample(peak).y - mobileCard.gutter.apex) < .01)
  const dt = duration * (touchdown - takeoff) / 20
  for (let i = 1; i < 20; i++) {
    const a = sample((i - 1) / 20)
    const b = sample(i / 20)
    const c = sample((i + 1) / 20)
    assert.ok(Math.abs(a.x + c.x - 2 * b.x) < .001)
    assert.ok(Math.abs((a.y + c.y - 2 * b.y) / dt ** 2 - .6 * 960) < .01)
  }
  const recovery = path.at(duration * touchdown + .06)
  assert.equal(recovery.y, mobileCard.floor)
  assert.equal(recovery.x, mobileCard.gutter.landing)
  assert.ok(recovery.jump.landing > 0)
  const rig = petFrame(PET_BREEDS[0], DEFAULT_PIXEL_PET, 'jump', .42 * motionSeconds.jump,
    'idle', 1, undefined, 0, 0, 0, 1, sample(peak).jump)
  const small = petFrame(PET_BREEDS[0], DEFAULT_PIXEL_PET, 'jump', .42 * motionSeconds.jump, 'idle', 1, undefined, 0, 0)
  assert.ok(Math.floor(rig.lastIndexOf(1) / WIDTH) - Math.floor(small.lastIndexOf(1) / WIDTH) >= 15)
})

test('松爪下坠和走下评论栏都持续加速，接触地面后再收腿', () => {
  const start = { x: 389, y: 205, facing: 1, angle: -Math.PI / 2, action: 'climb', cycle: .4, gait: 1 }
  const drop = finishStep(start, 354, 283, .6)
  const route = postPetRoute({
    spacer: { left: 220, right: 375, top: 240, bottom: 283 }, width: 48, height: 43, left: 207, right: 384,
    shelf: { left: 151, top: 195, bottom: 238 },
  })
  route.at(0, 0)
  for (const [at, first, last] of [[t => drop.at(t), 205, 283], [t => route.at(1, t), -45, 0]]) {
    let previous = first
    let speed = 0
    let airborne = 0
    let recovery = false
    for (let i = 1; i <= 60; i++) {
      const p = at(i / 60)
      assert.ok(p.y <= last && p.y >= previous)
      if (p.y < last) {
        assert.ok(p.y - previous > speed)
        speed = p.y - previous
        airborne++
      } else if (p.jump?.landing > 0) recovery = true
      previous = p.y
    }
    assert.ok(airborne > 15 && recovery)
    assert.ok(Math.abs(previous - last) < .001)
  }
})
test('跳至头像的弧线避开大块遮挡，H5 与 PC 均保留可见轮廓', () => {
  const cards = [
    { start: 320, floor: 258, apex: 193, landing: 36, unit: .6,
      boxes: [[71,137,181,209], [71,114,226,247], [142,197,226,247], [71,209,147,165], [71,375,71,140]] },
    { start: 865, floor: 193, apex: 135, landing: 297, unit: .5,
      boxes: [[335,396,124,151], [335,374,165,184], [436,488,165,184], [335,637,91,109], [335,918,66,87]] },
  ]
  for (const { start, floor, apex, landing, unit, boxes } of cards) {
    const blockers = boxes.map(([l,r,t,b]) => ({ left: l-1, right: r+1, top: t-1, bottom: b+1 }))
    const area = { ...mobileCard, floor, blockers, gutter: { ...mobileCard.gutter, landing, apex, left: landing - 35 } }
    const path = climbPath(area, unit, start, floor, true)
    const { flight } = path.at(0)
    for (let i = 1; i < 48; i++) {
      const cycle = flight.takeoff + (flight.touchdown - flight.takeoff) * i / 48
      const p = path.at(flight.duration * cycle)
      const pixels = petFrame(PET_BREEDS[7], { form: 'star', outfit: 'dino', accessory: 'none' },
        'jump', cycle * motionSeconds.jump, 'idle', 1, undefined, 0, cycle, 0, 1, p.jump)
      let total = 0
      let hidden = 0
      for (let j = 0; j < pixels.length; j++) {
        if (!pixels[j]) continue
        const x = p.x + ((j % WIDTH) - WIDTH / 2 + .5) * p.facing * unit
        const y = p.y + (Math.floor(j / WIDTH) - GROUND - .5) * unit
        total++
        if (blockers.some(b => x >= b.left && x <= b.right && y >= b.top && y <= b.bottom)) hidden++
      }
      assert.ok(hidden < total * .7, '遮挡比例 ' + hidden / total)
    }
  }
})
test('随机动作逐个抽完一轮，切换种类时不带入上一种宠物的动作', () => {
  const pick = createMotionPicker(seededRandom(81))
  for (const species of ['dog', 'cat', 'dog']) {
    const allowed = motionsFor(species).filter(m => m !== 'idle')
    let active = 'auto'
    for (let round = 0; round < 3; round++) {
      const draws = []
      for (let i = 0; i < allowed.length; i++) {
        const next = pick(species, active)
        assert.notEqual(next, active)
        active = next
        draws.push(active)
      }
      assert.deepEqual(new Set(draws), new Set(allowed))
    }
    for (const manual of allowed) {
      const next = pick(species, manual)
      assert.notEqual(next, manual)
      assert.ok(allowed.includes(next))
    }
  }
})

test('新动作可通过点击触发，中途切走和完整播放都能回到站姿', () => {
  for (const species of ['cat', 'dog']) {
    const random = seededRandom(30)
    const responses = new Set()
    let last
    for (let i = 0; i < 500; i++) {
      last = reactionFor(species, last, random)
      responses.add(last)
    }
    const gestures = ['scratch', 'butterfly', ...(species === 'cat' ? ['arch', 'knead'] : ['playBow', 'fetch'])]
    for (const motion of gestures) {
      assert.ok(responses.has(motion))
      for (const breed of PET_BREEDS.filter(b => b.species === species)) {
        const sample = (action, time, weight = 1) => petFrame(breed, { form: 'star', outfit: 'dino', accessory: 'cap' },
          action, time, 'idle', 1, undefined, 0, .6, 0, weight)
        const idle = sample('idle', 0)
        const period = motionSeconds[motion]
        assert.deepEqual(sample(motion, 0), idle)
        assert.deepEqual(sample(motion, period), idle)
        assert.deepEqual(sample(motion, period * .37, 0), idle)
        assert.notDeepEqual(sample(motion, period * .37), idle)
      }
    }
  }
})
test('衣柜试穿按未解锁单品计价，保留成交时的价格，余额不透支', () => {
  const ids = new Set()
  for (const { id, price } of [...PET_ACCESSORIES, ...PET_OUTFITS]) {
    assert.ok(Number.isInteger(price) && price >= 0 && price <= 3)
    if (!price) continue
    assert.ok(!ids.has(id))
    ids.add(id)
  }
  assert.equal(petQuote({ outfit: 'hoodie', accessory: 'hexTag' }, []).total, 0)
  const look = { outfit: 'dino', accessory: 'bow' }
  assert.equal(petQuote(look, []).total, 4)
  const previous = [{ id: 'dino', price: 2, createdAt: 'yesterday' }]
  const wallet = petWallet(5, previous)
  assert.equal(wallet.available, 3)
  assert.equal(petQuote(look, wallet.owned).total, 1)
  assert.equal(petQuote(look, ['dino', 'bow']).total, 0)
  assert.equal(petWallet(1, previous).available, 0)
})

test('博客卡片每轮自动覆盖全部动作，点击也能轮到本物种的每种动作', () => {
  for (const species of new Set(PET_BREEDS.map(b => b.species))) {
    const random = seededRandom(532)
    const moves = motionsFor(species)
    const pick = createMotionPicker(random, true)
    let last = 'idle'
    const pos = { x: .9, facing: -1 }
    const tick = createPetBehavior(species, 'adult', motionSeconds, 'auto', pos, undefined, random)
    const start = (motion, repeat) => {
      assert.equal(repeat, false)
      return climbPath(mobileCard, .6, 230 + pos.x * 120, mobileCard.floor, motion === 'jump', repeat, pos.facing)?.duration
    }
    let seconds = 0
    let previous
    for (let i = 0; i < 3; i++) {
      const taps = []
      for (let j = 0; j < moves.length; j++) {
        const next = pick(species, last)
        assert.notEqual(next, last)
        taps.push(next)
        last = next
      }
      assert.deepEqual(new Set(taps), new Set(moves))
      const auto = ['idle']
      for (let frame = 0; frame < 5000 && auto.length < moves.length; frame++) {
        const { action } = tick(seconds, 200, start)
        seconds += .05
        if (action !== 'idle' && previous !== action) auto.push(action)
        previous = action
      }
      assert.deepEqual(new Set(auto), new Set(moves))
    }
  }
})
test('首只免费仍需确认，认领与试穿合并报价，重穿和切换已认领宠物无需付款', () => {
  const pet = { ...DEFAULT_PIXEL_PET, breed: 'corgi' }
  const empty = petWallet(0, [])
  assert.deepEqual(petOrder(pet, empty).payment, { expectedPrice: 0, adoptionPrice: 0 })
  assert.deepEqual(petOrder({ ...pet, accessory: 'cap' }, empty).payment, { expectedPrice: 1, adoptionPrice: 0 })
  const wallet = petWallet(5, [{ id: 'cap', price: 1 }], [{ breed: 'corgi', price: 0 }, { breed: 'tuxedo', price: 2 }])
  assert.equal(wallet.available, 2)
  for (const breed of wallet.breeds) {
    assert.equal(petOrder({ ...pet, breed, accessory: 'cap' }, wallet).payment, undefined)
  }
  const next = petOrder({ ...pet, breed: 'golden', outfit: 'dino', accessory: 'cap' }, wallet)
  assert.deepEqual(next.payment, { expectedPrice: 5, adoptionPrice: 2 })
  assert.deepEqual(next.items.map(item => item.id), ['dino'])
})
