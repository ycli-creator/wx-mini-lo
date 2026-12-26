import { lovePointsService } from '../../services/love-points'
import type { DailyRecord } from '../../types/index'
import { showError, showSuccess, hideSharing } from '../../utils/ui'
import { healthOperationId, healthService } from '../../services/health'
import { chooseMealPhoto, ownMealPhotoUrls } from '../../services/meal-media'
import { diaryService, type DiaryEntry } from '../../services/diary'
import { publishedDiaries } from '../../utils/diary-views'
import { emptyProfile, emptyDay, validDate, todayKey as healthToday, timeKey, addDays, cycleAt, predictionFor, summaryFor, HABITS, METHODS, FLOW_LABELS, PAIN_LABELS } from '../../utils/health-domain'
import type { HealthSnapshot, HealthEdit } from '../../utils/health-domain'
import { HABIT_ICONS, HABIT_COLORS } from '../../utils/health-views'
import { closeMoodCelebration, displayedMoodIndex, saveMoodSelection, type MoodCelebration, type MoodSelection } from '../../utils/mood-selection'
import {
  CALENDAR_LENSES,
  UNIFIED_MOODS,
  MOOD_FACES_BY_VALUE,
  MEAL_OPTIONS,
  WORKOUT_OPTIONS,
  WORKOUT_DURATIONS,
  WATER_DAILY_LIMIT,
  findWorkoutOption,
  projectLifeDay,
  mealPhotoList,
  type CalendarLens,
  type MealOption,
  type MealSlot,
  type WorkoutType,
} from '../../utils/life-log-ui'

type CalendarDay = {
  key: string
  date: string
  day: number
  inMonth: boolean
  isToday: boolean
  selected: boolean
  moodEmojis: string[]
  hasEvent: boolean
  hasPeriod: boolean
  phase: string
  phaseLabel: string
  hasHealth: boolean

  // Unified calendar cell projections (self)
  moodIdx: number
  moodBg: string
  waterMl: number
  waterPercent: number
  waterFull: boolean
  mealB: boolean
  mealL: boolean
  mealD: boolean
  dietPhoto: string
  dietPhotoCount: number
  workoutType: string
  workoutIcon: string
  workoutIconColor: string
  workoutBg: string
  diaryCount: number
  diaryHasImage: boolean

}

type DisplayRecord = DailyRecord & {
  typeLabel: string
  typeIcon: string
  summary: string
}

type DiaryRowItem = {
  id: string
  displayTitle: string
  time: string
  mood: string
  imageCount: number
}

type MealDetailItem = MealOption & {
  checked: boolean
  hasPhoto: boolean
  photoUrl: string
}

const pad = (value: number) => String(value).padStart(2, '0')
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
const todayKey = healthToday

const recordMeta = {
  mood: { label: '情绪', icon: '🙂' },
  event: { label: '事件', icon: '✦' },
  period: { label: '经期', icon: '♥' },
}

const validLenses = new Set<CalendarLens>(['mood', 'diet', 'water', 'workout', 'diary', 'period'])

Page({
  data: {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
    monthLabel: '',
    selectedDate: todayKey(),
    selectedDateLabel: '',
    days: [] as CalendarDay[],
    records: [] as DailyRecord[],
    selectedRecords: [] as DisplayRecord[],
    selectedRecordCount: 0,
    drawerOpen: false,
    loading: true,
    loadError: false,
    health: { profile: emptyProfile(), days: [] } as HealthSnapshot,
    diaries: [] as DiaryEntry[],
    mealUrls: {} as Record<string, string>,
    saving: false,
    requestSequence: 0,
    today: todayKey(),
    future: false,
    summary: '',
    activeCycleId: '',
    selectedDay: emptyDay(todayKey()),
    moods: [] as { label: string; count: number; icon: string }[],
    habits: [] as { label: string; checked: boolean; icon: string; color: string }[],
    detailsOpen: false,
    flows: FLOW_LABELS,
    pains: PAIN_LABELS,
    methods: METHODS,
    editor: '',
    editId: '',
    editStart: '',
    editEnd: '',
    editTime: '',
    editMethod: 0,
    editCycleLength: '30',
    editPeriodLength: '5',

    // Calendar display
    lenses: CALENDAR_LENSES,
    unifiedMoods: UNIFIED_MOODS,
    moodFaces: MOOD_FACES_BY_VALUE,
    allWorkouts: WORKOUT_OPTIONS,
    workoutDurations: WORKOUT_DURATIONS,
    lens: 'mood' as CalendarLens,

    dietMode: 'color' as 'color' | 'photo',
    monthStatText: '',

    // Selected-day lens details
    selectedMoodIdx: -1,
    moodCelebration: null as MoodCelebration | null,
    selectedMoodLabel: '',
    selectedMoodColor: '',
    selectedMoodBg: '',
    selectedMeals: [] as MealDetailItem[],
    selectedMealPhotos: [] as Array<{ slot: MealSlot; label: string; photoUrl: string }>,
    selectedWaterMl: 0,
    selectedWaterPercent: 0,
    selectedWorkoutLabel: '',
    selectedWorkoutIcon: '',
    selectedWorkoutIconColor: '',
    selectedWorkoutColor: '',
    selectedWorkoutBg: '',
    selectedWorkoutDuration: 0,
    selectedDiaryEntries: [] as DiaryRowItem[],

    // Sheets
    moreSheetOpen: false,
    workoutSheetOpen: false,
    workoutDraftType: 'chest' as WorkoutType,
    workoutDraftDuration: 45,
  },
  onLoad(query: Record<string, string | undefined>) {
    const updates: Record<string, unknown> = {}
    if (validDate(query.date)) {
      const [year, month] = query.date.split('-').map(Number)
      updates.selectedDate = query.date
      updates.year = year
      updates.month = month
    }
    if (query.lens && validLenses.has(query.lens as CalendarLens)) {
      updates.lens = query.lens as CalendarLens
    }
    if (Object.keys(updates).length) this.setData(updates)
  },
  async onShow() {
    hideSharing()
    await this.refresh(this.data.records.length === 0)
  },
  pendingChange: null as Promise<boolean> | null,
  pendingMood: null as MoodSelection | null,
  closeMoodCelebration,
  refreshing: null as Promise<void> | null,
  calendarReadAt: 0,
  async onPullDownRefresh() { await this.refresh(false); wx.stopPullDownRefresh() },
  monthKey() { return `${this.data.year}-${pad(this.data.month)}` },
  range() {
    const first = new Date(this.data.year, this.data.month - 1, 1)
    const start = dateKey(new Date(this.data.year, this.data.month - 1, 1 - first.getDay()))
    return { start, end: addDays(start, 41) }
  },
  buildCalendar(records: DailyRecord[]) {
    const first = new Date(this.data.year, this.data.month - 1, 1)
    const startOffset = first.getDay()
    const start = new Date(this.data.year, this.data.month - 1, 1 - startOffset)
    const cellCount = Math.ceil((startOffset + new Date(this.data.year, this.data.month, 0).getDate()) / 7) * 7
    const today = todayKey()
    const healthByDate = new Map(this.data.health.days.map((item) => [item.date, item]))
    const diaryByDate = new Map<string, DiaryEntry[]>()
    for (const entry of publishedDiaries(this.data.diaries)) {
      diaryByDate.set(entry.date, [...(diaryByDate.get(entry.date) || []), entry])
    }

    let selfWaterTotal = 0
    let selfWaterDays = 0
    let selfWaterGoalDays = 0
    let selfDietDays = 0
    let selfDietPhotoDays = 0
    let selfWorkoutDays = 0
    let selfDiaryDays = 0
    let selfDiaryImageCount = 0

    const days: CalendarDay[] = Array.from({ length: cellCount }, (_, index) => {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + index)
      const key = dateKey(date)
      const inMonth = date.getMonth() === this.data.month - 1
      const dayRecords = records.filter((item) => item.date === key)
      const hDay = healthByDate.get(key)
      const lDay = projectLifeDay(key, hDay, this.data.mealUrls)
      const dEntries = diaryByDate.get(key) || []

      const moodIdx = displayedMoodIndex(this.pendingMood, key, hDay)
      const moodOpt = moodIdx >= 0 ? UNIFIED_MOODS[moodIdx] : null

      const waterMl = lDay?.waterMl || 0
      const waterPercent = Math.min(100, Math.round((waterMl / WATER_DAILY_LIMIT) * 100))
      const waterFull = waterMl >= WATER_DAILY_LIMIT

      const mealB = Boolean(lDay?.meals?.breakfast?.checked)
      const mealL = Boolean(lDay?.meals?.lunch?.checked)
      const mealD = Boolean(lDay?.meals?.dinner?.checked)
      const photos = lDay ? mealPhotoList(lDay) : []
      const dietPhoto = photos[0]?.photoUrl || ''
      const dietPhotoCount = photos.length

      const workoutOpt = findWorkoutOption(lDay?.workout?.type)
      const diaryCount = dEntries.length
      const diaryHasImage = dEntries.some((entry) => (entry.images && entry.images.length > 0) || Boolean(entry.drawing))

      if (inMonth) {
        if (waterMl > 0) { selfWaterTotal += waterMl; selfWaterDays += 1 }
        if (waterFull) selfWaterGoalDays += 1
        if (mealB || mealL || mealD) selfDietDays += 1
        if (dietPhotoCount > 0) selfDietPhotoDays += 1
        if (workoutOpt && !workoutOpt.isRest) selfWorkoutDays += 1
        if (diaryCount > 0) selfDiaryDays += 1
        if (diaryHasImage) selfDiaryImageCount += 1
      }

      const prediction = predictionFor(this.data.health.profile, key)
      return {
        key,
        date: key,
        day: date.getDate(),
        inMonth,
        isToday: key === today,
        selected: key === this.data.selectedDate,
        moodEmojis: dayRecords.filter(item => item.type === 'mood' && item.mood).slice(0, 1).map(item => item.mood),
        hasEvent: dayRecords.some((item) => item.type === 'event'),
        hasPeriod: dayRecords.some((item) => item.type === 'period'),
        phase: prediction.kind,
        phaseLabel: prediction.label,
        hasHealth: Boolean(hDay && (hDay.moods.some(Boolean) || hDay.habits.some(Boolean) || hDay.intimacy.length > 0)),

        moodIdx,
        moodBg: moodOpt?.softBg || '',
        waterMl,
        waterPercent,
        waterFull,
        mealB,
        mealL,
        mealD,
        dietPhoto,
        dietPhotoCount,
        workoutType: workoutOpt?.type || '',
        workoutIcon: workoutOpt?.icon || '',
        workoutIconColor: workoutOpt?.iconColor || '',
        workoutBg: workoutOpt?.softBg || '',
        diaryCount,
        diaryHasImage,
      }
    })

    const selectedRecords = records.filter((item) => item.date === this.data.selectedDate).map((record) => ({
      ...record,
      typeLabel: recordMeta[record.type].label,
      typeIcon: record.type === 'mood' && record.mood ? record.mood : recordMeta[record.type].icon,
      summary: record.title || record.note || (record.type === 'period' ? '经期记录' : '今天的心情'),
    }))

    const [year, month, day] = this.data.selectedDate.split('-').map(Number)
    const selectedDay = healthByDate.get(this.data.selectedDate) || emptyDay(this.data.selectedDate)
    const selectedMoodIdx = displayedMoodIndex(this.pendingMood, selectedDay.date, selectedDay)
    const selectedMoodOpt = selectedMoodIdx >= 0 ? UNIFIED_MOODS[selectedMoodIdx] : null
    const selectedLife = projectLifeDay(this.data.selectedDate, selectedDay, this.data.mealUrls)
    const selectedMeals: MealDetailItem[] = MEAL_OPTIONS.map((opt) => ({
      ...opt,
      checked: Boolean(selectedLife.meals[opt.slot]?.checked),
      hasPhoto: selectedLife.meals[opt.slot].hasPhoto,
      photoUrl: selectedLife.meals[opt.slot]?.photoUrl || '',
    }))
    const selectedMealPhotos = mealPhotoList(selectedLife)
    const selectedWaterMl = selectedLife.waterMl
    const selectedWaterPercent = Math.min(100, Math.round((selectedWaterMl / WATER_DAILY_LIMIT) * 100))
    const selectedWorkoutOpt = findWorkoutOption(selectedLife.workout?.type)
    const selectedDiaryEntries: DiaryRowItem[] = (diaryByDate.get(this.data.selectedDate) || []).map((entry) => ({
      id: entry.id,
      displayTitle: entry.title || entry.body || '无标题日记',
      time: entry.time || '',
      mood: UNIFIED_MOODS.find((option) => option.value === entry.mood)?.label || entry.mood || '',
      imageCount: (entry.images || []).length + (entry.drawing ? 1 : 0),
    }))

    const selfAvgWater = selfWaterDays ? Math.round(selfWaterTotal / selfWaterDays) : 0
    let monthStatText = ''
    if (this.data.lens === 'water') {
      monthStatText = `月均 ${selfAvgWater}ml · 达标 ${selfWaterGoalDays} 天`
    } else if (this.data.lens === 'diet') {
      monthStatText = `已打卡 ${selfDietDays} 天 · 含图 ${selfDietPhotoDays} 天`
    } else if (this.data.lens === 'workout') {
      monthStatText = `本月锻炼 ${selfWorkoutDays} 天`
    } else if (this.data.lens === 'diary') {
      monthStatText = `本月 ${selfDiaryDays} 天 · 含图 ${selfDiaryImageCount} 天`
    }

    this.setData({
      today,
      future: this.data.selectedDate > today,
      selectedDay,
      moods: UNIFIED_MOODS.map(({ label, index, icon }) => ({ label, count: selectedDay.moods[index], icon })),
      habits: HABITS.map((label, index) => ({ label, checked: selectedDay.habits[index], icon: HABIT_ICONS[index], color: HABIT_COLORS[index] })),
      activeCycleId: cycleAt(this.data.health.profile, this.data.selectedDate)?.id || '',
      summary: summaryFor(this.data.health.profile),
      days,
      selectedRecords,
      selectedRecordCount: selectedRecords.length,
      monthLabel: `${this.data.year} 年 ${this.data.month} 月`,
      selectedDateLabel: `${year} 年 ${month} 月 ${day} 日`,
      monthStatText,

      selectedMoodIdx,
      selectedMoodLabel: selectedMoodOpt?.label || '',
      selectedMoodColor: selectedMoodOpt?.color || '',
      selectedMoodBg: selectedMoodOpt?.softBg || '',
      selectedMeals,
      selectedMealPhotos,
      selectedWaterMl,
      selectedWaterPercent,
      selectedWorkoutLabel: selectedWorkoutOpt?.label || '',
      selectedWorkoutIcon: selectedWorkoutOpt?.icon || '',
      selectedWorkoutIconColor: selectedWorkoutOpt?.iconColor || '',
      selectedWorkoutColor: selectedWorkoutOpt?.color || '',
      selectedWorkoutBg: selectedWorkoutOpt?.softBg || '',
      selectedWorkoutDuration: selectedLife.workout?.durationMin || 0,
      selectedDiaryEntries,
    })
  },
  onHide() { this.closeMoodCelebration() },
  onUnload() {
    this.closeMoodCelebration()
    this.pendingMood = null
  },
  async refresh(showLoading = true) {
    if (this.pendingChange) await this.pendingChange
    const request = this.loadCalendar(showLoading)
    this.refreshing = request
    try { await request } finally { if (this.refreshing === request) this.refreshing = null }
  },
  async loadCalendar(showLoading: boolean) {
    const sequence = this.data.requestSequence + 1
    this.setData({ requestSequence: sequence })
    if (showLoading) this.setData({ loading: true, loadError: false })
    try {
      const { start, end } = this.range()
      const [entries, health, diaries] = await Promise.all([
        lovePointsService.listDailyRecords(this.monthKey()),
        healthService.read(start, end),
        diaryService.list(),
      ])
      if (sequence !== this.data.requestSequence) return
      const records = entries.filter(item => item.ownerIsSelf)
      this.calendarReadAt = Date.now()
      const display = (mealUrls: Record<string, string>) => {
        if (sequence !== this.data.requestSequence) return
        this.setData({ records, health, diaries, mealUrls, loading: false, loadError: false })
        this.buildCalendar(records)
      }
      display(await ownMealPhotoUrls(health.days, display))
    } catch (error) {
      if (sequence !== this.data.requestSequence) return
      this.setData({ loading: false, loadError: true })
      showError(error)
    }
  },

  // --- Lens / View / Diet Mode Switching ---
  switchLens(event: WechatMiniprogram.TouchEvent) {
    return this.selectLens(String(event.currentTarget.dataset.lens) as CalendarLens)
  },
  selectLens(lens: CalendarLens) {
    if (!validLenses.has(lens)) return
    this.setData({ lens })
    if (lens === 'diet' && Date.now() - this.calendarReadAt >= 240000) return this.refresh(false)
    this.buildCalendar(this.data.records)
  },
  switchDietMode(event: WechatMiniprogram.TouchEvent) {
    const mode = String(event.currentTarget.dataset.mode) === 'photo' ? 'photo' : 'color'
    this.setData({ dietMode: mode })
    if (mode === 'photo' && Date.now() - this.calendarReadAt >= 240000) return this.refresh(false)
    this.buildCalendar(this.data.records)
  },
  openMoreSheet() { this.setData({ moreSheetOpen: true }) },
  closeMoreSheet() { this.setData({ moreSheetOpen: false }) },
  enterPeriodLens() {
    this.setData({ moreSheetOpen: false })
    return this.selectLens('period')
  },
  openSettingsFromMore() {
    this.setData({ moreSheetOpen: false })
    this.openSettings()
  },
  openStatsFromMore() {
    this.setData({ moreSheetOpen: false })
    this.openStatistics()
  },
  addRecordFromMore() {
    this.setData({ moreSheetOpen: false })
    this.addRecord()
  },

  // --- Unified Mood / Diet / Water / Workout / Diary actions ---
  renderMoodSelection() { this.buildCalendar(this.data.records) },
  pickUnifiedMood(event: WechatMiniprogram.TouchEvent) {
    if (this.data.future || this.data.loading || this.data.loadError) return
    const index = Number(event.currentTarget.dataset.index)
    const mood = UNIFIED_MOODS[index]
    if (!mood) return
    const date = this.data.selectedDate
    return saveMoodSelection(this, date, this.data.selectedMoodIdx, mood, (value, rollback) => this.changeHealth({ kind: 'mood.set', value }, date, rollback))
  },
  async toggleSelectedMeal(event: WechatMiniprogram.TouchEvent) {
    if (this.data.future) return
    const slot = String(event.currentTarget.dataset.slot) as MealSlot
    const current = this.data.selectedMeals.find((item) => item.slot === slot)
    if (current) await this.changeHealth({ kind: 'meal.save', slot, checked: !current.checked })
  },
  async pickSelectedMealPhoto(event: WechatMiniprogram.TouchEvent) {
    if (this.data.future || this.data.saving) return
    const slot = String(event.currentTarget.dataset.slot) as MealSlot
    const date = this.data.selectedDate
    try {
      const photoFileId = await chooseMealPhoto(this.data.health.mealPhotoScope, date, slot)
      if (photoFileId && await this.changeHealth({ kind: 'meal.save', slot, checked: true, photoFileId }, date)) showSuccess('已添加餐食图片')
    } catch (error) { showError(error) }
  },
  async previewMealImage(event: WechatMiniprogram.CustomEvent<{ url: string }>) {
    const url = event.detail.url
    const slot = this.data.selectedMealPhotos.find((photo) => photo.photoUrl === url)?.slot
    if (!url || !slot) return
    const day = this.data.selectedDay
    try {
      const urls = await ownMealPhotoUrls([day])
      const life = projectLifeDay(day.date, day, urls)
      const current = life.meals[slot].photoUrl
      if (!current) throw new Error('餐食图片暂时无法读取')
      await wx.previewImage({ showmenu: false, urls: mealPhotoList(life).map((item) => item.photoUrl).filter(Boolean), current })
    } catch (error) { showError(error) }
  },
  applySelectedWater(value: number, commit: boolean) {
    if (this.data.future) return
    const clamped = Math.max(0, Math.min(WATER_DAILY_LIMIT, Math.round(value / 50) * 50))
    const pct = Math.min(100, Math.round((clamped / WATER_DAILY_LIMIT) * 100))
    this.setData({ selectedWaterMl: clamped, selectedWaterPercent: pct })
    if (commit) return this.changeHealth({ kind: 'water.set', waterMl: clamped })
  },
  onWaterSliderChanging(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    this.applySelectedWater(Number(event.detail.value || 0), false)
  },
  onWaterSliderChanged(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    return this.applySelectedWater(Number(event.detail.value || 0), true)
  },
  adjustSelectedWater(event: WechatMiniprogram.TouchEvent) {
    const delta = Number(event.currentTarget.dataset.delta || 0)
    const next = delta <= -WATER_DAILY_LIMIT ? 0 : this.data.selectedWaterMl + delta
    return this.applySelectedWater(next, true)
  },

  openWorkoutSheet() {
    if (this.data.future) return
    const life = this.data.selectedDay
    this.setData({
      workoutSheetOpen: true,
      workoutDraftType: life.workout?.type || 'chest',
      workoutDraftDuration: life.workout?.durationMin || 45,
    })
  },
  closeWorkoutSheet() { this.setData({ workoutSheetOpen: false }) },
  selectWorkoutDraft(event: WechatMiniprogram.TouchEvent) {
    const type = String(event.currentTarget.dataset.type) as WorkoutType
    if (!findWorkoutOption(type)) return
    this.setData({ workoutDraftType: type })
  },
  selectWorkoutDuration(event: WechatMiniprogram.TouchEvent) {
    this.setData({ workoutDraftDuration: Number(event.currentTarget.dataset.min || 45) })
  },
  async confirmSelectedWorkout() {
    if (await this.changeHealth({ kind: 'workout.save', type: this.data.workoutDraftType, durationMin: this.data.workoutDraftDuration })) this.closeWorkoutSheet()
  },
  async clearSelectedWorkout() {
    if (await this.changeHealth({ kind: 'workout.clear' })) this.closeWorkoutSheet()
  },
  openDiaryEntry(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id || '')
    if (!id) return
    wx.navigateTo({ url: `/pages/diary/edit?id=${encodeURIComponent(id)}` })
  },
  writeDiaryForDate() {
    wx.navigateTo({ url: `/pages/diary/edit?date=${encodeURIComponent(this.data.selectedDate)}` })
  },
  // --- Original Period / Health Calendar methods (100% preserved) ---
  async shiftMonth(event: WechatMiniprogram.TouchEvent) {
    if (this.data.saving) return
    const offset = Number(event.currentTarget.dataset.offset)
    const next = new Date(this.data.year, this.data.month - 1 + offset, 1)
    const currentToday = new Date()
    const selectedDate = next.getFullYear() === currentToday.getFullYear() && next.getMonth() === currentToday.getMonth()
      ? todayKey()
      : `${next.getFullYear()}-${pad(next.getMonth() + 1)}-01`
    this.setData({ year: next.getFullYear(), month: next.getMonth() + 1, selectedDate, drawerOpen: false })
    await this.refresh()
  },
  selectDate(event: WechatMiniprogram.TouchEvent) {
    if (this.data.saving) return
    const selectedDate = String(event.currentTarget.dataset.date)
    if (selectedDate === this.data.selectedDate && this.data.drawerOpen) {
      this.setData({ drawerOpen: false })
      return
    }
    const selected = new Date(`${selectedDate}T00:00:00`)
    if (selected.getFullYear() !== this.data.year || selected.getMonth() + 1 !== this.data.month) {
      this.setData({ year: selected.getFullYear(), month: selected.getMonth() + 1, selectedDate, drawerOpen: true })
      this.refresh()
      return
    }
    this.setData({ selectedDate, drawerOpen: true })
    this.buildCalendar(this.data.records)
  },
  closeDrawer() { this.setData({ drawerOpen: false }) },
  openStatistics() { wx.navigateTo({ url: '/pages/records/statistics' }) },
  toggleDetails() { this.setData({ detailsOpen: !this.data.detailsOpen }) },
  async goToday() {
    if (this.data.saving) return
    const [year, month] = todayKey().split('-').map(Number)
    this.setData({ year, month, selectedDate: todayKey() })
    await this.refresh()
  },
  async changeHealth(change: HealthEdit, targetDate?: string, onFailure?: () => void) {
    const date = targetDate || this.data.selectedDate
    if (this.refreshing) await this.refreshing
    if (this.data.loading || this.data.loadError) return false
    this.setData({ saving: true, requestSequence: this.data.requestSequence + 1 })
    const request = (this.pendingChange || Promise.resolve()).then(() => this.commitHealth(change, date, onFailure))
    this.pendingChange = request
    try { return await request } finally {
      if (this.pendingChange === request) { this.pendingChange = null; this.setData({ saving: false }) }
    }
  },
  async commitHealth(change: HealthEdit, date: string, onFailure?: () => void) {
    const { start, end } = this.range()
    const display = async (health: HealthSnapshot) => {
      const mealUrls = await ownMealPhotoUrls(health.days).catch((error) => { showError(error); return {} })
      this.setData({ health, mealUrls })
      this.buildCalendar(this.data.records)
    }
    try {
      const health = await healthService.change({ ...change, date, version: this.data.health.profile.version, operationId: healthOperationId() }, start, end)
      await display(health)
      return true
    } catch (error) {
      onFailure?.()
      showError(error)
      if (change.kind === 'mood.set') {
        try { await display(await healthService.read(start, end, { silent: true })) }
        catch (readError) { showError(readError) }
      } else {
        await this.loadCalendar(false)
      }
      return false
    }
  },
  async moodChange(event: WechatMiniprogram.TouchEvent) {
    const index = Number(event.currentTarget.dataset.index)
    if (!UNIFIED_MOODS[index] || this.data.future) return
    if (Number(event.currentTarget.dataset.delta) < 0 && index !== this.data.selectedMoodIdx) {
      // Historical independent observations can still be undone individually.
      await this.changeHealth({ kind: 'mood', index, delta: -1 })
      return
    }
    await this.pickUnifiedMood(event)
  },
  async habitChange(event: WechatMiniprogram.TouchEvent) {
    const index = Number(event.currentTarget.dataset.index)
    await this.changeHealth({ kind: 'habit', index, checked: !this.data.selectedDay.habits[index] })
  },
  async levelChange(event: WechatMiniprogram.TouchEvent) {
    const kind = event.currentTarget.dataset.kind === 'pain' ? 'pain' : 'flow'
    const value = Number(event.currentTarget.dataset.value)
    await this.changeHealth({ kind, value: this.data.selectedDay[kind] === value ? null : value })
  },
  openSettings() {
    this.setData({ editor: 'settings', editCycleLength: String(this.data.health.profile.settings.cycleLength), editPeriodLength: String(this.data.health.profile.settings.periodLength) })
  },
  openCycle(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id || this.data.activeCycleId || '')
    const cycle = this.data.health.profile.cycles.find((item) => item.id === id)
    this.setData({ editor: 'cycle', editId: cycle?.id || '', editStart: cycle?.start || this.data.selectedDate, editEnd: cycle?.end || '' })
  },
  openIntimacy(event: WechatMiniprogram.TouchEvent) {
    const item = this.data.selectedDay.intimacy.find((item) => item.id === event.currentTarget.dataset.id)
    this.setData({ editor: 'intimacy', editId: item?.id || '', editTime: item?.time || timeKey(), editMethod: item?.method || 0 })
  },
  editField(event: WechatMiniprogram.CustomEvent<{ value: string }>) {
    const field = String(event.currentTarget.dataset.field)
    if (['editStart', 'editEnd', 'editTime', 'editCycleLength', 'editPeriodLength'].includes(field)) this.setData({ [field]: event.detail.value })
    if (field === 'editMethod') this.setData({ editMethod: Number(event.detail.value) })
  },
  clearEnd() { this.setData({ editEnd: '' }) },
  closeEditor() { if (!this.data.saving) this.setData({ editor: '' }) },
  async saveEditor() {
    let change: HealthEdit
    if (this.data.editor === 'settings') change = { kind: 'settings', cycleLength: Number(this.data.editCycleLength), periodLength: Number(this.data.editPeriodLength) }
    else if (this.data.editor === 'cycle') change = { kind: 'cycle.save', id: this.data.editId || undefined, start: this.data.editStart, end: this.data.editEnd || null }
    else change = { kind: 'intimacy.save', id: this.data.editId || undefined, time: this.data.editTime, method: this.data.editMethod }
    if (await this.changeHealth(change)) this.setData({ editor: '' })
  },
  async deleteEditor() {
    const result = await wx.showModal({ title: '删除这条记录？', content: '删除后无法恢复。', confirmText: '删除' })
    if (!result.confirm) return
    if (await this.changeHealth({ kind: this.data.editor === 'cycle' ? 'cycle.delete' : 'intimacy.delete', id: this.data.editId })) this.setData({ editor: '' })
  },
  noop() {},
  addRecord() { wx.navigateTo({ url: `/pages/records/edit?type=event&date=${encodeURIComponent(this.data.selectedDate)}` }) },
  openRecord(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id)
    const record = this.data.selectedRecords.find((item) => item.id === id)
    if (!record?.ownerIsSelf) return
    wx.navigateTo({ url: `/pages/records/edit?id=${encodeURIComponent(id)}&date=${encodeURIComponent(record.date)}` })
  },
})
