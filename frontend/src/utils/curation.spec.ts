import { expect, it } from 'vitest'
import { includeSimilar, type Board } from './curation'

it('only merges similar photos when requested and preserves the order and difference', () => {
  const board: Board = {
    prompt: '横图', count: 2, layout: 1,
    matches: [{ id: '1', name: '建筑', imageUrl: '/1.png', note: '建筑', difference: '' }],
    similar: [{ id: '2', name: '花园', imageUrl: '/2.png', note: '冷色', difference: '缺少建筑' }]
  }
  const updated = includeSimilar(board)
  expect(board.matches).toHaveLength(1)
  expect(updated.matches.map(({ id }) => id)).toEqual(['1', '2'])
  expect(updated.matches[1]?.difference).toBe('缺少建筑')
  expect(updated.similar).toEqual([])
})
