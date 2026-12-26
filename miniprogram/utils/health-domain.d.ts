export type MealSlot = 'breakfast' | 'lunch' | 'dinner'
export type WorkoutType = 'chest' | 'back' | 'legs' | 'shoulders' | 'core' | 'cardio' | 'stretch' | 'rest'
export interface MealRecord { checked: boolean; photoFileId?: string; updatedAt?: string }
export interface WorkoutRecord { type: WorkoutType; durationMin?: number; note?: string; updatedAt?: string }
export interface CalendarShareSettings { mood: boolean; water: boolean; diet: boolean; dietPhotos: boolean; workout: boolean; diaryStatus: boolean }
export interface HealthSettings { cycleLength: number; periodLength: number; share: CalendarShareSettings }
export interface HealthCycle { id: string; start: string; end: string | null }
export interface IntimacyEvent { id: string; time: string; method: number }
export interface HealthDay { date: string; flow: number | null; pain: number | null; moods: number[]; moodValue?: string; habits: boolean[]; intimacy: IntimacyEvent[]
  waterMl: number; meals: Record<MealSlot, MealRecord>; workout: WorkoutRecord | null }
export interface HealthProfile { version: number; settings: HealthSettings; cycles: HealthCycle[]; recentOperations: string[] }
export interface HealthSnapshot { profile: HealthProfile; days: HealthDay[]; mealPhotoScope?: string }
export interface PartnerCalendarDay {
  date: string; moodValue?: string; waterMl?: number; meals?: Record<MealSlot, Pick<MealRecord, 'checked' | 'photoFileId'>>
  workout?: Pick<WorkoutRecord, 'type' | 'durationMin'> | null; diary?: { hasEntry: boolean; hasImage: boolean; count: number }
}
export interface PartnerCalendar {
  bound: boolean; partner: { nickname: string; share: CalendarShareSettings } | null; days: PartnerCalendarDay[]; photoUrls?: Record<string, string>
}
export interface HealthStatistics extends HealthSnapshot { moodCounts: number[]; totalMoodCount: number; totalHabitDays: number; firstHabitDate: string }
export function statisticsFor(state: HealthSnapshot, year: number): HealthStatistics
export interface HealthChange {
  kind: 'settings' | 'cycle.save' | 'cycle.delete' | 'flow' | 'pain' | 'mood' | 'habit' | 'intimacy.save' | 'intimacy.delete' | 'mood.set' | 'water.set' | 'meal.save' | 'workout.save' | 'workout.clear' | 'share.settings'
  date: string; version: number; operationId: string
  id?: string; start?: string; end?: string | null; cycleLength?: number; periodLength?: number
  value?: number | string | null; index?: number; delta?: number; checked?: boolean; time?: string; method?: number
  waterMl?: number; slot?: MealSlot; photoFileId?: string; type?: WorkoutType; durationMin?: number; note?: string; share?: Partial<CalendarShareSettings>
}
export type HealthEdit = Omit<HealthChange, 'date' | 'version' | 'operationId'>
export const MOODS: string[]
export const MOOD_VALUES: string[]
export const MEAL_SLOTS: MealSlot[]
export function validMealPhoto(id: unknown): id is string
export function normalizeProfile(doc?: Partial<HealthProfile>): HealthProfile
export function normalizeDay(doc: Partial<HealthDay> & {date: string}): HealthDay
export function shareSettings(stored?: Partial<CalendarShareSettings>): CalendarShareSettings
export function moodIndex(value?: string): number
export function setDayMood(day: HealthDay, value: string): HealthDay
export function shouldSyncDiaryMood(changed: boolean | undefined, entry: { mood: string; date: string }, stored: { mood: string; date: string; draft: boolean } | undefined, currentMood: string | undefined): boolean
export const HABITS: string[]
export const METHODS: string[]
export const FLOW_LABELS: string[]
export const PAIN_LABELS: string[]
export function validDate(value: unknown): value is string
export function todayKey(at?: number): string
export function timeKey(at?: number): string
export function addDays(date: string, days: number): string
export function diffDays(from: string, to: string): number
export function emptyProfile(): HealthProfile
export function emptyDay(date: string): HealthDay
export function cycleEnd(cycle: HealthCycle, settings: HealthSettings): string
export function cycleAt(profile: HealthProfile, date: string): HealthCycle | null
export function hasDailyData(day: HealthDay): boolean
export function validateRange(start: string, end: string): void
export function applyChange(profile: HealthProfile, day: HealthDay, input: HealthChange, today?: string): { profile: HealthProfile; day: HealthDay; duplicate: boolean; dayChanged: boolean }
export function predictionFor(profile: HealthProfile, date: string, today?: string): { kind: 'actual' | 'predicted' | 'fertile' | 'ovulation' | 'none'; label: string; cycleId: string }
export function summaryFor(profile: HealthProfile, today?: string): string
