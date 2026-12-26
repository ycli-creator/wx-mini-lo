import { isCloudEnabled } from '../../config/env'
import { mediaPrefix } from '../../services/client'
import { lovePointsService } from '../../services/love-points'
import { canCompleteTask, canSettleTask, chooseTaskImages, uploadTaskEvidence, type DraftImage } from '../../services/task-completion'
import { createInitialState } from '../../store/state'
import type { CommunityMedia, CompletionRequirement, TaskActivity, TaskItem } from '../../types/index'
import { showError, showSuccess, hideSharing } from '../../utils/ui'

type DisplayLog = TaskActivity & { timeLabel: string }
const isCancelled = (error: unknown) => /cancel/i.test(String((error as { errMsg?: string; message?: string })?.errMsg || (error as Error)?.message || ''))

const pad = (value: number) => String(value).padStart(2, '0')
const formatLogTime = (value: string) => {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return `${date.getMonth() + 1} 月 ${date.getDate()} 日 ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

Page({
  data: {
    taskId: '',
    task: createInitialState().tasks[0] as TaskItem,
    loading: true,
    loadError: false,
    busy: false,
    canComplete: false,
    canSettle: false,
    detailsOpen: false,
    optionalNoteOpen: false,
    note: '',
    images: [] as DraftImage[],
    editOpen: false,
    editTitle: '',
    editDescription: '',
    editPoints: '',
    editRequirement: 'direct' as CompletionRequirement,
    logs: [] as DisplayLog[],
  },
  async onLoad(query: Record<string, string | undefined>) { this.setData({ taskId: query.id || '' }); await this.refresh() },
  async onShow() {
    hideSharing()
    if (!this.data.loading) await this.refresh(false)
  },
  async refresh(showLoading = true) {
    if (showLoading) this.setData({ loading: true, loadError: false })
    try {
      const state = await lovePointsService.getState()
      const task = state.tasks.find((item) => item.id === this.data.taskId || item.templateId === this.data.taskId)
      if (!task) throw new Error('待办不存在或已经删除')
      const relatedTasks = state.tasks.filter((item) => item.templateId === task.templateId)
      const logs = relatedTasks.flatMap((item) => item.activityLogs).filter((item, index, items) => items.findIndex((candidate) => candidate.id === item.id) === index).sort((left, right) => new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()).map((item) => ({ ...item, timeLabel: formatLogTime(item.createdAt) }))
      const canComplete = canCompleteTask(task)
      this.setData({ task, taskId: task.id, canComplete, canSettle: canSettleTask(task), logs, loading: false })
    } catch (error) { this.setData({ loading: false, loadError: true }); showError(error) }
  },
  handleNote(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ note: event.detail.value }) },
  toggleDetails() { this.setData({ detailsOpen: !this.data.detailsOpen }) },
  toggleOptionalNote() { this.setData({ optionalNoteOpen: !this.data.optionalNoteOpen }) },
  removeImage(event: WechatMiniprogram.TouchEvent) {
    if (this.data.busy) return
    this.setData({ images: this.data.images.filter((_, index) => index !== Number(event.currentTarget.dataset.index)) })
  },
  previewImage(event: WechatMiniprogram.TouchEvent) {
    const url = String(event.currentTarget.dataset.url || '')
    if (url) wx.previewImage({ showmenu: false, current: url, urls: [url] })
  },
  async chooseImage() {
    if (this.data.busy || this.data.images.length >= 3) return
    try {
      this.setData({ images: await chooseTaskImages(this.data.images) })
    } catch (error) { if (!isCancelled(error)) showError(error) }
  },
  async uploadLocalPaths(paths: string[], folder: string): Promise<CommunityMedia[]> {
    const uploaded: CommunityMedia[] = []
    const prefix = isCloudEnabled() && paths.length ? await mediaPrefix() : ''
    for (const localPath of paths) {
      let fileId = localPath
      if (isCloudEnabled()) {
        const extension = localPath.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)?.[1] || 'jpg'
        fileId = (await wx.cloud.uploadFile({ cloudPath: `tasks/${folder}/${prefix}${Date.now()}-${Math.random().toString(16).slice(2)}.${extension}`, filePath: localPath })).fileID
      }
      uploaded.push({ type: 'image', fileId })
    }
    return uploaded
  },
  async addGalleryPhotos() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      const result = await wx.chooseMedia({ count: 3, mediaType: ['image'], sourceType: ['album', 'camera'], sizeType: ['compressed'] })
      const media = await this.uploadLocalPaths(result.tempFiles.map((file) => file.tempFilePath), 'gallery')
      await lovePointsService.addTaskPhotos(this.data.taskId, media)
      showSuccess('待办照片已添加')
      await this.refresh(false)
    } catch (error) { if (!isCancelled(error)) showError(error) }
    finally { this.setData({ busy: false }) }
  },
  async completeTask() {
    if (this.data.busy || !this.data.canComplete) return
    const task = this.data.task
    if (task.completionRequirement === 'note' && !this.data.note.trim()) return showError(new Error('请填写完成说明'))
    if (task.completionRequirement === 'image' && !this.data.images.length) return showError(new Error('请上传照片'))
    this.setData({ busy: true })
    try {
      const evidence = await uploadTaskEvidence(this.data.images)
      await lovePointsService.submitTask(this.data.note.trim(), task.id, evidence)
      showSuccess('已完成')
      this.setData({ note: '', images: [], optionalNoteOpen: false })
      await this.refresh(false)
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  async settleTask() {
    if (this.data.busy || !this.data.canSettle) return
    this.setData({ busy: true })
    try {
      await lovePointsService.reviewTask(true, this.data.taskId)
      showSuccess('积分已到账')
      await this.refresh(false)
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
  toggleEdit() {
    if (this.data.editOpen) return this.setData({ editOpen: false })
    const task = this.data.task
    this.setData({ editOpen: true, editTitle: task.title, editDescription: task.description, editPoints: String(task.points), editRequirement: task.completionRequirement })
  },
  handleEditTitle(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ editTitle: event.detail.value }) },
  handleEditDescription(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ editDescription: event.detail.value }) },
  handleEditPoints(event: WechatMiniprogram.CustomEvent<{ value: string }>) { this.setData({ editPoints: event.detail.value.replace(/\D/g, '') }) },
  selectEditRequirement(event: WechatMiniprogram.TouchEvent) { this.setData({ editRequirement: event.currentTarget.dataset.requirement as CompletionRequirement }) },
  async saveEdit() {
    if (this.data.busy) return
    this.setData({ busy: true })
    try {
      await lovePointsService.updateTask(this.data.taskId, { title: this.data.editTitle, description: this.data.editDescription, points: Number(this.data.editPoints), completionRequirement: this.data.editRequirement })
      showSuccess('待办已更新并记录修改')
      this.setData({ editOpen: false })
      await this.refresh(false)
    } catch (error) { showError(error) }
    finally { this.setData({ busy: false }) }
  },
})
