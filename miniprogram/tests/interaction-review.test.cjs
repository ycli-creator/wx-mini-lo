const assert = require('node:assert/strict')
const storage = new Map()
const opened = []
let definition
Object.assign(globalThis, {
  __LOVE_POINTS_FORCE_LOCAL__: true,
  Page(value) { definition = value },
  wx: {
    getStorageSync: key => structuredClone(storage.get(key)),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    removeStorageSync: key => storage.delete(key),
    showToast() {},
    navigateTo: ({ url }) => opened.push(url),
    chooseMedia: async () => ({ tempFiles: [{ tempFilePath: '/sample.jpg' }] }),
  },
})
const { lovePointsService: service } = require('../services/love-points.ts')
const { createInitialState, updateState } = require('../store/state.ts')
const { rewardsForFilter } = require('../utils/reward-views.ts')
const tap = id => ({ currentTarget: { dataset: { id } } })
function page(file) {
  require('../pages/' + file + '.ts')
  return {
    ...definition, data: structuredClone(definition.data),
    setData(values) {
      for (const [key, value] of Object.entries(values)) {
        const segments = key.split('.')
        const leaf = segments.pop()
        const target = segments.reduce((obj, name) => obj[name], this.data)
        target[leaf] = value
      }
    },
  }
}
async function run() {
  updateState(draft => { draft.personalPoints = 1000 })
  const saved = await service.createReward({ name: '看场电影', description: '', pointsType: 'personal', cost: 80 })
  const reward = saved.rewards.find(item => item.id === saved.selectedRewardId)
  await service.redeemReward(reward.id)
  await service.requestRefund(reward.id)
  await service.reviewRefund(false, reward.id)
  const declined = await service.getState()
  assert.equal(declined.redemptions.find(item => item.rewardId === reward.id).refundStatus, 'rejected')
  assert.equal(declined.personalPoints, 1000 - reward.cost)
  assert.equal(rewardsForFilter(declined, 'purchased').find(item => item.id === reward.id).statusLabel, '已兑换')
  assert.ok(!rewardsForFilter(declined, 'refund').some(item => item.id === reward.id))
  await assert.rejects(service.reviewRefund(false, reward.id))
  await service.requestRefund(reward.id)
  assert.equal(rewardsForFilter(await service.getState(), 'refund')[0].statusLabel, '积分待退回')
  assert.equal((await service.approveRefund(reward.id)).personalPoints, 1000)

  await service.redeemReward(reward.id)
  const redemption = page('reward/redemption')
  redemption.onLoad({ id: reward.id })
  await redemption.refresh()
  assert.equal(redemption.data.canRefund, true)
  const approveRefund = service.approveRefund
  service.approveRefund = async () => { throw Error('offline') }
  await redemption.refund()
  assert.equal(redemption.data.redemption.refundStatus, 'requested')
  assert.equal(redemption.data.canRefund, true)
  assert.equal((await service.getState()).personalPoints, 1000 - reward.cost)
  service.approveRefund = approveRefund
  await redemption.refund()
  await redemption.refund()
  assert.equal(redemption.data.redemption.refundStatus, 'approved')
  assert.equal(redemption.data.canRefund, false)
  assert.equal((await service.getState()).personalPoints, 1000)

  updateState(draft => { draft.profile.nickname = '小满'; draft.relationshipStartedAt = '2026-01-01' })
  const profile = page('profile/index')
  await profile.refresh()
  assert.equal(profile.data.loadError, false)
  assert.ok(profile.data.achievements.length > 0)
  assert.ok(profile.data.achievements.every(item => item.category === 'task'))
  profile.openDocuments()
  assert.equal(opened.at(-1), '/pages/documents/index')

  const settings = page('settings/index')
  assert.equal(settings.changePrivacy, undefined)
  assert.equal(settings.changeCalendarShare, undefined)
  await assert.rejects(service.updateProfilePrivacy({ searchableByCode: true }), /仅支持个人使用/)
  settings.openPolicies()
  assert.equal(opened.at(-1), '/pages/legal/index')

  const state = createInitialState()
  const base = { ...state.tasks[0], planType: 'daily', isCurrentCycle: true, assigneeIsSelf: true, approvalRequired: false, bothRequired: false, completionRequirement: 'direct' }
  state.tasks = [
    { ...base, id: 'direct' },
    { ...base, id: 'photo', completionRequirement: 'image' },
    { ...base, id: 'note', completionRequirement: 'note', approvalRequired: true },
    { ...base, id: 'both', bothRequired: true },
    { ...base, id: 'other', assigneeIsSelf: false },
    { ...base, id: 'expired', isCurrentCycle: false },
    { ...base, id: 'project', kind: 'project' },
  ]
  state.activeSpaceType = 'couple'
  const tasks = page('task/index')
  tasks.displayState(state)
  const submissions = []
  let finish
  service.submitTask = (note, id, evidence) => {
    submissions.push({ id, note, evidence })
    return new Promise(resolve => { finish = status => {
      const result = structuredClone(tasks.data.state)
      const task = result.tasks.find(item => item.id === id)
      task.status = status
      task.selfCompletion.completed = true
      resolve(result)
    } })
  }
  for (const id of ['project', 'other', 'expired']) await tasks.checkTask(tap(id))
  tasks.toggleTask(tap('direct'))
  assert.equal(tasks.data.expandedTaskId, 'direct')
  tasks.toggleTask(tap('direct'))
  assert.equal(tasks.data.expandedTaskId, '')
  assert.equal(submissions.length, 0)
  const click = tasks.checkTask(tap('direct'))
  await tasks.checkTask(tap('direct'))
  assert.equal(submissions.length, 1)
  assert.equal(tasks.data.completedId, '')
  finish('done')
  await click
  assert.ok(tasks.data.taskSections.find(group => group.id === 'done').tasks.some(item => item.id === 'direct'))
  assert.equal(tasks.data.todayCompleted, 1)
  await tasks.checkTask(tap('note'))
  assert.equal(tasks.data.expandedTaskId, 'note')
  await tasks.submitInline(tap('note'))
  assert.equal(submissions.length, 1)
  tasks.inlineNote({ ...tap('note'), detail: { value: '已经走完了' } })
  const pending = tasks.submitInline(tap('note'))
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(submissions.at(-1).note, '已经走完了')
  finish('pending')
  await pending
  assert.equal(tasks.data.todayCompleted, 1)
  assert.equal(tasks.data.taskSections.find(group => group.id === 'pending').tasks[0].id, 'note')
  const partial = tasks.checkTask(tap('both'))
  await new Promise(resolve => setImmediate(resolve))
  finish('partial')
  await partial
  assert.equal(tasks.data.tasks.find(item => item.id === 'both').canComplete, false)
  assert.equal(tasks.data.todayCompleted, 1)
  await tasks.checkTask(tap('photo'))
  await tasks.inlinePhoto(tap('photo'))
  service.submitTask = async (_note, _id, evidence) => {
    assert.equal(evidence[0].fileId, '/sample.jpg')
    throw Error('offline')
  }
  await tasks.submitInline(tap('photo'))
  assert.equal(tasks.data.drafts.photo.images.length, 1)
  assert.equal(tasks.data.expandedTaskId, 'photo')
  assert.equal(tasks.data.busy, false)

  const calendar = page('records/index')
  calendar.setData({ selectedDate: '2026-11-23' })
  calendar.addRecord()
  const url = new URL(opened.at(-1), 'https://preview.local')
  const editor = page('records/edit')
  await editor.onLoad(Object.fromEntries(url.searchParams))
  assert.equal(editor.data.date, '2026-11-23')
  assert.equal(editor.data.type, 'event')

  console.log('个人心愿退回积分与失败重试、个人设置、待办双触区与提交分支、日期入口验证通过')
}
run().catch(error => { console.error(error); process.exitCode = 1 })
