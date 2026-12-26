const assert = require('node:assert/strict')
let definition
const routes = []
Object.assign(globalThis, { __LOVE_POINTS_FORCE_LOCAL__: true, Page(value) { definition = value }, wx: {
  getStorageSync() {}, setStorageSync() {}, showToast() {},
  navigateTo({ url }) { routes.push(['push', url]) },
  switchTab({ url }) { routes.push(['tab', url]) },
} })
const { lovePointsService: service } = require('../services/love-points.ts')
const { createInitialState } = require('../store/state.ts')
const makePage = () => ({ ...definition, data: structuredClone(definition.data), setData(value) { Object.assign(this.data, value) } })
async function run() {
  const state = createInitialState()
  service.getState = async () => structuredClone(state)
  require('../pages/home/index.ts')
  const home = makePage()
  const daily = { ...state.tasks[0], id: 'daily', kind: 'one_time', planType: 'daily', isCurrentCycle: true, assigneeIsSelf: true, reviewerIsSelf: false, bothRequired: false, status: 'todo' }
  const done = { ...daily, id: 'done', status: 'done' }
  const review = { ...daily, id: 'review', status: 'pending', assigneeIsSelf: false, reviewerIsSelf: true }
  const expired = { ...daily, id: 'old', isCurrentCycle: false }
  state.tasks = [done, expired, daily, review]
  await home.refresh()
  assert.equal(home.data.task.id, 'daily', '首页不提示处理别人的待办')
  state.tasks.push({ ...review, id: 'own-settlement', assigneeIsSelf: true })
  await home.refresh()
  assert.equal(home.data.task.id, 'own-settlement')
  assert.equal(home.data.taskSectionTitle, '待结算')
  state.tasks = [done, expired, daily]
  await home.refresh()
  assert.equal(home.data.task.id, 'daily', '跳过已完成与过期周期')
  state.tasks = [{ ...daily, status: 'partial', bothRequired: true, selfCompletion: { completed: true } }, done, expired]
  await home.refresh()
  assert.equal(home.data.hasTask, false, '双方待办已完成自己的部分后不再提示待我处理')
  state.tasks = [{ ...daily, planType: 'weekly' }]
  await home.refresh()
  assert.equal(home.data.taskSectionTitle, '接下来')
  state.tasks = [{ ...daily, kind: 'project', planType: 'long_term', projectSteps: [{ assigneeIsSelf: false, status: 'todo' }], progressPercent: 50 }]
  await home.refresh()
  assert.equal(home.data.hasTask, false)
  state.tasks[0].progressPercent = 100
  await home.refresh()
  assert.equal(home.data.hasTask, true, '全部环节完成后显示最终结算入口')

  require('../pages/profile/index.ts')
  const profile = makePage()
  assert.equal(profile.openPosts, undefined)
  assert.equal(profile.createPost, undefined)
  profile.openPoints()
  assert.deepEqual(routes.at(-1), ['push', '/pages/points/index'])
  profile.openSettings()
  assert.deepEqual(routes.at(-1), ['push', '/pages/settings/index'])
  console.log('首页个人待办优先级和个人页导航验证通过')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
