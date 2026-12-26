const { randomBytes } = require('node:crypto')
const { db, cloud, collections, hashCode, personalSpaceId, assertActive, diaryScope, newUser } = require('../lib/shared')
const { assert } = require('../lib/errors')
const { mealScope, ownsMealPhoto } = require('../lib/meal-media')

const token = () => randomBytes(24).toString('hex')
const withUser = (openid, handler) => db.runTransaction(async tx => {
  const ref = tx.collection(collections.users).doc(openid)
  const user = (await ref.get()).data
  assert(user, 'ACCOUNT_MISSING', '请重新打开小程序')
  return handler(user, ref, tx)
})

const prepare = ({ openid }) => withUser(openid, async (user, ref) => {
  assertActive(user)
  const ticket = token()
  await ref.update({ data: { closeTicket: hashCode(ticket), closeExpires: Date.now() + 300000 } })
  return { ticket }
})

// A client can put another person's file ID in a record. Never pass arbitrary
// references to the privileged storage API. Older unscoped uploads stay untouched.
const ownedFiles = (rows, openid, scope) => {
  const env = cloud.getWXContext().ENV || process.env.TCB_ENV
  const ids = new Set()
  const prefix = scope.slice(0, 32) + '_'
  const inspect = (value, field) => {
    if (typeof value === 'object' && value) {
      for (const [key, child] of Object.entries(value)) inspect(child, key)
      return
    }
    if (!['fileId', 'posterFileId', 'avatarUrl', 'backgroundUrl', 'src', 'drawing', 'photoFileId'].includes(field)
      || typeof value !== 'string' || !value.startsWith('cloud://')) return
    const [host, ...parts] = value.slice(8).split('/')
    assert(env, 'ENV_MISSING', '暂时无法核实附件归属，请稍后重试')
    if (!(host === env || host.startsWith(env + '.'))) return
    const name = parts.pop()
    if (parts.join('/').startsWith('records/meals/')) {
      if (ownsMealPhoto(value, mealScope(openid), parts[3], name.split('_')[0])) ids.add(value)
      return
    }
    if (/^(diary\/private\/(images|audio|drawings)|profiles(\/backgrounds)?|tasks\/(gallery|evidence)|records\/(image|video|poster))$/.test(parts.join('/'))
      && name.startsWith(prefix) && /^[a-zA-Z0-9_-]+\.[a-zA-Z0-9]{1,10}$/.test(name)) ids.add(value)
  }
  inspect(rows)
  return [...ids]
}

const deleteFiles = async ids => {
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50)
    const { fileList } = await cloud.deleteFile({ fileList: batch })
    // -503003 means a previous attempt already removed the object.
    assert(batch.every(id => fileList.some(file => file.fileID === id && [0, -503003].includes(file.status))),
      'FILE_DELETE_FAILED', '部分附件未能清理，请重试')
  }
}

const targetsFor = (openid, version) => {
  const own = { ownerOpenId: openid }
  const spaces = Array.from({ length: version + 1 }, (_, i) => personalSpaceId(openid, i))
  const targets = ['diaries', 'healthDays', 'healthProfiles', 'dailyRecords'].map(key => [key, own])
  targets.push(['operationLogs', { actorOpenId: openid }], ['notifications', { recipientOpenId: openid }])
  for (const key of ['tasks', 'taskCycles', 'submissions', 'accounts', 'ledgers', 'rewards', 'redemptions', 'documentGroups', 'documents']) {
    targets.push([key, { coupleId: db.command.in(spaces) }])
  }
  return targets
}

const close = async ({ openid, payload }) => {
  const started = Date.now()
  const user = await withUser(openid, async (current, ref) => {
    if (current.accountStatus === 'closed' || current.accountStatus === 'closing') return current
    assert(typeof payload.ticket === 'string' && current.closeTicket === hashCode(payload.ticket)
      && current.closeExpires > Date.now() && payload.confirm === true,
      'CONFIRM_REQUIRED', '请重新确认注销账号')
    const patch = { accountStatus: 'closing', closeTicket: '', closeExpires: 0, closeId: token() }
    await ref.update({ data: patch })
    return { ...current, ...patch }
  })
  const scope = diaryScope(openid, user)
  if (user.accountStatus === 'closed') return { done: true, scope }
  const version = user.personalSpaceVersion || 0
  const targets = targetsFor(openid, version)
  const checkJob = current => assert(current.accountStatus === 'closing' && current.closeId === user.closeId,
    'ACCOUNT_CHANGED', '账号状态已变化，请重新打开小程序')

  // Resume after interruption by re-reading the first remaining batch. Keep
  // the record until all owned attachments have been removed successfully.
  for (let i = user.closeOffset || 0; i < targets.length; i += 4) {
    await Promise.all(targets.slice(i, i + 4).map(async ([key, where]) => {
      while (Date.now() - started < 8000) {
        const { data } = await db.collection(collections[key]).where(where).limit(15).get()
        if (!data.length) break
        const ids = ownedFiles(data, openid, scope)
        if (ids.length) {
          await withUser(openid, checkJob)
          await deleteFiles(ids)
        }
        await withUser(openid, async (current, ref, tx) => {
          checkJob(current)
          for (const row of data) await tx.collection(collections[key]).doc(row._id).remove()
        })
        if (data.length < 15) break
      }
    }))
    if (Date.now() - started >= 8000) {
      await withUser(openid, async (current, ref) => {
        checkJob(current)
        await ref.update({ data: { closeOffset: i } })
      })
      return { done: false }
    }
  }
  await withUser(openid, checkJob)
  await deleteFiles(ownedFiles([user], openid, scope))
  await withUser(openid, async (current, ref) => {
    checkJob(current)
    // Keep only the opt-out marker and scope generation, never the profile.
    await ref.set({ data: { accountStatus: 'closed', personalSpaceVersion: version, accountEpoch: user.accountEpoch || '' } })
  })
  return { done: true, scope }
}

const restart = ({ openid }) => withUser(openid, async (user, ref) => {
  assert(user.accountStatus === 'closed', 'ACCOUNT_NOT_CLOSED', '请重新打开小程序')
  await ref.set({ data: { ...newUser(), personalSpaceVersion: (user.personalSpaceVersion || 0) + 1, accountEpoch: token() } })
  return { started: true }
})

module.exports = { prepare, close, restart }
