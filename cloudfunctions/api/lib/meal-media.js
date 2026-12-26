const { cloud, hashCode } = require('./shared')
const { ApiError, assert } = require('./errors')
const { validMealPhoto, MEAL_SLOTS, validDate } = require('./health-domain')

const mealScope = (openid) => hashCode(`meal-photos:${openid}`).slice(0, 40)
const ownsMealPhoto = (fileID, scope, date, slot) => {
  if (!validMealPhoto(fileID) || !validDate(date) || !MEAL_SLOTS.includes(slot)) return false
  const [host, ...parts] = fileID.slice('cloud://'.length).split('/')
  const env = cloud.getWXContext().ENV || process.env.TCB_ENV
  return (!env || host === env || host.startsWith(`${env}.`))
    && parts.length === 5 && parts[2] === scope && parts[3] === date
    && new RegExp(`^${slot}_[0-9]+\\.(jpg|jpeg|png|webp)$`).test(parts[4])
}

// Review when attaching, including while sharing is off. Re-enabling sharing
// can then expose only images that have already passed the same check.
const checkMealPhoto = async (fileID, scope, date, slot) => {
  assert(ownsMealPhoto(fileID, scope, date, slot), 'HEALTH_PHOTO_INVALID', '请选择本人该餐次的云存储图片')
  try {
    const { fileContent } = await cloud.downloadFile({ fileID })
    assert(Buffer.isBuffer(fileContent) && fileContent.length > 0 && fileContent.length <= 1024 * 1024,
      'HEALTH_PHOTO_INVALID', '请使用压缩后小于 1 MB 的餐食图片')
    let contentType
    if (fileContent.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) contentType = 'image/jpeg'
    if (fileContent.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) contentType = 'image/png'
    if (fileContent.toString('ascii', 0, 4) === 'RIFF' && fileContent.toString('ascii', 8, 12) === 'WEBP') contentType = 'image/webp'
    assert(contentType, 'HEALTH_PHOTO_INVALID', '餐食图片格式无效')
    const result = await cloud.openapi.security.imgSecCheck({ media: { contentType, value: fileContent } })
    assert(result?.errCode === 0, 'HEALTH_PHOTO_REJECTED', '图片未通过安全检查，请重新选择')
  } catch (error) {
    if (error instanceof ApiError) throw error
    if (error?.errCode === 87014) throw new ApiError('HEALTH_PHOTO_REJECTED', '图片未通过安全检查，请重新选择')
    throw new ApiError('HEALTH_PHOTO_UNAVAILABLE', '餐食图片暂时无法校验，请稍后重试')
  }
}

// For creator-only storage, a partner cannot mint URLs directly. Sign only
// IDs selected by the server's current relationship and sharing projection.
const partnerPhotoUrls = async (ids) => {
  const urls = {}
  for (let i = 0; i < ids.length; i += 50) {
    const batch = ids.slice(i, i + 50)
    // A failed photo batch leaves the checked meals and other calendar data available.
    const result = await cloud.getTempFileURL({ fileList: batch.map((fileID) => ({ fileID, maxAge: 300 })) }).catch(() => null)
    for (const item of result?.fileList || []) {
      if (batch.includes(item.fileID) && item.status === 0 && /^https:\/\//.test(item.tempFileURL)) urls[item.fileID] = item.tempFileURL
    }
  }
  return urls
}
module.exports = { mealScope, ownsMealPhoto, checkMealPhoto, partnerPhotoUrls }
