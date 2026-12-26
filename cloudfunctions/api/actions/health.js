const policy = require('../lib/personal-use.js')
const { db, collections, hashCode, assertActive } = require('../lib/shared')
const { ApiError, assert } = require('../lib/errors')
const domain = require('../lib/health-domain')
const { mealScope, checkMealPhoto } = require('../lib/meal-media')

// Ownership always comes from the verified caller, independent of relationship state.
const ownerId = (openid) => `health_${hashCode(openid)}`
const getOne = async (context, collection, id) => {
  try { return (await context.collection(collection).doc(id).get()).data || null }
  catch (error) {
    // wx-server-sdk throws for absent documents by default, including first use.
    if (String(error.errMsg || error.message || error).includes(`document with _id ${id} does not exist`)) return null
    throw error
  }
}
const { normalizeDay: projectDay } = domain
const projectProfile = (stored) => {
  const profile = domain.normalizeProfile(stored)
  if (policy.personalOnly) profile.settings.share = Object.fromEntries(Object.keys(profile.settings.share).map(key => [key, false]))
  return profile
}
const validate = (callback) => {
  try { return callback() } catch (error) { throw new ApiError('HEALTH_INPUT_INVALID', error.message) }
}
const readRange = async (collection, openid, start, end, fields) => {
  const rows = []
  for (let offset = 0; ; offset += 100) {
    let query = db.collection(collection).where({ ownerOpenId: openid, date: db.command.gte(start).and(db.command.lte(end)) })
      .orderBy('date', 'asc').skip(offset).limit(100)
    if (fields) query = query.field(fields)
    const page = await query.get()
    rows.push(...page.data)
    if (page.data.length < 100) return rows
  }
}
const read = async ({ openid, payload = {} }) => {
  const { start, end } = payload
  validate(() => domain.validateRange(start, end))
  const [profile, rows] = await Promise.all([
    getOne(db, collections.healthProfiles, ownerId(openid)), readRange(collections.healthDays, openid, start, end),
  ])
  return { profile: projectProfile(profile), days: rows.map(projectDay), mealPhotoScope: mealScope(openid) }
}
const change = async ({ openid, payload = {} }) => {
  validate(() => domain.validateRange(payload.rangeStart, payload.rangeEnd))
  assert(domain.validDate(payload.date), 'HEALTH_DATE_INVALID', '记录日期不正确')
  const profileId = ownerId(openid)
  const dayId = `${profileId}_${payload.date}`
  const range = { start: payload.rangeStart, end: payload.rangeEnd }
  if (payload.kind === 'meal.save' && payload.checked === true && payload.photoFileId) {
    const profile = projectProfile(await getOne(db, collections.healthProfiles, profileId))
    if (profile.recentOperations.includes(payload.operationId)) return read({ openid, payload: range })
    validate(() => domain.applyChange(profile, domain.emptyDay(payload.date), payload))
    await checkMealPhoto(payload.photoFileId, mealScope(openid), payload.date, payload.slot)
  }
  await db.runTransaction(async (transaction) => {
    assertActive((await transaction.collection(collections.users).doc(openid).get()).data)
    const stored = await getOne(transaction, collections.healthProfiles, profileId)
    const storedDay = await getOne(transaction, collections.healthDays, dayId)
    const result = validate(() => domain.applyChange(projectProfile(stored), storedDay || { date: payload.date }, payload))
    if (result.duplicate) return
    await transaction.collection(collections.healthProfiles).doc(profileId).set({ data: { ...result.profile, ownerOpenId: openid, updatedAt: new Date() } })
    if (result.dayChanged) await transaction.collection(collections.healthDays).doc(dayId).set({ data: { ...result.day, ownerOpenId: openid, updatedAt: new Date() } })
  })
  return read({ openid, payload: range })
}
// Called inside the originating diary/legacy record transaction.
const saveDailyMood = async (transaction, openid, day, value) => {
  const next = domain.setDayMood(day, value)
  if (next.moodValue !== day.moodValue) {
    const profileId = ownerId(openid)
    const profile = projectProfile(await getOne(transaction, collections.healthProfiles, profileId))
    await transaction.collection(collections.healthProfiles).doc(profileId).set({ data: { ...profile, version: profile.version + 1, ownerOpenId: openid, updatedAt: new Date() } })
    await transaction.collection(collections.healthDays).doc(`${profileId}_${day.date}`).set({ data: { ...next, ownerOpenId: openid, updatedAt: new Date() } })
  }
  return next.moodValue
}
const statistics = async ({ openid, payload = {} }) => {
  assert(Number.isInteger(payload.year) && payload.year >= 1970 && payload.year <= 2100, 'HEALTH_INPUT_INVALID', '年份不正确')
  const profile = projectProfile(await getOne(db, collections.healthProfiles, ownerId(openid)))
  const days = []
  for (let offset = 0; ; offset += 100) {
    const page = await db.collection(collections.healthDays).where({ ownerOpenId: openid }).orderBy('date', 'asc').skip(offset).limit(100).get()
    days.push(...page.data.map(projectDay))
    if (page.data.length < 100) break
  }
  return domain.statisticsFor({ profile, days }, payload.year)
}
module.exports = { read, change, statistics, ownerId, getOne, projectProfile, projectDay, readRange, validate, saveDailyMood }
