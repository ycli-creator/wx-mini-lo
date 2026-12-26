import { CLOUD_ENV_ID, isCloudEnabled } from '../config/env'
import { MEAL_SLOTS, validDate, validMealPhoto } from '../utils/health-domain'
import type { HealthDay, MealSlot } from '../utils/health-domain'

const urls = new Map<string, { url: string; expires: number }>()
const MAX_PHOTO_EDGE = 1280

export const chooseMealPhoto = async (scope: string | undefined, date: string, slot: MealSlot): Promise<string | null> => {
  if (!isCloudEnabled() || !scope || !/^[a-zA-Z0-9_-]+$/.test(scope)) throw new Error('请先同步云端记录，再添加图片')
  if (!validDate(date) || !MEAL_SLOTS.includes(slot)) throw new Error('餐次无效')
  let picked: WechatMiniprogram.ChooseMediaSuccessCallbackResult
  try {
    picked = await wx.chooseMedia({ count: 1, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'] })
  } catch (error) {
    if (/cancel/i.test((error as { errMsg?: string })?.errMsg || String(error))) return null
    throw error
  }
  const file = picked.tempFiles[0]
  if (!file) return null
  // chooseMedia provides reliable dimensions for videos. Read the chosen image itself.
  const { width, height } = await wx.getImageInfo({ src: file.tempFilePath })
  const options: WechatMiniprogram.CompressImageOption = { src: file.tempFilePath, quality: 75 }
  if (Math.max(width, height) > MAX_PHOTO_EDGE) {
    if (width >= height) options.compressedWidth = MAX_PHOTO_EDGE
    else options.compressedHeight = MAX_PHOTO_EDGE
  }
  const compressed = await wx.compressImage(options)
  const cloudPath = `records/meals/${scope}/${date}/${slot}_${Date.now()}.jpg`
  const { fileID } = await wx.cloud.uploadFile({ filePath: compressed.tempFilePath, cloudPath, config: { env: CLOUD_ENV_ID } })
  if (!validMealPhoto(fileID) || fileID.slice(8).split('/').slice(1).join('/') !== cloudPath) throw new Error('餐食图片上传结果无效，请重试')
  return fileID
}

export const forgetMealPhotoUrl = (url: string) => {
  for (const [id, cached] of urls) if (cached.url === url) urls.delete(id)
}

export const ownMealPhotoUrls = async (
  days: HealthDay[],
  showWhileSigning?: (cached: Record<string, string>) => void,
): Promise<Record<string, string>> => {
  if (!isCloudEnabled() || typeof wx.cloud?.getTempFileURL !== 'function') return {}
  const ids = new Set(days.flatMap((day) => MEAL_SLOTS.map((slot) => day.meals?.[slot]?.photoFileId).filter(validMealPhoto)))
  const result: Record<string, string> = {}
  const missing: string[] = []
  const now = Date.now()
  for (const [id, value] of urls) if (value.expires <= now) urls.delete(id)
  for (const id of ids) {
    const cached = urls.get(id)
    if (cached) result[id] = cached.url
    else missing.push(id)
  }
  if (missing.length) showWhileSigning?.({ ...result })
  for (let i = 0; i < missing.length; i += 50) {
    const fileList = missing.slice(i, i + 50)
    const response = await wx.cloud.getTempFileURL({ fileList, config: { env: CLOUD_ENV_ID } }).catch(() => null)
    for (const item of response?.fileList || []) {
      if (item.status !== 0 || !fileList.includes(item.fileID) || !/^https:\/\//.test(item.tempFileURL)) continue
      result[item.fileID] = item.tempFileURL
      const ttl = Math.min(item.maxAge || 300, 300) * 1000 - 5000
      if (ttl > 0) urls.set(item.fileID, { url: item.tempFileURL, expires: now + ttl })
    }
  }
  return result
}
