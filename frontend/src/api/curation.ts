import { request } from './client'
import type { Board } from '@/utils/curation'

export const curationApi = {
  search(prompt: string) {
    return request<Board>({ url: '/curation/search', method: 'post', data: { prompt }, timeout: 60000 })
  },
  save(board: Board) {
    return request<string>({
      url: '/curation/boards', method: 'post',
      data: {
        prompt: board.prompt, count: board.count, layout: board.layout,
        picks: board.matches.map(({ id, note, difference }) => ({ id, note, difference }))
      }
    })
  },
  list() {
    return request<{ id: string; prompt: string }[]>({ url: '/curation/boards' })
  },
  open(id: string) {
    return request<Board>({ url: `/curation/boards/${encodeURIComponent(id)}` })
  },
  collect(id: string, spaceId: string) {
    return request<string>({ url: `/curation/collect/${encodeURIComponent(id)}`, method: 'post', params: { spaceId } })
  }
}
