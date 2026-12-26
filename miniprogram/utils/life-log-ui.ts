import { moodIndex, type HealthDay, type PartnerCalendar, type PartnerCalendarDay, type MealSlot, type WorkoutType } from './health-domain'
export type { MealSlot, WorkoutType } from './health-domain'
export type CalendarLens = 'mood' | 'diet' | 'water' | 'workout' | 'diary' | 'period'

export interface MealRecord {
  checked: boolean
  hasPhoto: boolean
  photoUrl?: string
}

export interface WorkoutRecord {
  type: WorkoutType
  durationMin: number
  updatedAt?: string
}

export interface LifeDay {
  date: string
  waterMl: number
  meals: Record<MealSlot, MealRecord>
  workout: WorkoutRecord | null
}

export interface UnifiedMoodOption {
  index: number
  key: 'ecstatic' | 'happy' | 'calm' | 'tired' | 'down'
  label: string
  value: string
  icon: string
  color: string
  softBg: string
  staticAsset: string
  animAsset: string
  fxStyle: 'burst' | 'sparkle' | 'mist' | 'twilight' | 'hug'
  messages: string[]
}

export interface MealOption {
  slot: MealSlot
  shortLabel: string
  label: string
  color: string
  softBg: string
  icon: string
  iconColor: string
}

export interface WorkoutOption {
  type: WorkoutType
  label: string
  color: string
  softBg: string
  isRest: boolean
  icon: string
  iconColor: string
}

export interface PartnerDaySummary extends LifeDay {
  moodIdx: number
  diary: { hasEntry: boolean; hasImage: boolean; count: number }
}

export const WATER_DAILY_LIMIT = 2000

const moodAssets = (key: UnifiedMoodOption['key']) => ({
  key, staticAsset: `/assets/moods/${key}-static.webp`, animAsset: `/assets/moods/${key}-anim.webp`,
})

export const UNIFIED_MOODS: UnifiedMoodOption[] = [
  {
    ...moodAssets('ecstatic'), index: 0, label: '狂喜', value: '超开心', icon: 'laugh', color: '#d98a2b', softBg: '#fdf3e2', fxStyle: 'burst',
    messages: ['快乐要溢出来啦！把这份好运装进口袋~', '今天闪闪发光，值得好好庆祝一下！', '满格好心情已签收，继续享受这一刻吧~'],
  },
  {
    ...moodAssets('happy'), index: 1, label: '开心', value: '开心', icon: 'happy', color: '#d96b68', softBg: '#fceeed', fxStyle: 'sparkle',
    messages: ['今天又是美好的一天！', '嘴角上扬的样子，把今天都点亮啦~', '把这份小确幸稳稳收藏起来吧！'],
  },
  {
    ...moodAssets('calm'), index: 2, label: '平淡', value: '平静', icon: 'meh', color: '#6b8f71', softBg: '#eef5ef', fxStyle: 'mist',
    messages: ['平平淡淡的日子，也藏着安稳的小确幸。', '不慌不忙，安安静静地过好今天。', '慢一点也没关系，平静的时光很珍贵。'],
  },
  {
    ...moodAssets('tired'), index: 3, label: '劳累', value: '不开心', icon: 'angry', color: '#5c7fa3', softBg: '#edf2f8', fxStyle: 'twilight',
    messages: ['辛苦啦，今天已经很棒了，早点歇一歇吧~', '累了就给自己充会儿电，不用一直硬撑。', '放下疲惫深呼吸，今晚好好放松一下。'],
  },
  {
    ...moodAssets('down'), index: 4, label: '失落', value: '伤心', icon: 'sad', color: '#856e96', softBg: '#f2eef6', fxStyle: 'hug',
    messages: ['没关系，你是最棒的！抱抱你~', '难过的时候不必假装坚强，我一直在。', '乌云总会散开，慢慢来，先抱抱自己~'],
  },
]

// Earlier record editors stored these faces as glyphs or short mood names.
const moodAliases: Partial<Record<UnifiedMoodOption['key'], string[]>> = {
  happy: ['😊'], calm: ['😌'], tired: ['疲惫', '😴'], down: ['低落', '😔'],
}
export const MOOD_FACES_BY_VALUE = Object.fromEntries(UNIFIED_MOODS.flatMap((mood) => {
  const { index, label, icon, color, softBg, staticAsset, animAsset } = mood
  const face = { index, label, icon, color, softBg, staticAsset, animAsset }
  return [mood.value, label, ...(moodAliases[mood.key] || [])].map((value) => [value, face] as const)
}))

export const MEAL_OPTIONS: MealOption[] = [
  { slot: 'breakfast', shortLabel: '早', label: '早餐', icon: 'line-sunrise', iconColor: '#b87a1d', color: '#d99a38', softBg: '#fdf3e1' },
  { slot: 'lunch', shortLabel: '中', label: '午餐', icon: 'line-sun', iconColor: '#bf5038', color: '#d96b52', softBg: '#fceee9' },
  { slot: 'dinner', shortLabel: '晚', label: '晚餐', icon: 'line-moon', iconColor: '#704d6f', color: '#876486', softBg: '#f3edf3' },
]

export const WORKOUT_OPTIONS: WorkoutOption[] = [
  { type: 'chest', label: '胸', icon: 'line-dumbbell', iconColor: '#b24535', color: '#c45746', softBg: '#fceeeb', isRest: false },
  { type: 'back', label: '背', icon: 'line-pull', iconColor: '#3b6a94', color: '#4d7ea8', softBg: '#edf3f9', isRest: false },
  { type: 'legs', label: '腿', icon: 'line-walk', iconColor: '#436022', color: '#506f2c', softBg: '#edf5e4', isRest: false },
  { type: 'shoulders', label: '肩臂', icon: 'line-mountain', iconColor: '#9e6a1d', color: '#b9812e', softBg: '#fcf3e4', isRest: false },
  { type: 'core', label: '核心', icon: 'line-target', iconColor: '#745180', color: '#8a6696', softBg: '#f3eef6', isRest: false },
  { type: 'cardio', label: '有氧', icon: 'line-flame', iconColor: '#b72f46', color: '#c83d53', softBg: '#fdf0f1', isRest: false },
  { type: 'stretch', label: '拉伸', icon: 'line-wind', iconColor: '#39756d', color: '#4a8b82', softBg: '#ebf5f3', isRest: false },
  { type: 'rest', label: '休息', icon: 'line-coffee', iconColor: '#665952', color: '#7d6f68', softBg: '#f1ebe5', isRest: true },
]

export const HOME_QUICK_WORKOUTS: WorkoutType[] = ['chest', 'back', 'legs', 'rest']
export const WORKOUT_DURATIONS = [15, 30, 45, 60, 90]

export const CALENDAR_LENSES: Array<{ id: CalendarLens; label: string }> = [
  { id: 'mood', label: '心情' },
  { id: 'diet', label: '饮食' },
  { id: 'water', label: '饮水' },
  { id: 'workout', label: '健身' },
  { id: 'diary', label: '日记' },
  { id: 'period', label: '经期' },
]

export const findWorkoutOption = (type?: string | null): WorkoutOption | null =>
  WORKOUT_OPTIONS.find((item) => item.type === type) || null

export const findMealOption = (slot: MealSlot): MealOption =>
  MEAL_OPTIONS.find((item) => item.slot === slot) || MEAL_OPTIONS[0]

export const resolveUnifiedMoodIndex = (day?: HealthDay | null): number => {
  if (!day) return -1
  if (typeof day.moodValue === 'string') {
    return day.moodValue ? moodIndex(day.moodValue) : -1
  }
  const firstPositive = (day.moods || []).findIndex((count) => count > 0)
  return firstPositive >= 0 ? firstPositive : -1
}

export const projectLifeDay = (date: string, source: HealthDay | PartnerCalendarDay | undefined, urls: Record<string, string>): LifeDay => {
  const meal = (slot: MealSlot): MealRecord => {
    const stored = source?.meals?.[slot]
    const id = stored?.photoFileId
    return { checked: stored?.checked === true, hasPhoto: Boolean(id), photoUrl: id ? urls[id] || '' : '' }
  }
  return { date, waterMl: source?.waterMl || 0, meals: { breakfast: meal('breakfast'), lunch: meal('lunch'), dinner: meal('dinner') },
    workout: source?.workout ? { type: source.workout.type, durationMin: source.workout.durationMin || 0 } : null }
}

export const mealPhotoList = (day: LifeDay): Array<{ slot: MealSlot; label: string; photoUrl: string }> =>
  MEAL_OPTIONS
    .filter((option) => day.meals[option.slot].hasPhoto)
    .map((option) => ({ slot: option.slot, label: option.label, photoUrl: day.meals[option.slot].photoUrl || '' }))

export const partnerDaysMap = (calendar: PartnerCalendar): Record<string, PartnerDaySummary> =>
  Object.fromEntries(calendar.days.map((day) => [day.date, {
    ...projectLifeDay(day.date, day, calendar.photoUrls || {}),
    moodIdx: moodIndex(day.moodValue),
    diary: day.diary || { hasEntry: false, hasImage: false, count: 0 },
  }]))
