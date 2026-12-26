import type { HarmonySelection } from './model'
import { midiOf, nameFromMidi, prettyNote } from './pitch'
import { makeNoteRole } from './roles'

/** 把单个带八度的音名（如 C4、C#4）包装成统一的 HarmonySelection */
export function buildNoteSelection(noteWithOctave: string): HarmonySelection {
  const midi = midiOf(noteWithOctave)
  const full = nameFromMidi(midi)
  const pitch = full.replace(/-?\d+$/, '')
  const octave = full.match(/-?\d+$/)?.[0] ?? ''
  const note = makeNoteRole({ name: pitch, role: 'root', degree: 'R', intervalLabel: '单音', roleLabel: '单音' })
  return {
    id: `note:${full}`,
    kind: 'note',
    root: pitch,
    rootPretty: prettyNote(pitch),
    label: `${note.pretty}（${note.solfege}）`,
    symbol: `${note.pretty}${octave}`,
    notes: [note],
  }
}
