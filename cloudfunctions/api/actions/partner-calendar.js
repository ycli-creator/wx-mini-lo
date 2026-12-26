const { db, collections, getDoc, requireCouple } = require('../lib/shared')
const { MEAL_SLOTS, WORKOUT_TYPES, MOOD_VALUES, moodIndex, shareSettings, validDate, validateRange } = require('../lib/health-domain')
const { mealScope, ownsMealPhoto, partnerPhotoUrls } = require('../lib/meal-media')
const { getOne, ownerId, readRange, validate } = require('./health')

const unbound = () => ({ bound: false, partner: null, days: [] })
const projectDay = (row, share, scope) => {
  const day = { date: row.date }
  if (share.mood) {
    const idx = typeof row.moodValue === 'string' ? moodIndex(row.moodValue) : row.moods?.findIndex((n) => n > 0)
    if (MOOD_VALUES[idx]) day.moodValue = MOOD_VALUES[idx]
  }
  if (share.water && Number.isInteger(row.waterMl) && row.waterMl > 0 && row.waterMl <= 2000) day.waterMl = row.waterMl
  if (share.diet && MEAL_SLOTS.some((slot) => row.meals?.[slot]?.checked === true)) {
    day.meals = {}
    for (const slot of MEAL_SLOTS) {
      const meal = row.meals[slot]
      const checked = meal?.checked === true
      day.meals[slot] = { checked }
      if (checked && share.dietPhotos && ownsMealPhoto(meal.photoFileId, scope, row.date, slot)) day.meals[slot].photoFileId = meal.photoFileId
    }
  }
  if (share.workout && WORKOUT_TYPES.includes(row.workout?.type)) {
    const { type, durationMin } = row.workout
    day.workout = { type }
    if (Number.isInteger(durationMin) && durationMin >= 0 && durationMin <= 300) day.workout.durationMin = durationMin
  }
  return day
}

const calendarAccess = async (openid, user) => {
  if (!user?.coupleId) return null
  let relation
  try { relation = await requireCouple(openid, user) }
  catch (error) {
    if (['NOT_BOUND', 'COUPLE_INACTIVE', 'FORBIDDEN'].includes(error.code)) return null
    throw error
  }
  const { couple, partnerId } = relation
  if (!partnerId || couple.members.length !== 2) return null
  const [partner, profile] = await Promise.all([
    getDoc(collections.users, partnerId), getOne(db, collections.healthProfiles, ownerId(partnerId)),
  ])
  if (!partner || partner.coupleId !== couple._id) return null
  const share = shareSettings(profile?.settings?.share)
  if (partner.privacy?.privateMode) for (const key of Object.keys(share)) share[key] = false
  if (!share.diet) share.dietPhotos = false
  return { coupleId: couple._id, partnerId, nickname: partner.nickname || 'TA', share }
}

const calendarDays = (rows, diaries, share, scope) => {
  const days = new Map()
  for (const row of rows) {
    if (!validDate(row.date)) continue
    const day = projectDay(row, share, scope)
    // A date with only private activity must be indistinguishable from an empty date.
    if (Object.keys(day).length > 1) days.set(day.date, day)
  }
  if (share.diaryStatus) {
    for (const entry of diaries) {
      if (entry.deleted || entry.draft || entry.hidden || !validDate(entry.date)) continue
      const day = days.get(entry.date) || { date: entry.date }
      const diary = day.diary || { hasEntry: true, hasImage: false, count: 0 }
      diary.count++
      diary.hasImage ||= Boolean(entry.images?.length || entry.drawing)
      day.diary = diary
      days.set(entry.date, day)
    }
  }
  return [...days.values()].sort((a, b) => a.date.localeCompare(b.date))
}

module.exports = async ({ openid, user, payload }) => {
  const { start, end } = payload
  validate(() => validateRange(start, end))
  const access = await calendarAccess(openid, user)
  if (!access) return unbound()
  const { partnerId, share } = access
  const fields = { date: true }
  if (share.mood) Object.assign(fields, { moodValue: true, moods: true })
  if (share.water) fields.waterMl = true
  if (share.diet) fields.meals = true
  if (share.workout) fields.workout = true
  const [rows, diaries] = await Promise.all([
    Object.keys(fields).length > 1 ? readRange(collections.healthDays, partnerId, start, end, fields) : [],
    share.diaryStatus ? readRange(collections.diaries, partnerId, start, end,
      { date: true, hidden: true, deleted: true, draft: true, images: true, drawing: true }) : [],
  ])
  const scope = mealScope(partnerId)
  let days = calendarDays(rows, diaries, share, scope)
  const ids = days.flatMap((day) => Object.values(day.meals || {}).map((meal) => meal.photoFileId).filter(Boolean))
  const photoUrls = ids.length ? await partnerPhotoUrls([...new Set(ids)]) : null

  // Binding or consent can change during pagination and URL signing. Check
  // again before releasing the response, even when the partner has no entries.
  const latest = await calendarAccess(openid, await getDoc(collections.users, openid))
  if (!latest || latest.coupleId !== access.coupleId || latest.partnerId !== partnerId) return unbound()
  const consent = Object.fromEntries(Object.keys(share).map((key) => [key, share[key] && latest.share[key]]))
  if (Object.keys(share).some((key) => share[key] !== consent[key])) {
    days = calendarDays(rows, diaries, consent, scope)
  }
  return { bound: true, partner: { nickname: latest.nickname, share: consent }, days,
    ...(photoUrls && consent.dietPhotos ? { photoUrls } : {}) }
}
