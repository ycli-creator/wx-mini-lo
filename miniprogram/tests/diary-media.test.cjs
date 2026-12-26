const assert = require('node:assert/strict')
const copied = []
const states = []
const completed = []
let copyFails = false
let uploads = 0
const handlers = {}
Object.assign(globalThis, { __LOVE_POINTS_FORCE_LOCAL__: true, wx: {
  env: { USER_DATA_PATH: 'http://usr' },
  getFileSystemManager: () => ({ copyFile(options) { if (copyFails) options.fail({ errMsg: 'disk full' }); else { copied.push(options); options.success() } } }),
  chooseMedia: async () => ({ tempFiles: [{ tempFilePath: 'http://tmp/photo.jpg' }, { tempFilePath: 'http://tmp/other.jpg' }] }),
  getImageInfo: async () => ({ width: 640, height: 480 }),
  authorize: async () => ({}),
  getRecorderManager: () => ({
    onStart(fn) { handlers.start = fn }, onStop(fn) { handlers.stop = fn }, onError(fn) { handlers.error = fn }, onInterruptionBegin(fn) { handlers.interruption = fn },
    start() { queueMicrotask(() => handlers.start()) },
    stop() { handlers.stop({ tempFilePath: 'http://tmp/recording.mp3', duration: 2500 }) },
  }),
  cloud: { uploadFile: async () => { uploads++; return { fileID: 'cloud://unused' } }, getTempFileURL: async () => ({ fileList: [{ status: 0, tempFileURL: 'https://example.invalid/signed-audio' }] }) },
} })
const { chooseDiaryImages, createDiaryRecorder, uploadDiaryAudio, diaryMediaUrl } = require('../services/diary-media.ts')
const tick = () => new Promise((resolve) => setImmediate(resolve))
async function run() {
  const images = await chooseDiaryImages()
  assert.equal(images.length, 2)
  assert.match(images[0].src, /^http:\/\/usr\/diary-/)
  assert.equal(copied.length, 2)
  // Each completed image is handed to the editor before a later image fails.
  let calls = 0
  wx.getImageInfo = async () => { if (++calls === 2) throw new Error('second image failed'); return { width: 100, height: 100 } }
  const persisted = []
  await assert.rejects(chooseDiaryImages(2, false, (image) => persisted.push(image)), /second image failed/)
  assert.equal(persisted.length, 1)
  const recorder = createDiaryRecorder({ onComplete: (audio) => completed.push(audio), onError() {}, onStateChange: (value) => states.push(value) })
  await recorder.start()
  copyFails = true
  recorder.stop()
  await tick()
  assert.equal(recorder.hasPending(), true)
  assert.equal(completed.length, 0)
  copyFails = false
  await recorder.retry()
  assert.equal(recorder.hasPending(), false)
  assert.equal(completed.length, 1)
  assert.equal(completed[0].duration, 3)
  assert.deepEqual(states, ['recording', 'saving', 'idle', 'saving', 'idle'])
  await recorder.start()
  recorder.cancel()
  await tick()
  assert.equal(completed.length, 1)
  globalThis.__LOVE_POINTS_FORCE_LOCAL__ = false
  await assert.rejects(uploadDiaryAudio({ path: 'http://tmp/private.mp3', name: '私密录音.mp3', duration: 2 }), /私密附件存储尚未配置/)
  assert.equal(uploads, 0)
  assert.equal(await diaryMediaUrl('cloud://env.bucket/diary/private/audio/a.mp3'), 'https://example.invalid/signed-audio')
  assert.equal(await diaryMediaUrl('http://usr/audio.mp3'), 'http://usr/audio.mp3')
  await testCloudPhotos()
  console.log('日记附件验证通过：本机持久化、部分图片成功保留、录音失败重试与取消、录音云上传关闭、临时播放地址')
}
async function testCloudPhotos() {
  const { diaryService } = require('../services/diary.ts')
  const { normalize } = require('../utils/diary-domain')
  const storage = new Map()
  const scope = 'a'.repeat(64)
  const { CLOUD_ENV_ID } = require('../config/env.ts')
  const paths = []
  let uploadFailure = 'wrong-env'
  wx.cloud.uploadFile = async ({ cloudPath, filePath, config }) => {
    assert.equal(config.env, CLOUD_ENV_ID)
    assert.match(filePath, /^http:\/\/usr\/diary-media_/)
    paths.push(cloudPath)
    if (uploadFailure === 'network') throw Error('网络中断')
    return { fileID: 'cloud://' + (uploadFailure || CLOUD_ENV_ID) + '.bucket/' + cloudPath }
  }
  let remote
  let failSave = false
  const history = []
  wx.getStorageSync = (key) => structuredClone(storage.get(key))
  wx.setStorageSync = (key, value) => storage.set(key, structuredClone(value))
  wx.getImageInfo = async () => ({ width: 640, height: 480 })
  wx.cloud.callFunction = async ({ data: { action, payload } }) => {
    const ok = (data) => ({ result: { ok: true, data: structuredClone(data) } })
    if (action === 'personal.diary.scope') return ok(scope)
    if (action === 'personal.diary.list') return ok({ entries: [remote], cursor: '' })
    if (action === 'personal.diary.history') return ok(history)
    assert.equal(action, 'personal.diary.save')
    assert.doesNotMatch(JSON.stringify(payload), /https?:|wxfile:/)
    assert.ok(payload.images.every((photo) => photo.src.startsWith('cloud://' + CLOUD_ENV_ID + '.bucket/diary/private/images/' + scope.slice(0, 32) + '_media_')))
    if (failSave) throw Error('断网')
    if (remote) history.push({ version: remote.version, entry: remote })
    remote = { ...normalize(payload), id: payload.id, version: payload.version + 1 }
    return ok(remote)
  }
  const images = await chooseDiaryImages(1)
  assert.equal(images.length, 1)
  assert.equal(uploads, 0)
  const original = { id: '', date: '2026-12-25', time: '08:00', version: 0, tags: [], body: '', images }
  await assert.rejects(diaryService.save(original), /未能同步/)
  assert.equal(remote, undefined)
  uploadFailure = 'network'
  await assert.rejects(diaryService.save(original), /未能同步/)
  assert.equal(remote, undefined)
  uploadFailure = ''
  const saved = await diaryService.save(original)
  assert.equal(new Set(paths).size, 1, '重试复用原文件路径')
  assert.equal(saved.body, '')
  assert.equal(remote.body, '')
  assert.equal(remote.images.length, 1)
  assert.match(remote.images[0].src, /^cloud:\/\//)
  storage.clear()
  assert.deepEqual((await diaryService.list())[0].images, saved.images, '新设备没有本机缓存时仍能从云端读取图片 ID')
  const edited = await diaryService.save({ ...saved, body: '保留原文' })
  assert.equal(remote.body, '保留原文')
  failSave = true
  await assert.rejects(diaryService.save({ ...edited, images: [] }), /断网/)
  assert.deepEqual((await diaryService.list())[0].images, saved.images)
  failSave = false
  await diaryService.save({ ...edited, images: [] })
  assert.deepEqual((await diaryService.list())[0].images, [])
  assert.deepEqual((await diaryService.history(edited.id))[0].entry.images, saved.images)
  assert.equal(paths.length, 3, '编辑、移除和恢复历史不重复上传')
  const { prepareDevicePhotos, attachDevicePhotos } = require('../services/diary-device-photos.ts')
  const legacy = prepareDevicePhotos(original, scope)
  const prior = { ...legacy.payload, version: 1 }
  legacy.commit(prior)
  assert.deepEqual(attachDevicePhotos(prior, 'b'.repeat(64)).images, [])
  const migrated = await diaryService.save(attachDevicePhotos(prior, scope))
  assert.equal(migrated.images.length, 1)
  assert.equal(migrated.body, '')
  assert.equal((await diaryService.list())[0].images.length, 1, '旧照片迁移后不会重复显示')
  copyFails = true
  await assert.rejects(chooseDiaryImages(), /本机空间不足/)
  assert.equal(uploads, 0)
  console.log('日记云照片验证通过：纯图片、空缓存重开、上传失败、移除、历史与本机图片迁移')
}
run().catch((error) => { console.error(error); process.exitCode = 1 })
