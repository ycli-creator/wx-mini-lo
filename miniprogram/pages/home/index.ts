import { lovePointsService } from '../../services/love-points'
import { canSettleTask } from '../../services/task-completion'
import { healthOperationId, healthService } from '../../services/health'
import { chooseMealPhoto, ownMealPhotoUrls } from '../../services/meal-media'
import { diaryService } from '../../services/diary'
import { createInitialState } from '../../store/state'
import type { TaskItem } from '../../types/index'
import { setActiveTab, setTabBarVisible, showError, showSuccess, hideSharing } from '../../utils/ui'
import { emptyProfile, todayKey, type HealthSnapshot, type HealthEdit } from '../../utils/health-domain'
import { publishedDiaries } from '../../utils/diary-views'
import { closeMoodCelebration, displayedMoodIndex, saveMoodSelection, type MoodCelebration, type MoodSelection } from '../../utils/mood-selection'
import {
  UNIFIED_MOODS,
  MEAL_OPTIONS,
  WORKOUT_OPTIONS,
  HOME_QUICK_WORKOUTS,
  WORKOUT_DURATIONS,
  WATER_DAILY_LIMIT,
  findMealOption,
  findWorkoutOption,
  projectLifeDay,
  type MealOption,
  type MealSlot,
  type WorkoutRecord,
  type WorkoutType,
} from '../../utils/life-log-ui'

const initialState = createInitialState()
const taskStatusLabels: Record<string, string> = {
  todo: '待完成', partial: '进行中', pending: '待结算', done: '已完成', rejected: '待补充', missed: '已过期',
}

type MealViewItem = MealOption & {
  checked: boolean
  hasPhoto: boolean
  photoUrl: string
}

type QuickWorkoutItem = {
  type: WorkoutType
  label: string
  icon: string
  iconColor: string
  color: string
  softBg: string
  active: boolean
}

Page({
  data: {
    state: initialState,
    task: initialState.tasks[0] as TaskItem,
    hasTask: true,
    taskStatusLabel: '',
    taskSectionTitle: '待办',
    rewardHint: '',
    rewardNeedsAction: false,
    loading: true,
    loadError: false,
    todayShort: '',
    diaryCount: 0,

    // Today's quick-record strip states
    todayDate: todayKey(),
    healthSnapshot: { profile: emptyProfile(), days: [] } as HealthSnapshot,
    moodItems: UNIFIED_MOODS,
    todayMoodIdx: -1,
    moodCelebration: null as MoodCelebration | null,

    mealItems: [] as MealViewItem[],
    waterMl: 0,
    waterPercent: 0,

    quickWorkouts: [] as QuickWorkoutItem[],
    allWorkouts: WORKOUT_OPTIONS,
    workoutDurations: WORKOUT_DURATIONS,
    todayWorkout: null as WorkoutRecord | null,
    extraWorkoutActive: false,
    extraWorkoutType: '',
    extraWorkoutLabel: '',
    extraWorkoutIcon: '',
    extraWorkoutIconColor: '',
    extraWorkoutColor: '',
    extraWorkoutBg: '',

    // Floating meal photo prompt toast
    mealToastVisible: false,
    mealToastSlot: 'breakfast' as MealSlot,
    mealToastLabel: '早餐',
    mealToastColor: '#d99a38',

    // Bottom sheets
    waterSheetOpen: false,
    waterDraftMl: 0,
    waterDraftPercent: 0,

    workoutSheetOpen: false,
    workoutDraftType: 'chest' as WorkoutType,
    workoutDraftDuration: 45,

    mealSheetOpen: false,
    mealSheetSlot: 'breakfast' as MealSlot,
    mealSheetLabel: '早餐',
    mealSheetHasPhoto: false,
    mealSheetPhoto: '',
  },
  toastTimer: 0 as ReturnType<typeof setTimeout> | number,
  healthRequest: 0,
  pendingChange: null as Promise<boolean> | null,
  pendingMood: null as MoodSelection | null,
  closeMoodCelebration,
  syncTabBarVisibility() {
    const anySheetOpen = this.data.waterSheetOpen || this.data.workoutSheetOpen || this.data.mealSheetOpen
    setTabBarVisible(this, !anySheetOpen)
  },
  onHide() { this.closeMoodCelebration() },
  onUnload() {
    this.closeMoodCelebration()
    setTabBarVisible(this, true)
    this.pendingMood = null
    this.healthRequest++
    if (this.toastTimer) clearTimeout(this.toastTimer as ReturnType<typeof setTimeout>)
  },
  async onShow() {
    hideSharing()
    setActiveTab(this, 0)
    this.syncTabBarVisibility()
    await this.refresh()
  },
  syncTodayLifeView(today: string, snapshot: HealthSnapshot, urls: Record<string, string>) {
    const day = snapshot.days.find((item) => item.date === today)
    const life = projectLifeDay(today, day, urls)
    const mealItems: MealViewItem[] = MEAL_OPTIONS.map((option) => {
      const record = life.meals[option.slot]
      return {
        ...option,
        checked: Boolean(record?.checked),
        hasPhoto: record.hasPhoto,
        photoUrl: record?.photoUrl || '',
      }
    })
    const activeWorkout = life.workout
    const quickWorkouts: QuickWorkoutItem[] = HOME_QUICK_WORKOUTS.map((type) => {
      const option = findWorkoutOption(type)!
      return {
        type: option.type,
        label: option.label,
        icon: option.icon,
        iconColor: option.iconColor,
        color: option.color,
        softBg: option.softBg,
        active: activeWorkout?.type === option.type,
      }
    })
    const isExtraWorkout = Boolean(activeWorkout && !HOME_QUICK_WORKOUTS.includes(activeWorkout.type))
    const extraOption = isExtraWorkout ? findWorkoutOption(activeWorkout?.type) : null
    const waterPercent = Math.min(100, Math.round((life.waterMl / WATER_DAILY_LIMIT) * 100))
    const sheetMeal = life.meals[this.data.mealSheetSlot]
    this.setData({
      todayDate: today,
      healthSnapshot: snapshot,
      todayMoodIdx: displayedMoodIndex(this.pendingMood, today, day),
      mealItems,
      mealSheetHasPhoto: sheetMeal.hasPhoto,
      mealSheetPhoto: sheetMeal.photoUrl || '',
      waterMl: life.waterMl,
      waterPercent,
      quickWorkouts,
      todayWorkout: activeWorkout,
      extraWorkoutActive: Boolean(extraOption),
      extraWorkoutType: extraOption ? extraOption.type : '',
      extraWorkoutLabel: extraOption ? extraOption.label : '',
      extraWorkoutIcon: extraOption ? extraOption.icon : '',
      extraWorkoutIconColor: extraOption ? extraOption.iconColor : '',
      extraWorkoutColor: extraOption ? extraOption.color : '',
      extraWorkoutBg: extraOption ? extraOption.softBg : '',
    })
  },
  async refresh() {
    this.setData({ loading: true, loadError: false })
    try {
      const state = await lovePointsService.getState()
      const currentTasks = state.tasks.filter((item) => item.planType === 'long_term' || item.isCurrentCycle)
      const needsMyAction = (item: TaskItem) => item.kind === 'project'
        ? ['todo', 'partial', 'rejected'].includes(item.status) && (item.projectSteps.some((step) => step.assigneeIsSelf && step.status !== 'done') || item.progressPercent === 100)
        : item.assigneeIsSelf && ['todo', 'partial', 'rejected'].includes(item.status) && (!item.bothRequired || !item.selfCompletion.completed)
      const task = currentTasks.find(canSettleTask)
        || currentTasks.find((item) => item.planType === 'daily' && needsMyAction(item))
        || currentTasks.find(needsMyAction)
      const taskSectionTitle = !task ? '待办' : task.status === 'pending' ? '待结算' : task.planType === 'daily' ? '今天待办' : '接下来'
      const refundPending = state.redemptions.some(item => item.requesterIsSelf && item.refundStatus === 'requested' && item.refundCanReview)
      const now = new Date()
      const todayShort = `${now.getMonth() + 1}/${now.getDate()}`
      const today = todayKey()
      this.setData({
        state,
        task: task || initialState.tasks[0],
        hasTask: Boolean(task),
        taskStatusLabel: task ? taskStatusLabels[task.status] || '待完成' : '',
        taskSectionTitle,
        rewardHint: refundPending ? '积分待退回' : '',
        rewardNeedsAction: refundPending,

        todayShort,
      })
      await this.refreshTodayUnifiedData(today)
      this.setData({ loading: false })
    } catch (error) {
      this.setData({ loading: false, loadError: true })
      showError(error)
    }
  },
  async refreshTodayUnifiedData(today: string) {
    if (this.pendingChange) await this.pendingChange
    const sequence = ++this.healthRequest
    const [healthRes, diaryRes] = await Promise.allSettled([
      healthService.read(today, today),
      diaryService.list(),
    ])
    if (healthRes.status === 'fulfilled') {
      await this.displaySnapshot(today, healthRes.value, sequence)
    } else if (this.healthRequest === sequence) {
      this.setData({ loadError: true })
      showError(healthRes.reason)
    }
    if (diaryRes.status === 'fulfilled') {
      this.setData({ diaryCount: publishedDiaries(diaryRes.value).length })
    }
  },
  async displaySnapshot(date: string, snapshot: HealthSnapshot, sequence: number) {
    const display = (urls: Record<string, string>) => {
      if (sequence !== this.healthRequest || date !== todayKey()) return
      this.syncTodayLifeView(date, snapshot, urls)
      if (this.data.loading) this.setData({ loading: false })
    }
    display(await ownMealPhotoUrls(snapshot.days, display))
  },
  async changeToday(change: HealthEdit, date = todayKey(), onFailure?: () => void) {
    const write = async () => {
      const sequence = ++this.healthRequest
      try {
        const current = this.data.healthSnapshot
        const snapshot = await healthService.change({ ...change, date, version: current.profile.version, operationId: healthOperationId() }, date, date)
        await this.displaySnapshot(date, snapshot, sequence)
        return true
      } catch (error) {
        onFailure?.()
        showError(error)
        try { await this.displaySnapshot(date, await healthService.read(date, date, { silent: change.kind === 'mood.set' }), sequence) }
        catch (readError) { showError(readError) }
        return false
      }
    }
    const request = (this.pendingChange || Promise.resolve()).then(write)
    this.pendingChange = request
    try { return await request } finally { if (this.pendingChange === request) this.pendingChange = null }
  },
  // --- Today Quick Log: Unified Mood ---
  renderMoodSelection() {
    const date = todayKey()
    const day = this.data.healthSnapshot.days.find((item) => item.date === date)
    this.setData({ todayMoodIdx: displayedMoodIndex(this.pendingMood, date, day) })
  },
  pickTodayMood(event: WechatMiniprogram.TouchEvent) {
    const index = Number(event.currentTarget.dataset.index)
    const mood = UNIFIED_MOODS[index]
    if (!mood) return
    const date = todayKey()
    const sameDate = this.data.todayDate === date || this.pendingMood?.date === date
    const selected = sameDate ? this.data.todayMoodIdx : -1
    return saveMoodSelection(this, date, selected, mood, (value, rollback) => this.changeToday({ kind: 'mood.set', value }, date, rollback))
  },

  // --- Today Quick Log: Diet (Meals + Photo Notification) ---
  showMealPhotoToast(slot: MealSlot) {
    const option = findMealOption(slot)
    if (this.toastTimer) clearTimeout(this.toastTimer as ReturnType<typeof setTimeout>)
    this.setData({
      mealToastVisible: true,
      mealToastSlot: slot,
      mealToastLabel: option.label,
      mealToastColor: option.color,
    })
    this.toastTimer = setTimeout(() => {
      this.setData({ mealToastVisible: false })
    }, 3800)
  },
  async tapMeal(event: WechatMiniprogram.TouchEvent) {
    const slot = String(event.currentTarget.dataset.slot) as MealSlot
    const item = this.data.mealItems.find((entry) => entry.slot === slot)
    if (!item) return
    if (!item.checked) {
      if (await this.changeToday({ kind: 'meal.save', slot, checked: true })) this.showMealPhotoToast(slot)
      return
    }
    this.setData({
      mealToastVisible: false,
      mealSheetOpen: true,
      mealSheetSlot: slot,
      mealSheetLabel: item.label,
      mealSheetHasPhoto: item.hasPhoto,
      mealSheetPhoto: item.photoUrl || '',
    })
    this.syncTabBarVisibility()
  },
  async chooseAndBindMealPhoto(slot: MealSlot) {
    const date = todayKey()
    try {
      const photoFileId = await chooseMealPhoto(this.data.healthSnapshot.mealPhotoScope, date, slot)
      if (!photoFileId || !await this.changeToday({ kind: 'meal.save', slot, checked: true, photoFileId }, date)) return
      this.setData({ mealToastVisible: false })
      showSuccess('已添加餐食图片')
    } catch (error) { showError(error) }
  },
  async addToastMealPhoto() {
    const slot = this.data.mealToastSlot
    this.setData({ mealToastVisible: false })
    await this.chooseAndBindMealPhoto(slot)
  },
  async pickSheetMealPhoto() {
    await this.chooseAndBindMealPhoto(this.data.mealSheetSlot)
  },
  async previewSheetMealPhoto() {
    const day = this.data.healthSnapshot.days.find((item) => item.date === this.data.todayDate)
    const id = day?.meals[this.data.mealSheetSlot].photoFileId
    if (!day || !id) return
    try {
      const url = (await ownMealPhotoUrls([day]))[id]
      if (!url) throw new Error('餐食图片暂时无法读取')
      this.setData({ mealSheetPhoto: url })
      await wx.previewImage({ showmenu: false, urls: [url], current: url })
    } catch (error) { showError(error) }
  },
  async uncheckSheetMeal() {
    if (await this.changeToday({ kind: 'meal.save', slot: this.data.mealSheetSlot, checked: false })) {
      this.setData({ mealSheetOpen: false })
      this.syncTabBarVisibility()
    }
  },

  // --- Today Quick Log: Water Slider Sheet ---
  openWaterSheet() {
    this.setData({
      mealToastVisible: false,
      waterSheetOpen: true,
      waterDraftMl: this.data.waterMl,
      waterDraftPercent: this.data.waterPercent,
    })
    this.syncTabBarVisibility()
  },
  async applyWaterValue(value: number, commit: boolean) {
    const clamped = Math.max(0, Math.min(WATER_DAILY_LIMIT, Math.round(value / 50) * 50))
    const pct = Math.min(100, Math.round((clamped / WATER_DAILY_LIMIT) * 100))
    this.setData({ waterDraftMl: clamped, waterDraftPercent: pct })
    if (commit && !await this.changeToday({ kind: 'water.set', waterMl: clamped }) && this.data.waterDraftMl === clamped) {
      this.setData({ waterDraftMl: this.data.waterMl, waterDraftPercent: this.data.waterPercent })
    }
  },
  onWaterChanging(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    this.applyWaterValue(Number(event.detail.value || 0), false)
  },
  onWaterChanged(event: WechatMiniprogram.CustomEvent<{ value: number }>) {
    return this.applyWaterValue(Number(event.detail.value || 0), true)
  },
  adjustWater(event: WechatMiniprogram.TouchEvent) {
    const delta = Number(event.currentTarget.dataset.delta || 0)
    const next = delta <= -WATER_DAILY_LIMIT ? 0 : this.data.waterDraftMl + delta
    return this.applyWaterValue(next, true)
  },

  // --- Today Quick Log: Workout Popup Sheet ---
  openWorkoutSheet(event: WechatMiniprogram.TouchEvent) {
    const preset = String(event.currentTarget.dataset.type || '') as WorkoutType | ''
    const current = this.data.todayWorkout
    const draftType: WorkoutType = preset || current?.type || 'chest'
    const draftDuration = current?.durationMin || 45
    this.setData({
      mealToastVisible: false,
      workoutSheetOpen: true,
      workoutDraftType: draftType,
      workoutDraftDuration: draftDuration,
    })
    this.syncTabBarVisibility()
  },
  selectWorkoutDraft(event: WechatMiniprogram.TouchEvent) {
    const type = String(event.currentTarget.dataset.type) as WorkoutType
    if (!findWorkoutOption(type)) return
    this.setData({ workoutDraftType: type })
  },
  selectWorkoutDuration(event: WechatMiniprogram.TouchEvent) {
    this.setData({ workoutDraftDuration: Number(event.currentTarget.dataset.min || 45) })
  },
  async confirmWorkout() {
    if (await this.changeToday({ kind: 'workout.save', type: this.data.workoutDraftType, durationMin: this.data.workoutDraftDuration })) {
      this.setData({ workoutSheetOpen: false })
      this.syncTabBarVisibility()
    }
  },
  async clearTodayWorkout() {
    if (await this.changeToday({ kind: 'workout.clear' })) {
      this.setData({ workoutSheetOpen: false })
      this.syncTabBarVisibility()
    }
  },
  closeSheets() {
    this.setData({ waterSheetOpen: false, workoutSheetOpen: false, mealSheetOpen: false })
    this.syncTabBarVisibility()
  },
  noop() {},

  // --- Navigation ---
  openTaskList() { wx.setStorageSync('love-points-task-view', 'tasks'); wx.switchTab({ url: '/pages/task/index' }) },
  openTask() {
    if (!this.data.hasTask) {
      wx.setStorageSync('love-points-task-view', 'tasks')
      wx.switchTab({ url: '/pages/task/index' })
      return
    }
    const task = this.data.task
    wx.navigateTo({ url: `/pages/task/detail?id=${encodeURIComponent(task.id)}` })
  },
  openPoints() { wx.navigateTo({ url: '/pages/points/index' }) },
  openRewards() { wx.setStorageSync('love-points-task-view', 'shop'); wx.switchTab({ url: '/pages/task/index' }) },
  openCalendar() { wx.navigateTo({ url: '/pages/records/index' }) },
  openPeriodMore() { wx.navigateTo({ url: '/pages/records/index?lens=period' }) },
  openDiary() { wx.navigateTo({ url: '/pages/diary/index' }) },
  openDocuments() { wx.navigateTo({ url: '/pages/documents/index' }) },
  openSettings() { wx.switchTab({ url: '/pages/profile/index' }) },
})
