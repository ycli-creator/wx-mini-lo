import { lovePointsService } from '../../services/love-points'
import { canCompleteTask, chooseTaskImages, uploadTaskEvidence, type DraftImage } from '../../services/task-completion'
import { createInitialState } from '../../store/state'
import { rewardsForFilter, type DisplayReward, type RewardFilter } from '../../utils/reward-views'
import type { CompletionRequirement, LovePointsState, TaskItem, TaskKind, TaskPlanType } from '../../types/index'
import { setActiveTab, showError, showSuccess, hideSharing } from '../../utils/ui'

type DisplayTask = TaskItem & { statusLabel: string; canComplete: boolean; requirementLabel: string }
type InlineDraft = { note: string; images: DraftImage[] }
const emptyDraft = (): InlineDraft => ({ note: '', images: [] })
const requirementLabels = { direct: '直接完成', note: '填写说明', image: '上传照片' }
type TaskSectionId = 'today' | 'pending' | 'later' | 'recurring' | 'project' | 'done'
type TaskSection = { id: TaskSectionId; title: string; expanded: boolean; tasks: DisplayTask[] }
type TaskPreset = {
  id: string
  icon: string
  title: string
  description: string
  points: number
  kind: TaskKind
  planType: TaskPlanType
  completionRequirement: CompletionRequirement
}
type RewardPreset = { id: string; icon: string; name: string; description: string; cost: number; condition: string }

const TASK_VIEW_STORAGE_KEY = 'love-points-task-view'

const taskPresets: TaskPreset[] = [
  { id: 'water', icon: 'line-water', title: '今天喝够水', description: '完成今天的喝水目标', points: 10, kind: 'recurring', planType: 'daily', completionRequirement: 'direct' },
  { id: 'walk', icon: 'line-walk', title: '晚饭后散步', description: '饭后散步 20 分钟', points: 20, kind: 'recurring', planType: 'daily', completionRequirement: 'note' },
  { id: 'date', icon: 'line-calendar', title: '安排周末活动', description: '选一件周末想做的事', points: 40, kind: 'recurring', planType: 'weekly', completionRequirement: 'note' },
  { id: 'room', icon: 'line-room', title: '整理房间', description: '完成一次舒服的小整理', points: 30, kind: 'one_time', planType: 'long_term', completionRequirement: 'image' },
]

const rewardPresets: RewardPreset[] = [
  { id: 'coffee', icon: 'line-heart', name: '喝杯喜欢的饮品', description: '', cost: 50, condition: '' },
  { id: 'movie', icon: 'line-film', name: '看一场电影', description: '', cost: 200, condition: '' },
  { id: 'breakfast', icon: 'line-breakfast', name: '一顿周末早餐', description: '', cost: 120, condition: '周末使用' },
  { id: 'book', icon: 'line-star', name: '买一本想读的书', description: '', cost: 300, condition: '' },
]

const statusLabels: Record<TaskItem['status'], string> = {
  todo: '待完成', partial: '进行中', pending: '待结算', done: '已完成', rejected: '待补充', missed: '未完成',
}

Page({
  data: {
    state: createInitialState(),
    viewMode: 'tasks' as 'tasks' | 'shop',
    tasks: [] as DisplayTask[],
    taskSections: [] as TaskSection[],
    sectionExpanded: { today: true, pending: true, later: true, recurring: true, project: true, done: false } as Record<TaskSectionId, boolean>,
    taskPresets,
    rewardPresets,
    selectedTaskPreset: '',
    selectedRewardPreset: '',
    rewardFilter: 'all' as RewardFilter,
    rewards: [] as DisplayReward[],
    todayCompleted: 0,
    todayTotal: 0,
    todayPercent: 0,
    loading: true,
    loadError: false,
    busy: false,
    expandedTaskId: '',
    submittingId: '',
    completedId: '',
    pickingImage: false,
    drafts: {} as Record<string, InlineDraft>,
    createOpen: false,
    moreOptionsOpen: false,
    templatesOpen: false,
    title: '',
    description: '',
    points: '80',
    planType: 'long_term' as TaskPlanType,
    taskKind: 'one_time' as TaskKind,
    completionRequirement: 'direct' as CompletionRequirement,
    rewardName: '',
    rewardDescription: '',
    rewardCost: '150',
    rewardExpiry: '创建后 365 天内',
    rewardCondition: '',
  },
  async onShow() {
    hideSharing()
    setActiveTab(this, 1)
    if (this.data.submittingId || this.data.pickingImage) return
    const requestedView = wx.getStorageSync<'tasks' | 'shop'>(TASK_VIEW_STORAGE_KEY)
    if (requestedView === 'tasks' || requestedView === 'shop') this.setData({ viewMode: requestedView })
    await this.refresh()
  },
  async refresh() {
    this.setData({ loading: true, loadError: false })
    try {
      this.displayState(await lovePointsService.getState())
    } catch (error) {
      this.setData({ loading: false, loadError: true })
      showError(error)
    }
  },
  displayState(state: LovePointsState) {
    const allTasks = state.tasks.map((task) => ({
      ...task,
      canComplete: canCompleteTask(task),
      requirementLabel: requirementLabels[task.completionRequirement],
      statusLabel: statusLabels[task.status],
    }))
    const grouped: Record<TaskSectionId, DisplayTask[]> = { today: [], pending: [], later: [], recurring: [], project: [], done: [] }
    allTasks.forEach((task) => {
      if (task.status === 'pending') grouped.pending.push(task)
      else if (['done', 'missed'].includes(task.status) || (!task.isCurrentCycle && task.planType !== 'long_term')) grouped.done.push(task)
      else if (task.kind === 'project') grouped.project.push(task)
      else if (task.planType === 'daily' && task.isCurrentCycle) grouped.today.push(task)
      else if (task.planType === 'weekly' && task.isCurrentCycle) grouped.recurring.push(task)
      else grouped.later.push(task)
    })
    const sectionMeta: Array<{ id: TaskSectionId; title: string }> = [
      { id: 'today', title: '今天' },
      { id: 'pending', title: '待结算' },
      { id: 'later', title: '单次待办' },
      { id: 'recurring', title: '本周' },
      { id: 'project', title: '大计划' },
      { id: 'done', title: '历史记录' },
    ]
    const taskSections = sectionMeta
      .filter((section) => section.id === 'today' || grouped[section.id].length > 0)
      .map((section) => ({ ...section, expanded: this.data.sectionExpanded[section.id], tasks: grouped[section.id] }))
    const todayTasks = allTasks.filter((task) => task.planType === 'daily' && task.isCurrentCycle && task.status !== 'missed')
    const todayCompleted = todayTasks.filter((task) => task.status === 'done').length
    const rewards = rewardsForFilter(state, this.data.rewardFilter)
    this.setData({
      state,
      tasks: allTasks,
      taskSections,
      rewards,
      todayCompleted,
      todayTotal: todayTasks.length,
      todayPercent: todayTasks.length ? Math.round(todayCompleted / todayTasks.length * 100) : 0,
      loading: false,
    })
  },
  toggleTask(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    const id = String(event.currentTarget.dataset.id)
    this.setData({ expandedTaskId: this.data.expandedTaskId === id ? '' : id })
  },
  checkTask(event: WechatMiniprogram.TouchEvent) {
    const task = this.data.tasks.find(row => row.id === event.currentTarget.dataset.id)
    if (!task?.canComplete || this.data.busy) return
    if (task.completionRequirement !== 'direct') {
      this.setData({ expandedTaskId: task.id })
      return
    }
    return this.submitInline(event)
  },
  updateDraft(id: string, changes: Partial<InlineDraft>) {
    this.setData({ drafts: { ...this.data.drafts, [id]: { ...emptyDraft(), ...this.data.drafts[id], ...changes } } })
  },
  inlineNote(event: WechatMiniprogram.Input) {
    this.updateDraft(String(event.currentTarget.dataset.id), { note: event.detail.value })
  },
  async inlinePhoto(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    const id = String(event.currentTarget.dataset.id)
    this.setData({ busy: true, pickingImage: true })
    try { this.updateDraft(id, { images: await chooseTaskImages(this.data.drafts[id]?.images || []) }) }
    catch (error) { if (!/cancel/i.test(String((error as { errMsg?: string }).errMsg || error))) showError(error) }
    finally { this.setData({ busy: false, pickingImage: false }) }
  },
  removeInlinePhoto(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    const { id, index } = event.currentTarget.dataset
    this.updateDraft(id, { images: this.data.drafts[id].images.filter((_, i) => i !== Number(index)) })
  },
  async submitInline(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id)
    const task = this.data.tasks.find(row => row.id === id)
    if (this.data.busy || !task?.canComplete) return
    const draft = this.data.drafts[id] || emptyDraft()
    if (task.completionRequirement === 'note' && !draft.note.trim()) return showError(new Error('请填写完成说明'))
    if (task.completionRequirement === 'image' && !draft.images.length) return showError(new Error('请添加完成照片'))
    this.setData({ busy: true, submittingId: id })
    try {
      const evidence = await uploadTaskEvidence(draft.images)
      const result = await lovePointsService.submitTask(draft.note.trim(), id, evidence)
      const updated = result.tasks.find(row => row.id === id)
      if (!updated) { await this.refresh(); return }
      if (updated.status === 'done') {
        this.setData({ completedId: id, expandedTaskId: '' })
        await new Promise(resolve => setTimeout(resolve, 620))
      } else {
        showSuccess(updated.status === 'pending' ? '待办已记录，积分待结算' : '进度已保存')
      }
      const drafts = { ...this.data.drafts }
      delete drafts[id]
      this.setData({ drafts, expandedTaskId: '' })
      this.displayState({
        ...this.data.state, personalPoints: result.personalPoints, sharedPoints: result.sharedPoints,
        tasks: this.data.state.tasks.map(row => row.id === id ? updated : row),
      })
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false, submittingId: '', completedId: '' }) }
  },
  switchView(event: WechatMiniprogram.TouchEvent) {
    const viewMode = event.currentTarget.dataset.view as 'tasks' | 'shop'
    if (this.data.busy || viewMode === this.data.viewMode || !['tasks', 'shop'].includes(viewMode)) return
    wx.setStorageSync(TASK_VIEW_STORAGE_KEY, viewMode)
    this.setData({ viewMode, createOpen: false })
  },
  toggleTaskSection(event: WechatMiniprogram.TouchEvent) {
    const id = event.currentTarget.dataset.id as TaskSectionId
    if (!['today', 'pending', 'later', 'recurring', 'project', 'done'].includes(id)) return
    const sectionExpanded = { ...this.data.sectionExpanded, [id]: !this.data.sectionExpanded[id] }
    this.setData({
      sectionExpanded,
      taskSections: this.data.taskSections.map((section) => section.id === id ? { ...section, expanded: sectionExpanded[id] } : section),
    })
  },
  toggleCreate() {
    if (this.data.busy) return
    const createOpen = !this.data.createOpen
    this.setData({ createOpen, selectedTaskPreset: '', selectedRewardPreset: '' })
    if (createOpen) wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },
  toggleMoreOptions() { this.setData({ moreOptionsOpen: !this.data.moreOptionsOpen }) },
  toggleTemplates() { this.setData({ templatesOpen: !this.data.templatesOpen }) },
  quickCreatePreset(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    const preset = taskPresets.find((item) => item.id === String(event.currentTarget.dataset.id))
    if (!preset) return
    this.setData({ createOpen: true, templatesOpen: false })
    this.useTaskPreset(event)
    wx.pageScrollTo({ scrollTop: 0, duration: 200 })
  },
  useTaskPreset(event: WechatMiniprogram.TouchEvent) {
    const preset = taskPresets.find((item) => item.id === String(event.currentTarget.dataset.id))
    if (!preset) return
    this.setData({
      selectedTaskPreset: preset.id,
      title: preset.title,
      description: preset.description,
      points: String(preset.points),
      taskKind: preset.kind,
      planType: preset.planType,
      completionRequirement: preset.completionRequirement,
    })
  },
  useRewardPreset(event: WechatMiniprogram.TouchEvent) {
    const preset = rewardPresets.find((item) => item.id === String(event.currentTarget.dataset.id))
    if (!preset) return
    this.setData({
      selectedRewardPreset: preset.id,
      rewardName: preset.name,
      rewardDescription: preset.description,
      rewardCost: String(preset.cost),
      rewardCondition: preset.condition,
    })
  },
  handleTitle(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ title: event.detail.value }) },
  handleDescription(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ description: event.detail.value }) },
  handlePoints(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ points: event.detail.value.replace(/\D/g, '') }) },
  selectPlanType(event: WechatMiniprogram.TouchEvent) {
    const planType = event.currentTarget.dataset.plan as TaskPlanType
    this.setData({ planType })
  },
  selectTaskKind(event: WechatMiniprogram.TouchEvent) {
    const taskKind = event.currentTarget.dataset.kind as TaskKind
    if (taskKind !== 'one_time' && taskKind !== 'recurring') return
    this.setData({ taskKind, planType: taskKind === 'recurring' ? (this.data.planType === 'weekly' ? 'weekly' : 'daily') : 'long_term' })
  },
  selectCompletionRequirement(event: WechatMiniprogram.TouchEvent) { this.setData({ completionRequirement: event.currentTarget.dataset.requirement as CompletionRequirement }) },
  selectRewardFilter(event: WechatMiniprogram.TouchEvent) { this.setData({ rewardFilter: event.currentTarget.dataset.filter }); this.refresh() },
  handleRewardName(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ rewardName: event.detail.value }) },
  handleRewardDescription(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ rewardDescription: event.detail.value }) },
  handleRewardCost(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ rewardCost: event.detail.value.replace(/\D/g, '') }) },
  handleRewardExpiry(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ rewardExpiry: event.detail.value }) },
  handleRewardCondition(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ rewardCondition: event.detail.value }) },
  async createTask() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      await lovePointsService.createTask({
        title: this.data.title,
        description: this.data.description,
        points: Number(this.data.points),
        taskType: 'personal',
        assignee: 'self',
        approvalRequired: false,
        planType: this.data.planType,
        kind: this.data.taskKind,
        completionRequirement: this.data.completionRequirement,
      })
      this.setData({ createOpen: false, title: '', description: '', points: '80', selectedTaskPreset: '', taskKind: 'one_time', planType: 'long_term', completionRequirement: 'direct', moreOptionsOpen: false, templatesOpen: false })
      showSuccess('待办已创建')
      await this.refresh()
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  async createReward() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      await lovePointsService.createReward({
        name: this.data.rewardName,
        description: this.data.rewardDescription,
        cost: Number(this.data.rewardCost),
        pointsType: 'personal',
        expiry: this.data.rewardExpiry,
        condition: this.data.rewardCondition,
        approvalRequired: false,
        beneficiaryType: 'self',
      })
      this.setData({ createOpen: false, selectedRewardPreset: '' })
      showSuccess('心愿已创建')
      await this.refresh()
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  openTask(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    const id = String(event.currentTarget.dataset.id)
    const task = this.data.state.tasks.find((item) => item.id === id)
    if (!task) return
    lovePointsService.selectTask(id)
    wx.navigateTo({ url: `/pages/task/detail?id=${encodeURIComponent(id)}` })
  },
  openReward(event: WechatMiniprogram.TouchEvent) {
    const id = String(event.currentTarget.dataset.id)
    const reward = this.data.rewards.find((item) => item.id === id)
    lovePointsService.selectReward(id)
    wx.navigateTo({ url: `${reward?.redeemed ? '/pages/reward/redemption' : '/pages/reward/detail'}?id=${encodeURIComponent(id)}` })
  },
})
