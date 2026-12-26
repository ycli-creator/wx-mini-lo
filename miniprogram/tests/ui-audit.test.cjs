const assert = require('node:assert/strict')
let definition
let saveCount = 0
let deleteCount = 0
const routes = []
const toasts = []
Object.assign(globalThis, { __LOVE_POINTS_FORCE_LOCAL__: true, Page(value) { definition = value }, wx: {
  getStorageSync() {}, setStorageSync() {}, navigateBack() {}, switchTab() {},
  showToast: ({ title }) => toasts.push(title),
  navigateTo: ({ url }) => routes.push(url),
  redirectTo: ({ url }) => routes.push(url),
  showModal: async () => ({ confirm: true }),
} })
const { lovePointsService: service } = require('../services/love-points.ts')
const { createInitialState } = require('../store/state.ts')
const page = (file) => { require('../pages/' + file + '.ts'); return { ...definition, data: structuredClone(definition.data), setData(value) { Object.assign(this.data, value) } } }
const fail = async () => { throw Error('offline') }
async function run() {
  const state = createInitialState()
  service.getState = async () => structuredClone(state)

  const record = page('records/edit')
  service.listDailyRecords = fail
  service.saveDailyRecord = async () => { saveCount++ }
  record.setData({ id: 'missing', date: '2026-10-27' })
  await record.refresh()
  assert.equal(record.data.loadError, true)
  await record.save()
  assert.equal(saveCount, 0, '加载失败不允许用空表单覆盖现有记录')
  service.listDailyRecords = async () => [{ id: 'missing', type: 'event', title: '原记录', note: '内容', media: [], ownerIsSelf: true, visibility: 'self' }]
  await record.refresh()
  assert.equal(record.data.loadError, false)
  assert.equal(record.data.title, '原记录')

  const date = '2026-10-27'
  const own = { id: 'own', date, type: 'event', title: '自己的记录', note: '', media: [], ownerIsSelf: true, visibility: 'self' }
  const other = { ...own, id: 'other', title: '他人的记录', ownerIsSelf: false }
  service.listDailyRecords = async () => [own, other]
  service.deleteDailyRecord = async () => { deleteCount++ }
  await record.onLoad({ id: other.id, date, readonly: '1' })
  assert.equal(record.data.loadError, true)
  assert.notEqual(record.data.title, other.title)
  await record.remove()
  assert.equal(deleteCount, 0)

  const calendar = page('records/index')
  calendar.onLoad({ date })
  await calendar.refresh()
  assert.equal(calendar.data.loadError, false)
  assert.deepEqual(calendar.data.selectedRecords.map(item => item.id), [own.id])
  calendar.openRecord({ currentTarget: { dataset: { id: own.id } } })
  assert.equal(routes.at(-1), '/pages/records/edit?id=own&date=2026-10-27')
  calendar.setData({ selectedRecords: [other] })
  const routeCount = routes.length
  calendar.openRecord({ currentTarget: { dataset: { id: other.id } } })
  assert.equal(routes.length, routeCount, '旧列表状态也不能打开他人的记录')

  const reward = page('reward/detail')
  const wish = { ...state.rewards[0], id: 'personal-film', pointsType: 'personal', beneficiaryType: 'self', spaceType: 'personal' }
  state.rewards.push(wish)
  reward.setData({ rewardId: 'deleted-reward' })
  await reward.refresh()
  assert.equal(reward.data.loadError, true, '指定详情不存在时不替换成另一个心愿')
  reward.setData({ rewardId: state.rewards[0].id })
  await reward.refresh()
  assert.equal(reward.data.loadError, true, '旧共同心愿不可读取')
  reward.setData({ rewardId: wish.id })
  state.personalPoints = 10
  state.sharedPoints = 300
  await reward.refresh()
  assert.equal(reward.data.balance, 10)
  assert.equal(reward.data.shortfall, Math.max(0, wish.cost - 10))

  state.personalPoints = wish.cost
  await reward.refresh()
  const toastCount = toasts.length
  service.redeemReward = async () => ({
    redemptions: [{ rewardId: wish.id, requesterIsSelf: true, status: 'pending' }],
  })
  await reward.redeem()
  assert.equal(toasts.length, toastCount, '旧状态不提示申请已发送或兑换成功')
  assert.equal(routes.at(-1), '/pages/reward/redemption?id=personal-film')
  console.log('个人记录归属、写入保护、心愿精确定位与旧兑换状态验证通过')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
