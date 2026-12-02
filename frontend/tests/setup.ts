import { vi } from 'vitest'
import { config } from '@vue/test-utils'

// Teleported content lives outside the mounted wrapper, so DOM queries
// (wrapper.get/find) cannot reach it. Render Teleport in place in tests.
config.global.stubs = {
  Teleport: { template: '<div><slot /></div>' }
}

// The WebSocket mock-handler spec runs in the node environment, where there is no window.
if (typeof window !== 'undefined') {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn()
    }))
  })
}

class MockObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
  takeRecords() { return [] }
}

vi.stubGlobal('IntersectionObserver', MockObserver)
vi.stubGlobal('ResizeObserver', MockObserver)
