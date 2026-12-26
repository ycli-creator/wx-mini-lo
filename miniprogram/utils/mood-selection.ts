import { resolveUnifiedMoodIndex, type UnifiedMoodOption } from './life-log-ui'
import type { HealthDay } from './health-domain'
import { showError } from './ui'

export interface MoodCelebration {
  id: number
  mood: UnifiedMoodOption
  message: string
}

export interface MoodSelection {
  date: string
  index: number
}

export function displayedMoodIndex(pending: MoodSelection | null, date: string, day?: HealthDay) {
  return pending?.date === date ? pending.index : resolveUnifiedMoodIndex(day)
}

interface MoodPicker {
  pendingMood: MoodSelection | null
  data: { moodCelebration: MoodCelebration | null }
  setData(update: { moodCelebration: MoodCelebration | null }): void
  renderMoodSelection(): void
}

let nextId = 0
const nextMessage = new Map<UnifiedMoodOption['key'], number>()

function celebrate(mood: UnifiedMoodOption): MoodCelebration {
  const cursor = nextMessage.get(mood.key) || 0
  nextMessage.set(mood.key, (cursor + 1) % mood.messages.length)
  return { id: ++nextId, mood, message: mood.messages[cursor] }
}

export function closeMoodCelebration(this: MoodPicker, event?: WechatMiniprogram.CustomEvent<{ id: number }>) {
  const current = this.data.moodCelebration
  if (current && (!event || event.detail.id === current.id)) this.setData({ moodCelebration: null })
}

export async function saveMoodSelection(
  page: MoodPicker, date: string, selected: number, mood: UnifiedMoodOption,
  save: (value: string, rollback: () => void) => Promise<boolean>,
) {
  const index = selected === mood.index ? -1 : mood.index
  const selection = { date, index }
  page.pendingMood = selection
  page.setData({ moodCelebration: index < 0 ? null : celebrate(mood) })
  page.renderMoodSelection()

  const rollback = () => {
    // A rejected older write must not undo a newer tap while the writes drain in order.
    if (page.pendingMood !== selection) return
    page.pendingMood = null
    page.setData({ moodCelebration: null })
    page.renderMoodSelection()
  }
  try {
    if (!await save(index < 0 ? '' : mood.value, rollback)) rollback()
  } catch (error) {
    rollback()
    showError(error)
  } finally {
    if (page.pendingMood === selection) page.pendingMood = null
  }
}
