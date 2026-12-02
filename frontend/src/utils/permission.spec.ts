import { describe, expect, it } from 'vitest'
import { hasPermission } from './permission'

describe('hasPermission', () => {
  it('returns true when the permission list contains the key', () => {
    expect(hasPermission(['picture:view', 'picture:delete'], 'picture:delete')).toBe(true)
  })

  it('returns false when the permission list does not contain the key', () => {
    expect(hasPermission(['picture:view'], 'spaceUser:manage')).toBe(false)
  })

  it('returns false for undefined or empty permission lists', () => {
    expect(hasPermission(undefined, 'picture:view')).toBe(false)
    expect(hasPermission([], 'picture:view')).toBe(false)
  })
})
