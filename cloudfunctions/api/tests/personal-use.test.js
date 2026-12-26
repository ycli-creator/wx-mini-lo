const assert = require('node:assert/strict')
const test = require('node:test')
const cloud = require('./fake-cloud')
const sdk = require.resolve('wx-server-sdk')
require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: cloud }
const { main } = require('../index')
const { personalSpaceId } = require('../lib/shared')

const request = (account, action, payload = {}) => {
  cloud.currentOpenId = account
  return main({ action, payload })
}
const ok = async (account, action, payload) => {
  const result = await request(account, action, payload)
  assert.equal(result.ok, true, result.message)
  return result.data
}
const put = (collection, id, data) => cloud.database().collection(collection).doc(id).set({ data })
const owner = 'alice'
const other = 'bob'
const couple = 'old-couple'

test('previously bound users use their own data through both current and old clients', async () => {
  cloud.reset()
  for (const id of [owner, other]) {
    await put('users', id, { nickname: id, coupleId: couple, activeSpaceType: 'couple', personalSpaceVersion: 2,
      preferences: { usageMode: 'social' }, privacy: { searchableByCode: true, showPartner: true } })
  }
  await put('couples', couple, { members: [owner, other], status: 'active' })
  await put('documents', 'old-shared-doc', { coupleId: couple, title: 'Shared', body: 'Old shared body', deleted: false })
  const record = { coupleId: couple, visibility: 'couple', type: 'event', date: '2026-11-12', deleted: false }
  await put('daily_records', 'old-own-record', { ...record, ownerOpenId: owner, title: 'My event' })
  await put('daily_records', 'old-other-record', { ...record, ownerOpenId: other, title: 'Other event' })

  const home = await ok(owner, 'personal.home.summary', { includeHeat: true })
  assert.equal(home.bound, false)
  assert.deepEqual(home.availableSpaces, ['personal'])
  assert.equal(home.activeSpaceType, 'personal')
  assert.equal(home.preferences.usageMode, 'record')
  assert.equal(home.profile.privacy.privateMode, true)
  assert.equal(home.profile.privacy.searchableByCode, false)
  assert.equal(home.identityCode || home.profile.identityCode, '')
  assert.equal(home.documents.length, 0)
  assert.equal(home.heat, undefined)
  assert.equal(cloud.dump('users').find(row => row._id === owner).coupleId, couple)

  const month = { month: '2026-11' }
  const old = await ok(owner, 'records.list', month)
  assert.deepEqual(old.map(row => [row.id, row.visibility]), [['old-own-record', 'self']])
  const entries = await ok(owner, 'personal.records.save', { ...record, id: 'old-own-record', title: 'Edited' })
  assert.equal(entries[0].title, 'Edited')
  assert.equal(entries[0].visibility, 'self')
  await ok(owner, 'records.save', { ...record, title: 'New entry' })
  assert.ok(cloud.dump('daily_records').some(row => row.title === 'New entry' && row.coupleId === personalSpaceId(owner, 2) && row.visibility === 'self'))
  assert.deepEqual((await ok(other, 'personal.records.list', month)).map(row => row.title), ['Other event'])
  assert.equal((await request(other, 'records.delete', { recordId: 'old-own-record' })).ok, false)
  assert.equal((await request(other, 'records.save', { ...record, id: 'old-own-record', title: 'Changed' })).ok, false)
  assert.equal((await request(owner, 'documents.detail', { documentId: 'old-shared-doc' })).ok, false)
  assert.equal(cloud.dump('heat_ledgers').length, 0)

  const created = await ok(owner, 'personal.task.create', { title: 'Read', points: 20, assignee: 'self', completionRequirement: 'direct' })
  const taskId = created.selectedTaskId
  const done = await ok(owner, 'personal.task.submit', { taskId })
  assert.equal(done.tasks.find(item => item.id === taskId).status, 'done')
  assert.equal(done.personalPoints, 20)
  assert.equal((await ok(other, 'home.summary')).tasks.length, 0)
  assert.equal((await ok(other, 'points.summary')).personalPoints, 0)
  const wish = await ok(owner, 'personal.reward.create', { name: 'Coffee', cost: 5 })
  const redeemed = await ok(owner, 'personal.reward.redeem', { rewardId: wish.selectedRewardId, idempotencyKey: 'coffee-redeem-01' })
  assert.equal(redeemed.personalPoints, 15)
  assert.equal((await ok(other, 'reward.list')).items.length, 0)
  await ok(owner, 'documents.groups.create', { name: 'Notes' })
  const doc = await ok(owner, 'documents.save', { title: 'Own document', body: 'Personal contents' })
  assert.equal((await ok(owner, 'documents.detail', { documentId: doc.selectedDocumentId })).document.body, 'Personal contents')
  assert.equal((await request(other, 'documents.detail', { documentId: doc.selectedDocumentId })).ok, false)
  assert.equal(cloud.dump('notifications').length, 0)
})

test('the shipped API disables invites, old share cards, social reads and sharing preferences', async () => {
  cloud.reset()
  for (const action of ['share.create', 'share.resolve', 'invite.create', 'invite.apply', 'invite.review',
    'friends.search', 'friends.list', 'community.list', 'community.create', 'chat.list', 'chat.send',
    'notifications.list', 'heat.summary', 'health.partnerCalendar', 'space.switch', 'relationship.list',
    'profile.preferences.update', 'profile.privacy.update', 'health.change', 'personal.share.resolve']) {
    const res = await request(owner, action, { token: 'old-token', kind: 'share.settings', share: { mood: true },
      usageMode: 'social', spaceType: 'couple', personalOnly: false })
    assert.equal(res.code, 'PERSONAL_ONLY', action)
    assert.equal(res.data, null)
  }
  const read = await ok(owner, 'personal.health.read', { start: '2026-11-01', end: '2026-11-12' })
  assert.ok(Object.values(read.profile.settings.share).every(enabled => !enabled))
  assert.equal((await request('', 'share.resolve')).code, 'UNAUTHENTICATED')
})

test('closure requires a current caller-bound ticket, purges personal batches and remains closed across launches', async () => {
  cloud.reset()
  const first = await ok(owner, 'personal.home.summary')
  assert.equal(first.profile.nickname, '')
  await ok(owner, 'personal.profile.update', { nickname: '', region: '北京' })
  await ok(other, 'home.summary')
  const scope = await ok(owner, 'diary.scope')
  const own = { ownerOpenId: owner }
  for (let i = 0; i < 33; ++i) await put('diaries', 'entry-' + i, { ...own, deleted: i % 2 === 0 })
  for (const name of ['diaries', 'daily_records', 'health_profiles', 'health_days']) {
    await put(name, 'mine', own)
    await put(name, 'theirs', { ownerOpenId: other })
  }
  const personal = personalSpaceId(owner)
  for (const name of ['tasks', 'task_cycles', 'task_submissions', 'point_ledgers', 'rewards', 'redemptions', 'document_groups', 'documents']) {
    await put(name, 'mine', { coupleId: personal })
    await put(name, 'shared', { coupleId: couple })
  }
  const expired = await ok(owner, 'account.prepare')
  await cloud.database().collection('users').doc(owner).update({ data: { closeExpires: 0 } })
  assert.equal((await request(owner, 'account.close', { ...expired, confirm: true })).code, 'CONFIRM_REQUIRED')
  const ticket = await ok(owner, 'personal.account.prepare')
  assert.equal((await request(owner, 'account.close', ticket)).code, 'CONFIRM_REQUIRED')
  assert.equal((await request(other, 'account.close', { ...ticket, confirm: true, openid: owner })).code, 'CONFIRM_REQUIRED')
  assert.equal(cloud.dump('diaries').length, 35)
  const done = await ok(owner, 'personal.account.close', { ...ticket, confirm: true, openid: other })
  assert.deepEqual(done, { done: true, scope })
  assert.deepEqual(await ok(owner, 'account.close'), done)
  assert.equal((await request(owner, 'home.summary')).code, 'ACCOUNT_CLOSED')
  assert.equal((await request(owner, 'auth.login')).code, 'ACCOUNT_CLOSED')
  assert.equal(cloud.dump('users').find(row => row._id === owner).region, undefined)
  for (const name of ['diaries', 'daily_records', 'health_profiles', 'health_days']) {
    assert.deepEqual(cloud.dump(name).map(row => row._id), ['theirs'])
  }
  for (const name of ['tasks', 'task_cycles', 'task_submissions', 'point_ledgers', 'rewards', 'redemptions', 'document_groups', 'documents']) {
    assert.deepEqual(cloud.dump(name).map(row => row._id), ['shared'])
  }
  assert.deepEqual(cloud.dump('point_accounts').map(row => row._id), [personalSpaceId(other)])
  await ok(owner, 'account.restart')
  assert.notEqual(await ok(owner, 'diary.scope'), scope)
  assert.equal((await ok(owner, 'home.summary')).personalPoints, 0)
  assert.equal((await ok(owner, 'diary.list')).entries.length, 0)
  assert.equal((await request(owner, 'account.close', { ...ticket, confirm: true })).code, 'CONFIRM_REQUIRED')
  assert.equal((await request(owner, 'account.restart')).code, 'ACCOUNT_NOT_CLOSED')
})

test('failed attachment cleanup resumes without deleting another owner’s files', async t => {
  cloud.reset()
  const context = cloud.getWXContext, remove = cloud.deleteFile
  t.after(() => { cloud.getWXContext = context; cloud.deleteFile = remove })
  cloud.getWXContext = () => ({ OPENID: owner, ENV: 'test' })
  const scope = (await ok(owner, 'diary.scope')).slice(0, 32)
  const path = 'cloud://test.bucket/diary/private/images/'
  const src = path + scope + '_media_123.jpg'
  await put('diaries', 'mine', { ownerOpenId: owner, images: [{ src: path + 'other.jpg' }],
    history: [{ entry: { images: [{ src }, { src: src.replace('test.bucket', 'other.bucket') }] } }] })
  const ticket = await ok(owner, 'account.prepare')
  cloud.deleteFile = async () => ({ fileList: [{ fileID: src, status: -1 }] })
  assert.equal((await request(owner, 'account.close', { ...ticket, confirm: true })).code, 'FILE_DELETE_FAILED')
  assert.equal((await request(owner, 'home.summary')).code, 'ACCOUNT_CLOSING')
  assert.equal(cloud.dump('diaries').length, 1)
  const removed = []
  cloud.deleteFile = async ({ fileList }) => {
    removed.push(...fileList)
    return { fileList: fileList.map(fileID => ({ fileID, status: 0 })) }
  }
  assert.equal((await ok(owner, 'account.close')).done, true)
  assert.deepEqual(removed, [src])
  assert.equal(cloud.dump('diaries').length, 0)
})
