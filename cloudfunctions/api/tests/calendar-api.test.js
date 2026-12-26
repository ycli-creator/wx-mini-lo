const assert = require('node:assert/strict')
const test = require('node:test')
// Historical collaboration scenarios run in their own Node test process.
require('../lib/personal-use').personalOnly = false
const cloud = require('./fake-cloud')
const sdk = require.resolve('wx-server-sdk')
require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: cloud }
const api = require('../index')
const domain = require('../lib/health-domain')
const { ownerId } = require('../actions/health')

const date = '2024-02-29'
const range = { start: '2024-02-01', end: date }
const put = (collection, id, data) => cloud.database().collection(collection).doc(id).set({ data })
const call = async (openid, action, payload = {}) => {
  cloud.currentOpenId = openid
  return api.main({ action, payload })
}
const ok = async (...args) => {
  const result = await call(...args)
  assert.equal(result.ok, true, result.message)
  return result.data
}
const input = (version, edit) => ({ date, version, operationId: `calendar_test_${version}`, rangeStart: range.start, rangeEnd: date, ...edit })
const change = (owner, version, edit) => ok(owner, 'health.change', input(version, edit))
const bind = async (a, b) => {
  const invite = await ok(a, 'invite.create')
  await ok(b, 'invite.apply', { code: invite.inviteCode })
  return ok(a, 'invite.review', { approved: true })
}

test('new health edits upgrade old documents, preserve counters and cycle settings, and deduplicate retries', async () => {
  cloud.reset()
  const owner = 'owner'
  await put('health_profiles', ownerId(owner), { version: 0, ownerOpenId: owner, cycles: [], recentOperations: [], settings: { cycleLength: 27, periodLength: 4 } })
  await put('health_days', `${ownerId(owner)}_${date}`, { date, ownerOpenId: owner, flow: 2, pain: 1, moods: [0, 3, 0, 0, 0], habits: [false, true, false, false, false], intimacy: [{ id: 'old' }] })
  const old = await ok(owner, 'health.read', range)
  assert.deepEqual(old.days[0].meals, domain.emptyDay(date).meals)
  assert.equal(old.days[0].waterMl, 0)
  assert.equal(old.days[0].workout, null)
  assert.equal(old.profile.settings.share.diaryStatus, false)
  await change(owner, 0, { kind: 'mood.set', value: '不开心' })
  let snapshot = await change(owner, 1, { kind: 'mood.set', value: '不开心' })
  assert.deepEqual(snapshot.days[0].moods, [0, 2, 0, 1, 0])
  snapshot = await change(owner, 2, { kind: 'mood.set', value: '' })
  assert.deepEqual(snapshot.days[0].moods, [0, 2, 0, 0, 0])
  const edits = [
    { kind: 'water.set', waterMl: 2000 }, { kind: 'meal.save', slot: 'breakfast', checked: true },
    { kind: 'workout.save', type: 'shoulders', durationMin: 60, note: '好'.repeat(125) },
    { kind: 'share.settings', share: { water: false, diaryStatus: true } },
    { kind: 'settings', cycleLength: 28, periodLength: 5 },
  ]
  for (const edit of edits) {
    const version = snapshot.profile.version
    snapshot = await change(owner, version, edit)
    assert.deepEqual(await change(owner, version, edit), snapshot)
    assert.equal((await call(owner, 'health.change', input(version, { ...edit, operationId: 'different_operation' }))).ok, false)
  }
  const day = snapshot.days[0]
  assert.equal(day.workout.note.length, 120)
  assert.equal(day.flow, 2)
  assert.equal(day.pain, 1)
  assert.deepEqual(day.intimacy, [{ id: 'old' }])
  assert.deepEqual(day.habits, [true, true, true, true, false])
  assert.deepEqual(snapshot.profile.settings.share, { ...domain.shareSettings(), water: false, diaryStatus: true })
  assert.deepEqual((await ok(owner, 'health.statistics', { year: 2024 })).days[0], day)
  snapshot = await change(owner, 8, { kind: 'workout.save', type: 'rest', durationMin: 45 })
  assert.equal(snapshot.days[0].workout.durationMin, 0)
  assert.equal(snapshot.days[0].habits[3], false)
  snapshot = await change(owner, 9, { kind: 'workout.clear' })
  assert.equal(snapshot.days[0].workout, null)
})

test('invalid health values, ranges and media are rejected without changing the version', async (t) => {
  cloud.reset()
  const owner = 'author'
  const { mealPhotoScope } = await ok(owner, 'health.read', range)
  const good = `cloud://test.bucket/records/meals/${mealPhotoScope}/${date}/lunch_123.jpg`
  const meal = (photoFileId) => ({ kind: 'meal.save', slot: 'lunch', checked: true, photoFileId })
  const invalid = [
    ...[-1, 2001, 15.5, '100'].map((waterMl) => ({ kind: 'water.set', waterMl })),
    { kind: 'mood.set', value: '生气' }, { kind: 'mood.set' }, { kind: 'workout.save', type: 'other' },
    ...[-1, 301, 32.5, '30'].map((durationMin) => ({ kind: 'workout.save', type: 'core', durationMin })),
    { kind: 'workout.save', type: 'core', note: {} }, { ...meal(''), slot: 'snack' }, { ...meal(''), checked: 1 },
    ...['https://test/image.jpg', 'wxfile://tmp/local.jpg', 'cloud://test/diary/private/images/a.jpg',
      good.replace(mealPhotoScope, 'another_owner'), good.replace('lunch_', 'dinner_'), good.replace(date, '2024-02-01'),
      good.replace('.jpg', '.svg'), good.replace('lunch_', '../lunch_'), good + '?x=1'].map(meal),
    ...[{ flow: true }, { mood: 1 }, { diaryStatus: 'false' }, null, []].map((share) => ({ kind: 'share.settings', share })),
  ]
  for (const edit of invalid) assert.equal((await call(owner, 'health.change', input(0, edit))).ok, false, JSON.stringify(edit))
  cloud.storeFile(good, Buffer.from('text'))
  assert.equal((await call(owner, 'health.change', input(0, meal(good)))).code, 'HEALTH_PHOTO_INVALID')
  cloud.storeFile(good, [255, 216, 255, 224])
  const review = t.mock.method(cloud.openapi.security, 'imgSecCheck', async () => { throw { errCode: 87014 } })
  assert.equal((await call(owner, 'health.change', input(0, meal(good)))).code, 'HEALTH_PHOTO_REJECTED')
  review.mock.mockImplementation(async () => { throw Error('offline') })
  assert.equal((await call(owner, 'health.change', input(0, meal(good)))).code, 'HEALTH_PHOTO_UNAVAILABLE')
  assert.deepEqual((await ok(owner, 'health.read', range)).days, [])
  assert.equal((await ok(owner, 'health.read', range)).profile.version, 0)
  assert.equal((await call(owner, 'health.partnerCalendar', { start: date, end: domain.addDays(date, 63) })).ok, false)
  assert.equal((await call(owner, 'health.partnerCalendar', { start: date, end: '2024-02-30' })).ok, false)
})

test('partner calendar reads the reciprocal active relationship, filters every share flag, and aggregates only published diary status', async () => {
  cloud.reset()
  const a = 'calendar-reader', b = 'calendar-author', outsider = 'third-account'
  const unbound = { bound: false, partner: null, days: [] }
  await bind(a, b)
  const read = (user = a) => ok(user, 'health.partnerCalendar', { ...range, partnerOpenId: b, ownerOpenId: b, share: { diaryStatus: true } })
  assert.deepEqual(await read(outsider), unbound)
  const { mealPhotoScope } = await ok(b, 'health.read', range)
  const file = `cloud://test.bucket/records/meals/${mealPhotoScope}/${date}/lunch_123.jpg`
  cloud.storeFile(file, [255, 216, 255, 224])
  await change(b, 0, { kind: 'mood.set', value: '不开心' })
  await change(b, 1, { kind: 'water.set', waterMl: 1350 })
  await change(b, 2, { kind: 'workout.save', type: 'core', durationMin: 45, note: 'private workout memo' })
  await change(b, 3, { kind: 'meal.save', slot: 'lunch', checked: true, photoFileId: file })
  await change(b, 4, { kind: 'cycle.save', start: date, end: date })
  await change(b, 5, { kind: 'flow', value: 4 })
  await change(b, 6, { kind: 'pain', value: 5 })
  await change(b, 7, { kind: 'intimacy.save', time: '20:20', method: 1 })
  await change(b, 8, { kind: 'intimacy.save', date: '2024-02-04', time: '22:30', method: 0 })
  const onlyDiary = '2024-02-06'
  for (let i = 0; i < 110; i++) await put('diaries', `diary_${i}`, { ownerOpenId: b, date: onlyDiary,
    title: 'private title', body: 'private text', hidden: i === 0, deleted: i === 1, draft: i === 2,
    images: i === 109 ? [{ src: 'cloud://test/diary/private/images/secret.jpg' }] : [], audio: ['private audio'] })
  await put('diaries', 'not_in_month', { ownerOpenId: b, date: '2024-03-01' })
  await put('diaries', 'other_account', { ownerOpenId: outsider, date })
  const first = await read()
  assert.deepEqual(first.days, [{ date, moodValue: '不开心', waterMl: 1350, meals: { breakfast: { checked: false }, lunch: { checked: true, photoFileId: file }, dinner: { checked: false } }, workout: { type: 'core', durationMin: 45 } }])
  assert.deepEqual(Object.keys(first.photoUrls), [file])
  assert.deepEqual((await read(b)).days, [])
  let version = 9
  const share = async (patch) => { await change(b, version++, { kind: 'share.settings', share: patch }); return read() }
  const withDiary = await share({ diaryStatus: true })
  assert.deepEqual(withDiary.days[0], { date: onlyDiary, diary: { hasEntry: true, hasImage: true, count: 107 } })
  assert.doesNotMatch(JSON.stringify(withDiary), /ownerOpenId|calendar-author|private |diary\/private|intimacy|cycles|flow|pain|"note"|"title"|"body"|"audio"|"drawing"|"images"/)
  const noPhotos = await share({ dietPhotos: false })
  assert.equal(noPhotos.days[1].meals.lunch.checked, true)
  assert.ok(!JSON.stringify(noPhotos).includes(file))
  for (const [toggle, field] of [['mood', 'moodValue'], ['water', 'waterMl'], ['diet', 'meals'], ['workout', 'workout'], ['diaryStatus', 'diary']]) {
    const result = await share({ [toggle]: false })
    assert.ok(result.days.every((day) => !(field in day)))
  }
  assert.deepEqual((await read()).days, [])
  await share(domain.shareSettings())
  await ok(b, 'profile.privacy.update', { privateMode: true })
  const hidden = await read()
  assert.deepEqual(hidden.days, [])
  assert.ok(Object.values(hidden.partner.share).every((flag) => flag === false))
  const couple = cloud.dump('couples')[0]
  const set = (name, id, data) => cloud.database().collection(name).doc(id).update({ data })
  await set('users', b, { coupleId: 'different-couple' })
  assert.deepEqual(await read(), unbound)
  await set('users', b, { coupleId: couple._id })
  await set('couples', couple._id, { members: [b, outsider] })
  assert.deepEqual(await read(), unbound)
  await set('couples', couple._id, { members: [a, b], status: 'archived' })
  assert.deepEqual(await read(), unbound)
})

test('withdrawing photo consent or unbinding during URL signing also removes the in-flight result', async (t) => {
  cloud.reset()
  const a = 'reader', b = 'author'
  await bind(a, b)
  const { mealPhotoScope } = await ok(b, 'health.read', range)
  const photoFileId = `cloud://test/records/meals/${mealPhotoScope}/${date}/dinner_1.jpg`
  cloud.storeFile(photoFileId, [255, 216, 255, 224])
  await change(b, 0, { kind: 'meal.save', slot: 'dinner', checked: true, photoFileId })
  await change(b, 1, { kind: 'share.settings', share: { diaryStatus: false, mood: false } })
  const sign = cloud.getTempFileURL.bind(cloud)
  const hook = t.mock.method(cloud, 'getTempFileURL', async (request) => {
    await change(b, 2, { kind: 'share.settings', share: { dietPhotos: false, mood: true } })
    return sign(request)
  })
  const revoked = await ok(a, 'health.partnerCalendar', range)
  assert.equal(revoked.partner.share.dietPhotos, false)
  assert.equal(revoked.partner.share.mood, false, 'newly enabled fields are read on the next request')
  assert.deepEqual(revoked.days[0].meals.dinner, { checked: true })
  assert.ok(!JSON.stringify(revoked).includes(photoFileId))
  await change(b, 3, { kind: 'share.settings', share: { dietPhotos: true } })
  hook.mock.mockImplementation(async (request) => {
    await cloud.database().collection('couples').doc(cloud.dump('couples')[0]._id).update({ data: { status: 'archived' } })
    return sign(request)
  })
  assert.deepEqual(await ok(a, 'health.partnerCalendar', range), { bound: false, partner: null, days: [] })
})

test('an unavailable meal URL preserves the shared check-in and never signs private diary media', async (t) => {
  cloud.reset()
  await bind('reader', 'author')
  const { mealPhotoScope } = await ok('author', 'health.read', range)
  const meal = `cloud://test/records/meals/${mealPhotoScope}/${date}/lunch_1.jpg`
  await put('health_days', `${ownerId('author')}_${date}`, {
    date, ownerOpenId: 'author', waterMl: 800, meals: {
      breakfast: { checked: true, photoFileId: 'cloud://test/diary/private/images/private.jpg' },
      lunch: { checked: true, photoFileId: meal },
    },
  })
  const sign = t.mock.method(cloud, 'getTempFileURL', async () => { throw Error('storage unavailable') })
  const response = await ok('reader', 'health.partnerCalendar', range)
  assert.deepEqual(sign.mock.calls[0].arguments[0].fileList, [{ fileID: meal, maxAge: 300 }])
  assert.deepEqual(response.days, [{ date, waterMl: 800, meals: {
    breakfast: { checked: true }, lunch: { checked: true, photoFileId: meal }, dinner: { checked: false },
  } }])
  assert.deepEqual(Object.keys(response.photoUrls || {}), [])
  assert.doesNotMatch(JSON.stringify(response), /diary\/private/)
})

test('the legacy event feed in the calendar also respects period privacy and mood opt-out', async () => {
  cloud.reset()
  await bind('a', 'b')
  const coupleId = cloud.dump('couples')[0]._id
  for (const type of ['period', 'mood', 'event']) await put('daily_records', type,
    { date, type, coupleId, visibility: 'couple', deleted: false, ownerOpenId: 'a', periodFlow: 'heavy' })
  const list = () => ok('b', 'records.list', { month: date.slice(0, 7) })
  assert.deepEqual((await list()).map((row) => row.type).sort(), ['event', 'mood'])
  await change('a', 0, { kind: 'share.settings', share: { mood: false } })
  const records = await list()
  assert.deepEqual(records.map((row) => row.type), ['event'])
  assert.equal(records[0].periodFlow, '')
})

test('saving a legacy mood updates the authoritative observation in the same transaction', async () => {
  cloud.reset()
  const record = { type: 'mood', date, mood: '😊', visibility: 'self' }
  cloud.failNextSet('daily_records')
  assert.equal((await call('legacy', 'records.save', record)).ok, false)
  assert.deepEqual((await ok('legacy', 'health.read', range)).days, [])
  const [saved] = await ok('legacy', 'records.save', record)
  assert.equal((await ok('legacy', 'health.read', range)).days[0].moodValue, '开心')
  await ok('legacy', 'records.save', { ...record, id: saved.id, mood: '😤' })
  const [day] = (await ok('legacy', 'health.read', range)).days
  assert.equal(day.moodValue, '不开心')
  assert.deepEqual(day.moods, [0, 0, 0, 1, 0])
})
