const assert = require('node:assert/strict')
const test = require('node:test')
const storage = new Map(), menuCalls = [], navigations = []
let currentPage
let application
Object.assign(globalThis, {
  __LOVE_POINTS_FORCE_LOCAL__: true,
  Page: options => { currentPage = options },
  App: options => { application = options },
  wx: {
    getStorageSync: key => structuredClone(storage.get(key)),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    hideShareMenu: options => menuCalls.push(options.menus),
    switchTab: ({url}) => navigations.push(url),
  },
})
const { createInitialState, readState } = require('../store/state.ts')
const { lovePointsService: service } = require('../services/love-points.ts')
const config = require('../app.json')
test('starts on the personal home and closes native sharing when opened through the old start route', () => {
  assert.equal(config.pages[0], 'pages/home/index')
  assert.deepEqual(config.tabBar.list.map(tab => tab.text), ['首页', '待办', '我的'])
  require('../pages/start/index.ts')
  currentPage.onShow()
  assert.deepEqual(navigations, ['/pages/home/index'])
  assert.deepEqual(menuCalls, [['shareAppMessage', 'shareTimeline']])
})

test('old invites, shared cards and approval links fall back to the personal home', () => {
  require('../app.ts')
  navigations.length = 0
  const oldPaths = [
    'pages/invite/join', 'pages/share-entry/index', 'pages/chat/thread', 'pages/friends/index',
    'pages/community/create', 'pages/onboarding/index', 'pages/settings/relationship',
    'pages/heat/index', 'pages/unbind/confirm', 'pages/task/review',
  ]
  for (const path of oldPaths) {
    assert.ok(!config.pages.includes(path), path)
    application.onPageNotFound({ path, query: { code: 'old-entry' }, isEntryPage: true })
  }
  assert.deepEqual(navigations, oldPaths.map(() => '/pages/home/index'))
})

test('upgrading a mixed local cache preserves identifiable personal data and leaves the old cache intact', async () => {
  storage.clear()
  const legacy = createInitialState()
  legacy.profile.nickname = '阿云'
  legacy.bound = true
  legacy.activeSpaceType = 'couple'
  legacy.preferences.usageMode = 'social'
  legacy.personalPoints = 42
  legacy.sharedPoints = 1000
  legacy.dailyRecords = [
    { id: 'own', date: '2026-11-01', spaceType: 'couple', visibility: 'couple', ownerIsSelf: true },
    { id: 'other', date: '2026-11-01', spaceType: 'couple', visibility: 'couple', ownerIsSelf: false },
  ]
  storage.set('love-points-miniprogram-v1', structuredClone(legacy))
  const state = await service.getState()
  assert.equal(state.profile.nickname, '阿云')
  assert.equal(state.personalPoints, 42)
  assert.equal(state.sharedPoints, 0)
  assert.deepEqual(state.availableSpaces, ['personal'])
  assert.equal(state.profile.privacy.privateMode, true)
  assert.equal(state.documents.length, 0)
  assert.deepEqual(state.tasks.map(task => task.templateId).sort(), ['task-dinner', 'task-photos'])
  assert.equal(state.tasks.find(task => task.templateId === 'task-dinner').title, '做一顿晚饭')
  assert.deepEqual((await service.listDailyRecords('2026-11')).map(row => [row.id, row.visibility]), [['own', 'self']])
  await assert.rejects(service.createInvite(), /仅支持个人使用/)
  await assert.rejects(service.confirmBinding(), /仅支持个人使用/)
  await assert.rejects(service.switchSpace('couple'), /仅支持个人使用/)
  await assert.rejects(service.resolveShareIntent('old-token'), /仅支持个人使用/)
  await assert.rejects(service.updateUsageMode('social'), /仅支持个人使用/)
  await assert.rejects(service.listCommunityPosts(), /仅支持个人使用/)
  assert.equal(readState().bound, false)
  assert.deepEqual(storage.get('love-points-miniprogram-v1'), legacy)
})

test('rewrites social demo text in an old personal cache and preserves edited content', () => {
  storage.clear()
  const legacy = createInitialState()
  legacy.documents[1].body = '用户自己保存的正文'
  legacy.tasks[0].latestNote = '用户自己填写的完成说明'
  storage.set('love-points-miniprogram-v1', structuredClone(legacy))
  const state = readState()
  assert.equal(state.documents[0].title, '晚餐记录')
  assert.equal(state.documents[1].body, legacy.documents[1].body)
  assert.equal(state.tasks.find(task => task.templateId === 'task-dinner').latestNote, legacy.tasks[0].latestNote)
  assert.deepEqual(storage.get('love-points-miniprogram-v1'), legacy)
})

test('settings clears only unsaved edits, cancellation at either prompt keeps the account, two confirmations close it', async () => {
  storage.clear()
  const prompts = [], choices = []
  Object.assign(wx, {
    getStorageInfoSync: () => ({ keys: [...storage.keys()] }),
    removeStorageSync: key => storage.delete(key),
    showModal: async options => { prompts.push(options.confirmText); return { confirm: choices.shift() } },
    navigateTo: ({ url }) => navigations.push(url),
    reLaunch: ({ url }) => navigations.push(url),
    showToast() {},
  })
  const mine = 'diary-recovery-v2:local-demo:new', other = 'diary-recovery-v2:another:new'
  const drafts = 'love-points-diary-demo-v1'
  storage.set(mine, { entry: { body: 'unsaved' } })
  storage.set(other, { entry: { body: 'other' } })
  storage.set(drafts, [{ draft: true }])
  const page = path => {
    delete require.cache[require.resolve(path)]
    require(path)
    return { ...currentPage, data: structuredClone(currentPage.data), setData(patch) { Object.assign(this.data, patch) } }
  }
  page('../pages/settings/index.ts').openAccount()
  assert.equal(navigations.at(-1), '/pages/settings/account')
  const account = page('../pages/settings/account.ts')
  await account.onShow()
  assert.equal(account.data.count, 1)
  choices.push(true)
  await account.clearDrafts()
  assert.equal(storage.has(mine), false)
  assert.equal(storage.has(other), true)
  assert.equal(storage.has(drafts), true)
  prompts.length = 0
  choices.push(false, true, false)
  await account.close()
  await account.close()
  assert.deepEqual(prompts, ['继续注销', '继续注销', '确认注销'])
  assert.equal(storage.has(drafts), true)
  assert.equal(storage.has('love-points-local-closed'), false)
  choices.push(true, true)
  await Promise.all([account.close(), account.close()])
  assert.equal(prompts.length, 5)
  assert.equal(storage.has(drafts), false)
  assert.equal(storage.has(other), true)
  assert.equal(navigations.at(-1), '/pages/start/index?account=closed')
  await assert.rejects(service.getState(), /已注销/)
  const start = page('../pages/start/index.ts')
  await start.resume()
  assert.equal(start.data.status, 'closed')
  await start.restart()
  assert.equal(navigations.at(-1), '/pages/home/index')
  assert.equal(storage.has('love-points-local-closed'), false)
})
