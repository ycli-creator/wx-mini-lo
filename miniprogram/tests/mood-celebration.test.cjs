const assert = require('node:assert/strict')
const test = require('node:test')
const fs = require('node:fs')
const path = require('node:path')

let definition
const storage = new Map()
Object.assign(globalThis, {
  __LOVE_POINTS_FORCE_LOCAL__: true,
  Page(options) { definition = options },
  Component(options) { definition = options },
  wx: {
    getStorageSync: (key) => structuredClone(storage.get(key)),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    showToast() {}, showLoading() {}, hideLoading() {}, cloud: { callFunction() {} },
  },
})
const load = (file) => { require(file); return definition }
const pages = { home: load('../pages/home/index.ts'), records: load('../pages/records/index.ts') }
const overlay = load('../components/business/lp-mood-celebration/index.ts')
const face = load('../components/business/lp-mood-face/index.ts')
const { UNIFIED_MOODS, resolveUnifiedMoodIndex } = require('../utils/life-log-ui.ts')
const { MOOD_VALUES, emptyDay, emptyProfile, statisticsFor, todayKey } = require('../utils/health-domain')
const { moodStatistics } = require('../utils/health-views.ts')
const { healthService } = require('../services/health.ts')
const flush = () => new Promise((resolve) => setImmediate(resolve))
const tap = (dataset) => ({ currentTarget: { dataset } })
const labels = ['狂喜', '开心', '平淡', '劳累', '失落']
const keys = ['ecstatic', 'happy', 'calm', 'tired', 'down']
const values = ['超开心', '开心', '平静', '不开心', '伤心']
const styles = ['burst', 'sparkle', 'mist', 'twilight', 'hug']

function mount(name) {
  storage.clear()
  const events = []
  const component = {
    ...overlay.methods, data: structuredClone(overlay.data),
    setData(update) { Object.assign(this.data, update) },
    triggerEvent(type, detail) { events.push({ type, detail }); page.closeMoodCelebration({ detail }) },
  }
  const page = {
    ...pages[name], data: structuredClone(pages[name].data),
    setData(update) {
      Object.assign(this.data, update)
      if ('moodCelebration' in update) {
        const scene = update.moodCelebration
        Object.assign(component.data, { visible: Boolean(scene), celebration: scene })
        overlay.observers['visible, celebration'].call(component, Boolean(scene), scene)
      }
    },
  }
  page.setData({ loading: false })
  const pick = (index) => (name === 'home' ? page.pickTodayMood : page.pickUnifiedMood).call(page, tap({ index }))
  const selected = () => name === 'home' ? page.data.todayMoodIdx : page.data.selectedMoodIdx
  return { page, component, events, pick, selected }
}

test('五档展示、线性回退、历史值和统计计数使用相同索引', () => {
  assert.deepEqual(MOOD_VALUES, values)
  assert.deepEqual(require('../../cloudfunctions/api/lib/health-domain').MOOD_VALUES, values)
  const date = '2024-02-29'
  const day = { ...emptyDay(date), moods: [1, 2, 3, 4, 0] }
  const { rings } = moodStatistics(statisticsFor({ days: [day], profile: emptyProfile() }, 2024), 2024, date)
  assert.deepEqual(rings.map((ring) => ring.label), labels)
  assert.deepEqual(rings.map((ring) => ring.count), day.moods)
  assert.equal(resolveUnifiedMoodIndex({ ...day, moodValue: '生气' }), 3)
  assert.equal(resolveUnifiedMoodIndex({ ...day, moodValue: undefined }), 0)
  for (const [i, mood] of UNIFIED_MOODS.entries()) {
    assert.deepEqual([mood.index, mood.key, mood.label, mood.value, mood.fxStyle], [i, keys[i], labels[i], values[i], styles[i]])
    assert.equal(mood.staticAsset, `/assets/moods/${keys[i]}-static.webp`)
    assert.equal(mood.animAsset, `/assets/moods/${keys[i]}-anim.webp`)
    assert.equal(rings[i].staticAsset, mood.staticAsset)
    assert.equal(rings[i].icon, ['laugh', 'happy', 'meh', 'angry', 'sad'][i])
    assert.equal(new Set(mood.messages).size, 3)
    assert.equal(resolveUnifiedMoodIndex({ ...day, moodValue: mood.value }), i)
  }
})

test('每种心情的 WebP 在选中弹层自动收起前能播完一轮', () => {
  for (const { animAsset } of UNIFIED_MOODS) {
    const file = fs.readFileSync(path.join(__dirname, '..', animAsset.slice(1)))
    assert.equal(file.toString('ascii', 8, 12), 'WEBP', animAsset)
    const delays = []
    for (let offset = 12; offset + 8 <= file.length;) {
      const length = file.readUInt32LE(offset + 4)
      if (file.toString('ascii', offset, offset + 4) === 'ANMF') {
        // ANMF stores its duration in three bytes after the frame rectangle.
        delays.push(file.readUIntLE(offset + 8 + 12, 3))
      }
      offset += 8 + length + length % 2
    }
    assert.ok(delays.length > 1 && delays.every((ms) => ms > 0), animAsset)
    assert.ok(delays.reduce((total, ms) => total + ms, 0) <= 2200, animAsset)
  }
})

for (const name of Object.keys(pages)) {
  test(`${name} 首选和切换立即展示，写入历史值，取消无动效，每个心情独立轮换文案`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, pick, selected } = mount(name)
    const lastMessages = new Map()
    for (const i of [0, 1, 2, 3, 4, 0, 3]) {
      const writing = pick(i)
      assert.equal(selected(), i)
      const { mood, message } = page.data.moodCelebration
      assert.equal(mood.key, keys[i])
      assert.ok(UNIFIED_MOODS[i].messages.includes(message))
      assert.notEqual(message, lastMessages.get(i))
      lastMessages.set(i, message)
      await writing
      const confirmed = await healthService.read(todayKey(), todayKey())
      assert.equal(confirmed.days[0].moodValue, values[i])
    }
    const clearing = pick(3)
    assert.equal(selected(), -1)
    assert.equal(page.data.moodCelebration, null)
    await clearing
    assert.equal((await healthService.read(todayKey(), todayKey())).days[0].moodValue, '')
  })

  test(`${name} 保存拒绝后立即回滚，重新读取仍在等待时弹窗已经卸载`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, component, pick, selected } = mount(name)
    await pick(1)
    const read = healthService.read
    let release
    const blocked = new Promise((resolve) => { release = resolve })
    t.mock.method(healthService, 'read', async (...args) => { await blocked; return read(...args) })
    t.mock.method(healthService, 'change', async () => { throw Error('保存失败') })
    const rejected = pick(4)
    assert.equal(selected(), 4)
    await flush()
    assert.equal(page.data.moodCelebration, null)
    assert.deepEqual(component.data.scenes, [])
    assert.equal(selected(), 1)
    release()
    await rejected
    assert.equal(selected(), 1)
  })

  test(`${name} 快速切换保留最后意图，旧请求失败和旧关闭事件不会覆盖新弹窗`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, component, pick, selected, events } = mount(name)
    const change = healthService.change
    let refuse
    const blocked = new Promise((_, reject) => { refuse = reject })
    const writes = []
    t.mock.method(healthService, 'change', (...args) => {
      writes.push(args[0].value)
      return writes.length === 1 ? blocked : change(...args)
    })
    const first = pick(0)
    const oldId = page.data.moodCelebration.id
    await flush()
    component.dismiss()
    t.mock.timers.tick(100)
    const second = pick(3)
    const id = page.data.moodCelebration.id
    assert.notEqual(id, oldId)
    assert.equal(component.data.closing, false)
    refuse(Error('较早的保存失败'))
    await Promise.all([first, second])
    assert.deepEqual(writes, ['超开心', '不开心'])
    assert.equal(selected(), 3)
    page.closeMoodCelebration({ detail: { id: oldId } })
    t.mock.timers.tick(2199)
    assert.equal(page.data.moodCelebration.id, id)
    assert.equal(component.data.closing, false)
    t.mock.timers.tick(1)
    assert.equal(component.data.closing, true)
    t.mock.timers.tick(219)
    assert.equal(page.data.moodCelebration.id, id)
    t.mock.timers.tick(1)
    assert.equal(page.data.moodCelebration, null)
    assert.deepEqual(events, [{ type: 'close', detail: { id } }])
  })

  test(`${name} 连点同一个心情后取消失败，恢复刚保存的选择且不重播`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { page, pick, selected, component } = mount(name)
    const change = healthService.change
    let release
    const blocked = new Promise((resolve) => { release = resolve })
    t.mock.method(healthService, 'change', async (...args) => {
      if (!args[0].value) throw Error('取消失败')
      await blocked
      return change(...args)
    })
    const first = pick(3)
    const cancel = pick(3)
    assert.equal(selected(), -1)
    assert.equal(page.data.moodCelebration, null)
    release()
    await Promise.all([first, cancel])
    assert.equal(selected(), 3)
    assert.equal(page.data.moodCelebration, null)
    assert.deepEqual(component.data.scenes, [])
  })

  test(`${name} 轻点关闭、隐藏与卸载会清理展示和淡出计时器`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const clear = t.mock.method(globalThis, 'clearTimeout')
    const { page, component, events, pick } = mount(name)
    await pick(0)
    component.dismiss()
    component.dismiss()
    t.mock.timers.tick(220)
    assert.equal(page.data.moodCelebration, null)
    assert.equal(events.length, 1)
    await pick(1)
    page.onHide()
    overlay.pageLifetimes.hide.call(component)
    assert.equal(page.data.moodCelebration, null)
    await pick(2)
    component.dismiss()
    const before = clear.mock.callCount()
    page.onUnload()
    overlay.lifetimes.detached.call(component)
    assert.ok(clear.mock.callCount() > before)
    t.mock.timers.tick(5000)
    assert.equal(events.length, 1)
    assert.equal(page.data.moodCelebration, null)
    assert.deepEqual(component.data.scenes, [])
  })
}

test('动图失败保留静图，静图失败使用原图标，忽略已切换表情的图片事件', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { page, component, pick } = mount('home')
  await pick(0)
  const oldId = page.data.moodCelebration.id
  await pick(4)
  const { id, mood } = page.data.moodCelebration
  component.animLoaded(tap({ id: oldId }))
  component.animFailed(tap({ id: oldId }))
  assert.equal(component.data.animStatus, 'loading')
  component.animLoaded(tap({ id }))
  assert.equal(component.data.animStatus, 'ready')
  component.animFailed(tap({ id }))
  assert.equal(component.data.animStatus, 'failed')
  component.animLoaded(tap({ id }))
  assert.equal(component.data.animStatus, 'failed')
  const still = { ...face.methods, data: { ...face.data, mood }, setData(update) { Object.assign(this.data, update) } }
  still.imageFailed(tap({ src: UNIFIED_MOODS[0].staticAsset }))
  assert.equal(still.data.failedSrc, '')
  still.imageFailed(tap({ src: mood.staticAsset }))
  assert.equal(still.data.failedSrc, mood.staticAsset)
  still.setData({ playing: true })
  still.animationLoaded(tap({ src: UNIFIED_MOODS[0].animAsset }))
  assert.equal(still.data.readyAnimation, '')
  still.animationLoaded(tap({ src: mood.animAsset }))
  assert.equal(still.data.readyAnimation, mood.animAsset)
  still.imageFailed(tap({ src: mood.animAsset }))
  still.animationLoaded(tap({ src: mood.animAsset }))
  assert.equal(still.data.readyAnimation, '')
  assert.equal(still.data.failedAnimation, mood.animAsset)
  still.setData({ playing: false })
  face.observers.playing.call(still, false)
  assert.equal(still.data.failedAnimation, '')
  for (const name of ['lp-mood-celebration', 'lp-mood-face']) {
    const markup = fs.readFileSync(path.join(__dirname, '../components/business', name, 'index.wxml'), 'utf8')
    for (const [image] of markup.matchAll(/<image\b[^>]*\/>/g)) {
      assert.match(image, /webp="{{true}}"/)
      assert.match(image, /binderror="/)
    }
  }
  page.onUnload()
})

test('慢速云写入期间可以轻点关闭，保存回执不会再次打开弹窗', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  globalThis.__LOVE_POINTS_FORCE_LOCAL__ = false
  t.after(() => { globalThis.__LOVE_POINTS_FORCE_LOCAL__ = true })
  let finish
  const response = new Promise((resolve) => { finish = resolve })
  const cloud = t.mock.method(wx.cloud, 'callFunction', () => response)
  const loading = t.mock.method(wx, 'showLoading')
  const { page, component, pick, selected } = mount('home')
  const saving = pick(2)
  await flush()
  assert.equal(cloud.mock.calls[0].arguments[0].data.payload.value, '平静')
  t.mock.timers.tick(600)
  assert.equal(loading.mock.callCount(), 0)
  component.dismiss()
  t.mock.timers.tick(220)
  assert.equal(page.data.moodCelebration, null)
  const day = { ...emptyDay(todayKey()), moodValue: '平静', moods: [0, 0, 1, 0, 0] }
  finish({ result: { ok: true, data: { profile: emptyProfile(), days: [day] } } })
  await saving
  assert.equal(selected(), 2)
  assert.equal(page.data.moodCelebration, null)
})
