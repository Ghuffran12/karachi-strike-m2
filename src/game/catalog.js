// Game catalogue: story chapters, modes and competitive maps. Loaders are lazy so the menu stays small.
export const CHAPTERS = [
  { id: 'dha', number: 1, title: 'SILENT NEIGHBOURHOOD', location: 'DHA', tier: 'Normal', blurb: 'Night falls on a silent residential district. Recover the radio, find survivors, hold the school.', load: () => import('./missions/chapters/dha.js') },
]
export const CHAPTER_IDS = CHAPTERS.map((c) => c.id)
export const chapterMeta = (id) => CHAPTERS.find((c) => c.id === id)
export const loadChapter = async (id) => (await chapterMeta(id).load()).default
