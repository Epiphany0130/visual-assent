import { afterEach, describe, expect, it, vi } from 'vitest'
import { collabAvailability, resolveCollabUrl } from './collab'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('collabAvailability', () => {
  it('requires a login first', () => {
    expect(
      collabAvailability({ loggedIn: false, canEdit: true, spaceType: undefined })
    ).toBe('need-login')
  })

  it('requires the picture:edit permission', () => {
    expect(
      collabAvailability({ loggedIn: true, canEdit: false, spaceType: undefined })
    ).toBe('no-permission')
  })

  it('rejects private spaces while allowing team spaces', () => {
    expect(collabAvailability({ loggedIn: true, canEdit: true, spaceType: 0 })).toBe(
      'private-space'
    )
    expect(collabAvailability({ loggedIn: true, canEdit: true, spaceType: 1 })).toBe('available')
  })

  it('allows public pictures without a space type', () => {
    expect(collabAvailability({ loggedIn: true, canEdit: true })).toBe('available')
  })
})

describe('resolveCollabUrl', () => {
  it('maps an http origin to ws and keeps the /api prefix', () => {
    vi.stubGlobal('location', { origin: 'http://localhost:5173' })

    expect(resolveCollabUrl('p01')).toBe(
      'ws://localhost:5173/api/ws/picture/edit?pictureId=p01'
    )
  })

  it('maps an https origin to wss', () => {
    vi.stubGlobal('location', { origin: 'https://lumen.example.com' })

    expect(resolveCollabUrl('p01')).toBe(
      'wss://lumen.example.com/api/ws/picture/edit?pictureId=p01'
    )
  })

  it('supports an absolute api base and encodes the picture id', () => {
    expect(resolveCollabUrl('p 01', 'https://api.example.com/api')).toBe(
      'wss://api.example.com/api/ws/picture/edit?pictureId=p+01'
    )
  })
})
