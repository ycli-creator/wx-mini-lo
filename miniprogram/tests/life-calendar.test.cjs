const assert = require('node:assert/strict')
const test = require('node:test')
const path = require('node:path')
const cloud = require('../../cloudfunctions/api/tests/fake-cloud')
const sdk = require.resolve('wx-server-sdk', { paths: [path.resolve(__dirname, '../../cloudfunctions/api')] })
require.cache[sdk] = { id: sdk, filename: sdk, loaded: true, exports: cloud }
const api = require('../../cloudfunctions/api')
const { todayKey, addDays } = require('../../cloudfunctions/api/lib/health-domain')
const { CLOUD_ENV_ID } = require('../config/env.ts')
const date = todayKey()
const tap = (dataset) => ({ currentTarget: { dataset } })
const storage = new Map(), uploads = [], urlBatches = [], routes = [], toasts = [], calls = []
const owners = new Map()
let definition, photoComponent, account = 'first-person'
const pages = new Map()

Object.assign(globalThis, {
  __LOVE_POINTS_FORCE_LOCAL__: false,
  Page(options) { definition = options },
  Component(options) { photoComponent = options },
  wx: {
    getStorageSync: (key) => structuredClone(storage.get(key)),
    setStorageSync: (key, value) => storage.set(key, structuredClone(value)),
    showToast: (options) => toasts.push(options.title), showLoading() {}, hideLoading() {},
    navigateTo: ({ url }) => routes.push(url), stopPullDownRefresh() {},
    enableAlertBeforeUnload() {}, disableAlertBeforeUnload() {},
    chooseMedia: async (options) => {
      assert.equal(options.count, 1)
      assert.deepEqual(options.mediaType, ['image'])
      assert.deepEqual(options.sourceType, ['album', 'camera'])
      return { tempFiles: [{ fileType: 'image', tempFilePath: 'wxfile://tmp/lunch' }] }
    },
    getImageInfo: async () => ({ width: 2000, height: 1400 }),
    compressImage: async (options) => {
      assert.equal(options.src, 'wxfile://tmp/lunch')
      assert.equal(options.quality, 75)
      return { tempFilePath: 'wxfile://tmp/compressed' }
    },
    cloud: {
      callFunction: async ({ name, data }) => {
        assert.equal(name, 'api')
        cloud.currentOpenId = account
        calls.push(data.action)
        return { result: await api.main(data) }
      },
      uploadFile: async ({ filePath, cloudPath }) => {
        assert.equal(filePath, 'wxfile://tmp/compressed')
        const fileID = `cloud://${CLOUD_ENV_ID}.bucket/${cloudPath}`
        cloud.storeFile(fileID, [255, 216, 255, 224])
        owners.set(fileID, account)
        uploads.push(fileID)
        return { fileID }
      },
      getTempFileURL: async ({ fileList }) => {
        assert.ok(fileList.length <= 50)
        assert.ok(fileList.every((id) => owners.get(id) === account), '客户端只为自己的照片申请链接')
        urlBatches.push([...fileList])
        return { fileList: fileList.map((fileID) => ({ fileID, status: 0, tempFileURL: `https://storage.test/self/${encodeURIComponent(fileID)}`, maxAge: 60 })) }
      },
    },
  },
})

const page = (name) => {
  if (!pages.has(name)) {
    const file = require.resolve(`../pages/${name}.ts`)
    delete require.cache[file]
    require(file)
    pages.set(name, definition)
  }
  const options = pages.get(name)
  return { ...options, data: structuredClone(options.data), setData(values) { Object.assign(this.data, structuredClone(values)) } }
}
const restart = () => {
  storage.clear()
  pages.clear()
  delete require.cache[require.resolve('../services/meal-media.ts')]
}
const call = async (action, payload = {}) => {
  const { result } = await wx.cloud.callFunction({ name: 'api', data: { action, payload } })
  assert.equal(result.ok, true, result.message)
  return result.data
}
const calendarForToday = async () => {
  const calendar = page('records/index')
  calendar.onLoad({ date })
  await calendar.onShow()
  assert.equal(calendar.data.loadError, false)
  return calendar
}

test('首页、日记、五个日历视图和设置通过实际云函数路由跨页面、重启及账号同步', async () => {
  cloud.reset()
  await call('auth.login')
  let home = page('home/index')
  await home.onShow()
  await home.pickTodayMood(tap({ index: 3 }))
  await home.tapMeal(tap({ slot: 'breakfast' }))
  await home.tapMeal(tap({ slot: 'lunch' }))
  await home.addToastMealPhoto()
  assert.match(uploads[0], new RegExp(`/records/meals/[a-f0-9]+/${date}/lunch_[0-9]+\\.jpg$`))
  assert.ok(home.data.mealItems[1].hasPhoto)
  await Promise.all([home.applyWaterValue(700, true), home.applyWaterValue(1750, true)])
  home.openWorkoutSheet(tap({ type: 'cardio' }))
  home.selectWorkoutDuration(tap({ min: 60 }))
  await home.confirmWorkout()
  const editor = page('diary/edit')
  await editor.onLoad({ date })
  assert.equal(editor.data.entry.mood, '不开心')
  await home.pickTodayMood(tap({ index: 2 }))
  editor.input({ ...tap({ field: 'body' }), detail: { value: '仅作者可读的日记正文' } })
  await editor.save()
  assert.equal(editor.data.entry.mood, '平静', '只保存正文时保留其他页面刚写入的心情')
  editor.edit()
  editor.chooseMood({ detail: { value: editor.data.moods.indexOf('超开心') } })
  await editor.save()
  assert.equal(editor.data.dirty, false)
  await home.onShow()
  assert.equal(home.data.todayMoodIdx, 0)
  assert.equal(home.data.diaryCount, 1)
  assert.equal(urlBatches.length, 1, '同一张餐照复用临时链接')
  home.openCalendar()
  home.openPeriodMore()
  assert.deepEqual(routes.slice(-2), ['/pages/records/index', '/pages/records/index?lens=period'])
  home.onUnload()

  restart()
  home = page('home/index')
  await home.onShow()
  assert.equal(home.data.waterMl, 1750)
  assert.equal(home.data.todayWorkout.type, 'cardio')
  assert.equal(home.data.todayWorkout.durationMin, 60)
  assert.ok(home.data.mealItems[1].photoUrl.startsWith('https://'))
  let calendar = await calendarForToday()
  assert.equal(calendar.data.lens, 'mood')
  assert.equal(calendar.data.selectedMoodIdx, 0)
  assert.equal(calls.some(action => action.endsWith('partnerCalendar')), false)
  for (const lens of ['diet', 'water', 'workout', 'diary']) calendar.switchLens(tap({ lens }))
  calendar.switchDietMode(tap({ mode: 'photo' }))
  let cell = calendar.data.days.find((item) => item.date === date)
  assert.equal(cell.waterMl, 1750)
  assert.equal(cell.mealB, true)
  assert.equal(cell.mealL, true)
  assert.equal(cell.dietPhotoCount, 1)
  assert.equal(cell.dietPhoto, home.data.mealItems[1].photoUrl)
  assert.equal(cell.workoutType, 'cardio')
  assert.equal(cell.diaryCount, 1)
  assert.equal(calendar.data.selectedDiaryEntries[0].displayTitle, '仅作者可读的日记正文')
  await calendar.applySelectedWater(1800, true)
  await Promise.all([calendar.adjustSelectedWater(tap({ delta: 100 })), calendar.adjustSelectedWater(tap({ delta: 100 }))])
  assert.equal(calendar.data.selectedWaterMl, 2000)
  await calendar.toggleSelectedMeal(tap({ slot: 'dinner' }))
  await calendar.pickSelectedMealPhoto(tap({ slot: 'dinner' }))
  await calendar.clearSelectedWorkout()
  await home.onShow()
  assert.equal(home.data.waterMl, 2000)
  assert.equal(home.data.todayWorkout, null)
  assert.equal(home.data.mealItems[2].hasPhoto, true)
  await home.tapMeal(tap({ slot: 'dinner' }))
  await home.uncheckSheetMeal()
  assert.equal(home.data.mealItems[2].hasPhoto, false)
  assert.equal(calendar.switchViewMode, undefined)
  const { result: invite } = await wx.cloud.callFunction({ name: 'api', data: { action: 'invite.create' } })
  assert.equal(invite.code, 'PERSONAL_ONLY')
  account = 'second-person'
  restart()
  calendar = page('records/index')
  calendar.onLoad({ date, compare: '1' })
  await calendar.onShow()
  assert.equal(calendar.data.loadError, false)
  cell = calendar.data.days.find(item => item.date === date)
  assert.equal(cell.waterMl, 0)
  assert.equal(cell.dietPhoto, '')
  assert.equal(cell.diaryCount, 0)
  assert.doesNotMatch(JSON.stringify(calendar.data), /仅作者可读的日记正文/)
  assert.ok(!calls.some(action => action.endsWith('partnerCalendar')))
  assert.ok(!storage.has('love-points-life-log-ui-v1'))
})

test('上传取消、图片审核失败和写入回执丢失后，页面仍与云端记录一致', async (t) => {
  cloud.reset()
  restart()
  account = 'retry-person'
  const home = page('home/index')
  await home.onShow()
  const transport = wx.cloud.callFunction
  const operationIds = []
  t.mock.method(wx.cloud, 'callFunction', async (request) => {
    const response = await transport(request)
    if (request.data.action === 'personal.health.change' && request.data.payload.kind === 'water.set') {
      operationIds.push(request.data.payload.operationId)
      if (operationIds.length === 1) throw Error('lost acknowledgement')
    }
    return response
  })
  await home.applyWaterValue(800, true)
  assert.equal(home.data.waterMl, 800)
  assert.equal(home.data.healthSnapshot.profile.version, 1)
  assert.equal(operationIds.length, 2)
  assert.equal(operationIds[0], operationIds[1])

  const picker = t.mock.method(wx, 'chooseMedia', async () => { throw { errMsg: 'chooseMedia:fail cancel' } })
  const before = uploads.length
  await home.chooseAndBindMealPhoto('lunch')
  assert.equal(uploads.length, before)
  picker.mock.restore()
  t.mock.method(cloud.openapi.security, 'imgSecCheck', async () => ({ errCode: 87014 }))
  await home.chooseAndBindMealPhoto('lunch')
  assert.ok(toasts.some((title) => title.includes('安全检查')))
  assert.equal(home.data.mealItems[1].hasPhoto, false)
  assert.equal(home.data.mealItems[1].checked, false)
  assert.equal((await call('health.read', { start: date, end: date })).profile.version, 1)
})

test('临时链接去重、每批最多 50 张、过期重新签发，私密或外部路径不会进入批次', async (t) => {
  const { ownMealPhotoUrls } = require('../services/meal-media.ts')
  let now = Date.now()
  t.mock.method(Date, 'now', () => now)
  const days = Array.from({ length: 51 }, (_, i) => {
    const day = addDays('2024-01-01', i)
    const id = `cloud://test.env/records/meals/test/${day}/dinner_123.jpg`
    owners.set(id, account)
    return { date: day, meals: { dinner: { photoFileId: id }, lunch: { photoFileId: 'cloud://test/diary/private/images/a.jpg' }, breakfast: { photoFileId: 'https://outside.test/a.jpg' } } }
  })
  const count = urlBatches.length
  const first = await ownMealPhotoUrls([...days, days[0]])
  assert.equal(Object.keys(first).length, 51)
  assert.deepEqual(urlBatches.slice(count).map((batch) => batch.length), [50, 1])
  assert.deepEqual(await ownMealPhotoUrls(days), first)
  assert.equal(urlBatches.length, count + 2)
  now += 61000
  await ownMealPhotoUrls([days[0]])
  assert.equal(urlBatches.length, count + 3)
})

test('餐照按实际图片最长边压缩，保留长宽比且不放大小图', async (t) => {
  const { chooseMealPhoto } = require('../services/meal-media.ts')
  const info = t.mock.method(wx, 'getImageInfo')
  const compress = t.mock.method(wx, 'compressImage')
  for (const [width, height, resize] of [
    [4032, 3024, { compressedWidth: 1280 }],
    [720, 3000, { compressedHeight: 1280 }],
    [900, 1280, {}],
  ]) {
    info.mock.mockImplementation(async () => ({ width, height }))
    await chooseMealPhoto('photo_size_test', date, 'breakfast')
    assert.deepEqual(compress.mock.calls.at(-1).arguments[0], {
      src: 'wxfile://tmp/lunch', quality: 75, ...resize,
    })
  }
})

test('餐照链接不可用时保留打卡和图数，加载失败的图片可在刷新后恢复', async (t) => {
  cloud.reset()
  restart()
  account = 'meal-photo-owner'
  const signing = t.mock.method(wx.cloud, 'getTempFileURL', async () => { throw Error('temporarily unavailable') })
  const home = page('home/index')
  await home.onShow()
  await home.chooseAndBindMealPhoto('lunch')
  await home.tapMeal(tap({ slot: 'lunch' }))
  assert.equal(home.data.mealSheetHasPhoto, true)
  assert.equal(home.data.mealSheetPhoto, '')

  let finishSigning
  const started = new Promise((resolve) => {
    signing.mock.mockImplementation(() => new Promise((finish) => { finishSigning = finish; resolve() }))
  })
  const calendar = page('records/index')
  calendar.onLoad({ date, lens: 'diet' })
  calendar.setData({ dietMode: 'photo' })
  const loading = calendar.onShow()
  await started
  assert.equal(calendar.data.loading, false, '签名尚未返回时，日历与图片占位已经显示')
  const cell = calendar.data.days.find((item) => item.date === date)
  assert.equal(cell.dietPhoto, '')
  assert.equal(cell.dietPhotoCount, 1)
  assert.equal(calendar.data.selectedMeals[1].hasPhoto, true)
  assert.equal(calendar.data.selectedMealPhotos.length, 1)

  finishSigning({ fileList: [] })
  await loading
  signing.mock.restore()
  await calendar.refresh(false)
  const url = calendar.data.selectedMealPhotos[0].photoUrl
  assert.match(url, /^https:/)
  require('../components/business/lp-meal-photo/index.ts')
  const previews = []
  const image = { ...photoComponent.methods, data: { ...photoComponent.data, src: url },
    setData(value) { Object.assign(this.data, value) },
    triggerEvent(name, detail) { previews.push([name, detail]) } }
  image.preview()
  image.imageFailed(tap({ src: url }))
  image.preview()
  assert.equal(image.data.status, 'failed')
  assert.deepEqual(previews, [])
  const batches = urlBatches.length
  await calendar.refresh(false)
  assert.equal(urlBatches.length, batches + 1, '加载失败的临时链接不继续命中缓存')

  const renewed = url + '?renewed'
  image.data.src = renewed
  photoComponent.properties.src.observer.call(image, renewed, url)
  image.imageFailed(tap({ src: url }))
  image.imageLoaded(tap({ src: url }))
  assert.equal(image.data.status, 'loading')
  image.imageLoaded(tap({ src: renewed }))
  assert.equal(image.data.status, 'loaded')
  image.preview()
  assert.deepEqual(previews, [['preview', { url: renewed }]])
})

test('首页底部弹层开关同步隐藏与恢复自定义 TabBar，避免遮挡按钮', async () => {
  cloud.reset()
  restart()
  await call('auth.login')
  const tabBarState = { selected: 0, visible: true }
  const home = page('home/index')
  home.getTabBar = () => ({
    setData(patch) { Object.assign(tabBarState, patch) },
  })
  await home.onShow()
  assert.deepEqual(tabBarState, { selected: 0, visible: true })

  home.openWorkoutSheet(tap({ type: 'legs' }))
  assert.equal(home.data.workoutSheetOpen, true)
  assert.equal(tabBarState.visible, false)

  await home.confirmWorkout()
  assert.equal(home.data.workoutSheetOpen, false)
  assert.equal(tabBarState.visible, true)

  home.openWaterSheet()
  assert.equal(home.data.waterSheetOpen, true)
  assert.equal(tabBarState.visible, false)
  home.closeSheets()
  assert.equal(tabBarState.visible, true)

  await home.tapMeal(tap({ slot: 'breakfast' }))
  await home.tapMeal(tap({ slot: 'breakfast' }))
  assert.equal(home.data.mealSheetOpen, true)
  assert.equal(tabBarState.visible, false)
  await home.onShow()
  assert.equal(tabBarState.visible, false, '打开相册返回时弹层仍开启，TabBar 保持隐藏')
  home.onUnload()
  assert.equal(tabBarState.visible, true, '页面卸载时恢复 TabBar')
})

test('饮水自定义滑动条支持轨道任意位置点按和拖动，并按 50ml 步进与边界钳制', () => {
  const sliderFile = require.resolve('../components/business/lp-water-slider/index.ts')
  delete require.cache[sliderFile]
  const { clampSliderValue, sliderPercent, valueAtClientX } = require(sliderFile)
  const sliderDef = photoComponent
  assert.equal(clampSliderValue(1026, 0, 2000, 50), 1050)
  assert.equal(clampSliderValue(-100, 0, 2000, 50), 0)
  assert.equal(clampSliderValue(2400, 0, 2000, 50), 2000)
  assert.equal(sliderPercent(1000, 0, 2000), 50)
  assert.equal(valueAtClientX(195, { left: 40, width: 310 }, 0, 2000, 50), 1000)

  const emitted = []
  let pendingRectCallback = null
  const slider = {
    ...sliderDef.methods,
    properties: { value: 0, min: 0, max: 2000, step: 50, disabled: false, showScale: true },
    data: structuredClone(sliderDef.data),
    setData(patch) { Object.assign(this.data, patch) },
    triggerEvent(name, detail) { emitted.push([name, detail.value]) },
    createSelectorQuery() {
      const query = {
        select() {
          return {
            boundingClientRect(cb) { pendingRectCallback = cb; return query },
          }
        },
        exec() {
          if (pendingRectCallback) pendingRectCallback({ left: 40, width: 310 })
        },
      }
      return query
    },
  }
  sliderDef.lifetimes.ready.call(slider)
  // Start dragging directly from the middle of the bar (not from the left edge)
  slider.onTouchStart({ touches: [{ clientX: 195 }] })
  assert.equal(slider.data.displayValue, 1000)
  assert.equal(slider.data.dragging, true)
  slider.onTouchMove({ touches: [{ clientX: 272.5 }] })
  assert.equal(slider.data.displayValue, 1500)
  slider.onTouchEnd({ changedTouches: [{ clientX: 272.5 }] })
  assert.equal(slider.data.dragging, false)
  assert.deepEqual(emitted, [['changing', 1000], ['changing', 1500], ['change', 1500]])

  // Clamp beyond right & left edges
  slider.onTouchStart({ touches: [{ clientX: 500 }] })
  slider.onTouchEnd({ changedTouches: [{ clientX: 500 }] })
  assert.equal(slider.data.displayValue, 2000)
  assert.deepEqual(emitted.at(-1), ['change', 2000])
  sliderDef.lifetimes.detached.call(slider)
})

test('微信账号注销在确认后断网时可恢复，重开不自动注册，旧暂存不带入新账号', async () => {
  cloud.reset()
  restart()
  account = 'close-test'
  const scope = await call('personal.diary.scope')
  await call('personal.profile.update', { nickname: '测试昵称' })
  const key = 'diary-recovery-v2:' + scope + ':new'
  const image = { src: 'wxfile://usr/diary-media_10_a.jpg' }
  const removed = []
  storage.set(key, { entry: { images: [image] } })
  storage.set('diary-device-photos-v1:' + scope + ':old', [{ photos: [image] }])
  storage.set('diary-templates:another', ['保留'])
  Object.assign(wx, {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getFileSystemManager: () => ({ unlinkSync: path => removed.push(path) }),
    getStorageInfoSync: () => ({ keys: [...storage.keys()] }),
    removeStorageSync: key => storage.delete(key),
    showModal: async () => ({ confirm: true }),
    reLaunch: ({ url }) => routes.push(url),
  })
  const settings = page('settings/account')
  await settings.onShow()
  assert.equal(settings.data.nickname, '测试昵称')
  await settings.clearDrafts()
  assert.deepEqual(removed, [])
  const original = wx.cloud.callFunction
  wx.cloud.callFunction = async params => {
    const result = await original(params)
    if (params.data.action === 'personal.account.close') throw new Error('response lost')
    return result
  }
  await settings.close()
  assert.equal(routes.at(-1), '/pages/start/index?account=resume')
  wx.cloud.callFunction = original
  const start = page('start/index')
  await start.resume()
  assert.equal(start.data.status, 'closed')
  assert.deepEqual(removed, [image.src])
  assert.equal(storage.has('diary-templates:another'), true)
  await page('home/index').onShow()
  assert.equal(cloud.dump('users')[0].accountStatus, 'closed')
  await start.restart()
  assert.equal(routes.at(-1), '/pages/home/index')
  assert.equal((await call('personal.home.summary')).profile.nickname, '')
  assert.notEqual(await call('personal.diary.scope'), scope)
})
