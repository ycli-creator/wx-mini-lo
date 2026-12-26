import type { DiaryEntry } from './diary'
import type { DiaryImage } from './diary-media'

// The existing server accepts only private cloud IDs and requires content
// for a published entry. Other devices get a readable notice for photo-only
// entries. Never replace text unless we recorded that we supplied the notice.
const PHOTO_NOTICE = '照片仅在添加时的设备上可见'
const HAS_PHOTOS = 'diary-device-photos-v1'
interface Snapshot { version: number; photos: DiaryImage[]; notice: boolean }
const keyFor = (scope: string, id: string) => `${HAS_PHOTOS}:${scope}:${id}`
export const hasDevicePhotos = () => wx.getStorageSync(HAS_PHOTOS) === true
const snapshots = (scope: string, id: string): Snapshot[] =>
  wx.getStorageSync<Snapshot[]>(keyFor(scope, id)) || []

export const attachDevicePhotos = (entry: DiaryEntry, scope: string): DiaryEntry => {
  const revision = snapshots(scope, entry.id).find((s) => s.version <= entry.version)
  if (!revision?.photos.length) return entry
  return {
    ...entry,
    body: revision.notice && entry.body === PHOTO_NOTICE ? '' : entry.body,
    images: [...(entry.images || []), ...revision.photos],
  }
}

export const prepareDevicePhotos = (entry: Omit<DiaryEntry, 'createdAt' | 'updatedAt'>, scope: string) => {
  const images = entry.images || []
  const photos = images.filter((image) => !image.src.startsWith('cloud://'))
  const cloud = images.filter((image) => image.src.startsWith('cloud://'))
  if (photos.some((image) => !image.src.startsWith(`${wx.env.USER_DATA_PATH}/diary-${image.id}.`))) {
    throw new Error('图片尚未保存到本机，请重新选择')
  }
  const previous = snapshots(scope, entry.id)
  const notice = !!photos.length && !entry.draft && !entry.body.trim() && !cloud.length && !entry.audio?.length && !entry.drawing
  const payload = { ...entry, images: cloud, body: notice ? PHOTO_NOTICE : entry.body }
  const commit = (saved: DiaryEntry) => {
    if (!photos.length && !previous.length) return saved
    // Only bind files to a confirmed version. A failed write remains in the
    // editor's recovery cache and can be retried with the same mutation.
    const next = [{ version: saved.version, photos, notice },
      ...previous.filter((s) => s.version < saved.version)].slice(0, 11)
    try {
      if (!hasDevicePhotos()) wx.setStorageSync(HAS_PHOTOS, true)
      wx.setStorageSync(keyFor(scope, saved.id), next)
    } catch {
      throw new Error('图片关联失败，请清理本机空间后重试保存')
    }
    const retained = new Set(next.flatMap((snapshot) => snapshot.photos.map((photo) => photo.src)))
    for (const photo of previous[10]?.photos || []) {
      if (!retained.has(photo.src)) releaseDevicePhoto(photo)
    }
    return { ...saved, images: [...(saved.images || []), ...photos], body: entry.body }
  }
  return { payload, commit }
}

// Only remove files created by this picker, never a caller-provided path.
export const releaseDevicePhoto = (image: DiaryImage) => {
  const prefix = `${wx.env.USER_DATA_PATH}/diary-${image.id}.`
  if (!/^media_[a-zA-Z0-9_]+$/.test(image.id) || !image.src.startsWith(prefix)
    || !/^[a-z0-9]{2,5}$/.test(image.src.slice(prefix.length))) return
  try { wx.getFileSystemManager().unlink({ filePath: image.src, fail() {} }) } catch { /* Best effort. */ }
}
