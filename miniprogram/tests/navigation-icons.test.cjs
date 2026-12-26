const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const calls = []
let home
let iconComponent
Object.assign(globalThis, {
  __LOVE_POINTS_FORCE_LOCAL__: true,
  wx: {
    getStorageSync: () => undefined,
    setStorageSync: () => {},
    switchTab: ({ url }) => calls.push(['tab', url]),
    navigateTo: ({ url }) => calls.push(['push', url]),
    redirectTo: ({ url }) => calls.push(['replace', url]),
  },
  Component: definition => { iconComponent = definition },
  Page: definition => { home = definition },
})
const { MAIN_TABS, openPage } = require('../utils/navigation.ts')
const { resolveIcon } = require('../components/base/lp-icon/index.ts')
const { MOOD_ICONS, HABIT_ICONS } = require('../utils/health-views.ts')
const config = require('../app.json')
assert.deepEqual(config.tabBar.list.map(tab => '/' + tab.pagePath), MAIN_TABS.map(tab => tab.pagePath))
assert.equal(MAIN_TABS.length, 3)
for (const tab of MAIN_TABS) openPage(tab.pagePath)
assert.equal(calls.filter(call => call[0] === 'tab').length, 3)
openPage('/pages/records/index')
openPage('/pages/records/index', true)
assert.deepEqual(calls.slice(-2), [['push', '/pages/records/index'], ['replace', '/pages/records/index']])

for (const name of [...MAIN_TABS.map(tab => tab.icon), ...MOOD_ICONS, ...HABIT_ICONS, 'book-open', 'money', 'notification', 'chat-filled']) {
  const icon = resolveIcon(name, '#63c5dc')
  const svg = Buffer.from(icon.iconUrl.split(',')[1], 'base64').toString('utf8')
  assert.match(svg, /^<svg /)
  assert.match(svg, /width="24" height="24"/)
  assert.match(svg, /#63c5dc/)
  assert.doesNotMatch(svg, /#2f2928/)
  const fallback = fs.readFileSync(path.join(__dirname, '..', icon.fallbackUrl))
  assert.equal(fallback.subarray(1, 4).toString(), 'PNG')
  assert.ok(fallback.length > 100)
}
const fallback = { data: resolveIcon('notification'), setData(value) { Object.assign(this.data, value) } }
iconComponent.methods.handleImageError.call(fallback)
assert.equal(fallback.data.iconUrl, fallback.data.fallbackUrl)

const { LINE_ICON_SOURCES } = require('../components/base/lp-icon/line-sources.ts')
const { MEAL_OPTIONS, WORKOUT_OPTIONS } = require('../utils/life-log-ui.ts')
const mealIcons = ['sunrise', 'sun', 'moon']
const workoutIcons = ['dumbbell', 'pull', 'walk', 'mountain', 'target', 'flame', 'wind', 'coffee']
assert.deepEqual(MEAL_OPTIONS.map(({ icon }) => icon), mealIcons.map(name => 'line-' + name))
assert.deepEqual(WORKOUT_OPTIONS.map(({ icon }) => icon), workoutIcons.map(name => 'line-' + name))
const calendarIcons = [...mealIcons, ...workoutIcons, ...MOOD_ICONS, 'sparkles', 'camera-white']
for (const name of calendarIcons) assert.ok(LINE_ICON_SOURCES[name], name)
for (const name of MOOD_ICONS) {
  const icon = resolveIcon(name, '#d98a2b')
  assert.equal(icon.fallbackUrl, `/assets/icons/line/${name}.png`)
  const svg = Buffer.from(icon.iconUrl.split(',')[1], 'base64').toString('utf8')
  assert.equal(svg.match(/stroke-width="([\d.]+)"/)[1], '1.75')
}
let newPngBytes = 0
for (const name of Object.keys(LINE_ICON_SOURCES)) {
  const icon = resolveIcon(`line-${name}`, '#403631')
  assert.match(icon.fallbackUrl, /^\/assets\/icons\/line\//)
  const svg = Buffer.from(icon.iconUrl.split(',')[1], 'base64').toString('utf8')
  assert.match(svg, /width="24" height="24"/)
  assert.match(svg, /viewBox="0 0 24 24"/)
  assert.match(svg, /fill="none"/)
  assert.match(svg, /stroke="#403631"/)
  assert.equal(svg.match(/stroke-width="([\d.]+)"/)[1], '1.75')
  const png = fs.readFileSync(path.join(__dirname, '..', icon.fallbackUrl))
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 96, name)
  assert.equal(png.readUInt32BE(20), 96, name)
  assert.equal(png[25], 6, `${name} uses RGBA`)
  assert.ok(png.length < 4096, name)
  if (calendarIcons.includes(name) && name !== 'walk') newPngBytes += png.length
}
assert.ok(newPngBytes < 40 * 1024)
for (const color of ['#fff', '#ffffff']) assert.equal(resolveIcon('line-camera', color).fallbackUrl, '/assets/icons/line/camera-white.png')
assert.equal(resolveIcon('line-compose', '#ffffff').fallbackUrl, '/assets/icons/line/compose-white.png')
iconComponent.methods.handleImageError.call(fallback)
assert.equal(fallback.data.iconUrl, fallback.data.fallbackUrl)

require('../pages/home/index.ts')
const page = { ...home, data: structuredClone(home.data), setData(value) { Object.assign(this.data, value) } }
page.openCalendar()
assert.deepEqual(calls.at(-1), ['push', '/pages/records/index'])
page.openDiary()
assert.deepEqual(calls.at(-1), ['push', '/pages/diary/index'])
assert.equal(page.openMessages, undefined)
assert.equal(page.openHeat, undefined)
console.log('个人版导航、日历、日记入口与图标回退验证通过')
