export interface Tile {
  id: string
  name: string
  imageUrl: string | null
  note: string
  difference: string
}

export interface Board {
  id?: string | null
  prompt: string
  count: number
  layout: number
  matches: Tile[]
  similar: Tile[]
}

export function includeSimilar(board: Board): Board {
  return {
    ...board,
    matches: [...board.matches, ...board.similar].slice(0, board.count),
    similar: []
  }
}
