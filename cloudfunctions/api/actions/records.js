const policy = require('../lib/personal-use.js')
const {
  db, collections, now, makeId, getDoc, requireSpace, writeOperationLog, assertActive,
} = require('../lib/shared')
const { assert } = require('../lib/errors')
const heat = require('./heat')
const health = require('./health')
const domain = require('../lib/health-domain')

const cleanText = (value, maxLength) => String(value || '').trim().slice(0, maxLength)
const validDate = (date) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  const [year, month, day] = date.split('-').map(Number)
  const parsed = new Date(Date.UTC(year, month - 1, day))
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
}
const validMedia = (media) => {
  assert(Array.isArray(media || []) && (media || []).length <= 9, 'RECORD_MEDIA_LIMIT', '一次最多保存 9 个照片或视频')
  return (media || []).map((item) => {
    const fileId = cleanText(item.fileId, 500)
    assert(fileId.startsWith('cloud://'), 'RECORD_MEDIA_INVALID', '照片或视频尚未上传完成')
    return { type: item.type === 'video' ? 'video' : 'image', fileId, posterFileId: cleanText(item.posterFileId, 500), width: Math.max(0, Number(item.width || 0)), height: Math.max(0, Number(item.height || 0)), duration: Math.max(0, Number(item.duration || 0)) }
  })
}

const list = async ({ openid, payload = {} }) => {
  const { coupleId, partnerId } = await requireSpace(openid)
  const month = cleanText(payload.month, 7)
  assert(/^\d{4}-(0[1-9]|1[0-2])$/.test(month), 'RECORD_MONTH_INVALID', '记录月份不正确')
  const date = db.command.gte(`${month}-01`).and(db.command.lte(`${month}-31`))
  const readAll = async (where) => {
    const data = []
    while (true) {
      const page = await db.collection(collections.dailyRecords).where({ ...where, date }).orderBy('date', 'desc').skip(data.length).limit(100).get()
      data.push(...page.data)
      if (page.data.length < 100) return { data }
    }
  }
  const [result, self] = await Promise.all([
    partnerId ? readAll({ coupleId, visibility: 'couple', deleted: false }) : { data: [] },
    readAll(policy.personalOnly ? { ownerOpenId: openid, deleted: false } : { coupleId, ownerOpenId: openid, deleted: false }),
  ])
  let shared = result.data.filter((item) => item.ownerOpenId === partnerId && item.type !== 'period')
  if (shared.some((item) => item.type === 'mood')) {
    const [partner, profile] = await Promise.all([
      getDoc(collections.users, partnerId), health.getOne(db, collections.healthProfiles, health.ownerId(partnerId)),
    ])
    if (partner?.coupleId !== coupleId || partner.privacy?.privateMode || !domain.shareSettings(profile?.settings?.share).mood) {
      shared = shared.filter((item) => item.type !== 'mood')
    }
  }
  const records = [...shared, ...self.data]
  const unique = [...new Map(records.map((item) => [item._id, item])).values()]
    .filter((item) => String(item.date || '').startsWith(month))
    .sort((left, right) => String(right.date).localeCompare(String(left.date)) || new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime())
  const ownerIds = [...new Set(unique.map((item) => item.ownerOpenId))]
  const owners = await Promise.all(ownerIds.map((id) => getDoc(collections.users, id)))
  const ownerNames = new Map(ownerIds.map((id, index) => [id, cleanText(owners[index]?.nickname, 24) || (id === openid ? '我' : 'TA')]))
  return unique.map((item) => ({
    id: item._id,
    date: item.date,
    type: item.type,
    title: item.title || '',
    note: item.note || '',
    mood: item.mood || '',
    periodFlow: item.type === 'period' ? item.periodFlow || '' : '',
    visibility: !policy.personalOnly && item.visibility === 'couple' ? 'couple' : 'self',
    ownerIsSelf: item.ownerOpenId === openid,
    ownerName: ownerNames.get(item.ownerOpenId) || 'TA',
    createdAt: item.createdAt ? new Date(item.createdAt).toISOString() : '',
    media: Array.isArray(item.media) ? item.media : [],
  }))
}

const save = async ({ openid, payload }) => {
  const { coupleId, spaceType } = await requireSpace(openid)
  const date = cleanText(payload.date, 10)
  assert(validDate(date), 'RECORD_DATE_INVALID', '记录日期不正确')
  const allowedTypes = new Set(['mood', 'event', 'period'])
  assert(allowedTypes.has(payload.type), 'RECORD_TYPE_INVALID', '记录类型不正确')
  const type = payload.type
  const title = cleanText(payload.title, 60)
  assert(type !== 'event' || title, 'RECORD_TITLE_REQUIRED', '请填写事件名称')
  const visibility = spaceType === 'couple' && type !== 'period' && payload.visibility === 'couple' ? 'couple' : 'self'
  const allowedFlows = new Set(['light', 'medium', 'heavy', ''])
  const periodFlow = allowedFlows.has(payload.periodFlow) ? payload.periodFlow : ''
  const recordId = cleanText(payload.id, 100) || makeId('record')
  const media = validMedia(payload.media)
  const mood = cleanText(payload.mood, 8)
  const existing = await db.runTransaction(async (transaction) => {
    assertActive((await transaction.collection(collections.users).doc(openid).get()).data)
    const old = payload.id ? await health.getOne(transaction, collections.dailyRecords, recordId) : null
    if (old) assert((policy.personalOnly || old.coupleId === coupleId) && old.ownerOpenId === openid && !old.deleted, 'FORBIDDEN', '只能编辑自己的记录')
    if (type === 'mood' && (old?.type !== type || old.date !== date || old.mood !== mood)) {
      assert(domain.validDate(date) && date <= domain.todayKey(), 'RECORD_DATE_INVALID', '只能记录今天或过去的心情')
      const stored = await health.getOne(transaction, collections.healthDays, `${health.ownerId(openid)}_${date}`)
      const day = stored ? health.projectDay(stored) : domain.emptyDay(date)
      await health.saveDailyMood(transaction, openid, day, domain.MOOD_VALUES[domain.moodIndex(mood)] || '')
    }
    const ref = transaction.collection(collections.dailyRecords).doc(recordId)
    const data = { date, type, title, mood, note: cleanText(payload.note, 500), periodFlow, visibility, media, updatedAt: now() }
    if (old) await ref.update({ data })
    else await ref.set({ data: { ...data, coupleId, ownerOpenId: openid, deleted: false, createdAt: now() } })
    return Boolean(old)
  })
  await writeOperationLog({ coupleId, openid, action: 'records.save', targetId: recordId })
  if (!existing && type === 'mood') await heat.grant({ openid, code: 'HF02', businessResourceId: recordId })
  if (!existing && type === 'event') await heat.grant({ openid, code: 'HR03', businessResourceId: recordId })
  return list({ openid, payload: { month: date.slice(0, 7) } })
}

const remove = async ({ openid, payload }) => {
  const { coupleId } = await requireSpace(openid)
  const recordId = cleanText(payload.recordId, 100)
  const record = await getDoc(collections.dailyRecords, recordId)
  assert(record && (policy.personalOnly || record.coupleId === coupleId) && record.ownerOpenId === openid && !record.deleted, 'RECORD_NOT_FOUND', '记录不存在或不可删除')
  await db.collection(collections.dailyRecords).doc(recordId).update({ data: { deleted: true, updatedAt: db.serverDate() } })
  await writeOperationLog({ coupleId, openid, action: 'records.delete', targetId: recordId })
  return list({ openid, payload: { month: String(record.date).slice(0, 7) } })
}

module.exports = { list, save, remove }
