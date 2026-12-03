import { describe, expect, it } from 'vitest'
import type { SpaceRole, SpaceUserVO } from '@/api/types'
import { canDemoteOrRemove } from './spaceMembers'

function member(id: string, spaceRole: SpaceRole): SpaceUserVO {
  return { id, spaceId: 's01', userId: `u-${id}`, spaceRole }
}

describe('canDemoteOrRemove', () => {
  it('allows demoting or removing a viewer', () => {
    const viewer = member('sm2', 'viewer')

    expect(canDemoteOrRemove([member('sm1', 'admin'), viewer], viewer)).toBe(true)
  })

  it('allows demoting or removing an editor', () => {
    const editor = member('sm2', 'editor')

    expect(canDemoteOrRemove([member('sm1', 'admin'), editor], editor)).toBe(true)
  })

  it('blocks the only admin', () => {
    const admin = member('sm1', 'admin')

    expect(canDemoteOrRemove([admin, member('sm2', 'editor')], admin)).toBe(false)
  })

  it('allows an admin when another admin remains', () => {
    const admin = member('sm1', 'admin')

    expect(
      canDemoteOrRemove([admin, member('sm2', 'admin'), member('sm3', 'viewer')], admin)
    ).toBe(true)
  })
})
