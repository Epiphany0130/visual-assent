import { mount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const timelineKill = vi.fn()
  const scrollTriggerKill = vi.fn()
  return {
    timeline: vi.fn(),
    timelineKill,
    scrollTriggerKill,
    registerPlugin: vi.fn(),
    set: vi.fn(),
    refresh: vi.fn(),
    update: vi.fn(),
    lenisConstructed: vi.fn(),
    lenisDestroy: vi.fn(),
    lenisOn: vi.fn(),
    lenisRaf: vi.fn(),
    tickerAdd: vi.fn(),
    tickerRemove: vi.fn(),
    tickerLagSmoothing: vi.fn()
  }
})

vi.mock('gsap', () => {
  // A chainable timeline double whose scrollTrigger owns its own kill spy.
  const timeline = {
    to: vi.fn(() => timeline),
    from: vi.fn(() => timeline),
    fromTo: vi.fn(() => timeline),
    kill: mocks.timelineKill,
    scrollTrigger: { kill: mocks.scrollTriggerKill }
  }
  mocks.timeline.mockImplementation(() => timeline)
  return {
    default: {
      timeline: mocks.timeline,
      set: mocks.set,
      registerPlugin: mocks.registerPlugin,
      utils: { random: vi.fn(() => 0) },
      ticker: {
        add: mocks.tickerAdd,
        remove: mocks.tickerRemove,
        lagSmoothing: mocks.tickerLagSmoothing
      }
    }
  }
})

vi.mock('gsap/ScrollTrigger', () => ({
  ScrollTrigger: {
    create: vi.fn(() => ({ kill: mocks.scrollTriggerKill })),
    getAll: vi.fn(() => []),
    refresh: mocks.refresh,
    update: mocks.update
  }
}))

vi.mock('lenis', () => ({
  default: class Lenis {
    constructor(options: unknown) {
      mocks.lenisConstructed(options)
    }

    on(...args: unknown[]): void {
      mocks.lenisOn(...args)
    }

    raf(time: number): void {
      mocks.lenisRaf(time)
    }

    destroy(): void {
      mocks.lenisDestroy()
    }
  }
}))

import { useHomeStory, type HomeStory } from './useHomeStory'

function mediaQueryList(query: string, matches: boolean): MediaQueryList {
  return {
    matches,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn()
  } as MediaQueryList
}

function mountStory(): { wrapper: ReturnType<typeof mount>; story: HomeStory } {
  const root = ref<HTMLElement | null>(null)
  let story: HomeStory | null = null
  const wrapper = mount(
    defineComponent({
      setup() {
        story = useHomeStory(root)
        return () => h('div', { ref: root })
      }
    })
  )
  if (!story) throw new Error('useHomeStory did not initialize')
  return { wrapper, story }
}

let addListenerSpy: ReturnType<typeof vi.spyOn>
let removeListenerSpy: ReturnType<typeof vi.spyOn>

beforeEach(() => {
  vi.clearAllMocks()
  addListenerSpy = vi.spyOn(window, 'addEventListener')
  removeListenerSpy = vi.spyOn(window, 'removeEventListener')
  vi.mocked(window.matchMedia).mockImplementation((query: string) =>
    mediaQueryList(query, false)
  )
  document.documentElement.classList.remove('reduced')
})

afterEach(() => {
  addListenerSpy.mockRestore()
  removeListenerSpy.mockRestore()
  document.documentElement.classList.remove('reduced')
})

describe('useHomeStory', () => {
  it('kills the timelines, ScrollTrigger, Lenis and resize listener on unmount', () => {
    const { wrapper } = mountStory()

    expect(mocks.registerPlugin).toHaveBeenCalled()
    expect(mocks.timeline).toHaveBeenCalledTimes(2)
    expect(mocks.lenisConstructed).toHaveBeenCalledTimes(1)
    expect(mocks.lenisOn).toHaveBeenCalledWith('scroll', mocks.update)
    expect(mocks.tickerAdd).toHaveBeenCalledTimes(1)

    const resizeHandler = addListenerSpy.mock.calls.find((call: unknown[]) => call[0] === 'resize')?.[1]
    expect(resizeHandler).toBeTypeOf('function')

    wrapper.unmount()

    expect(mocks.timelineKill).toHaveBeenCalledTimes(2)
    expect(mocks.scrollTriggerKill).toHaveBeenCalledTimes(1)
    expect(mocks.lenisDestroy).toHaveBeenCalledTimes(1)
    expect(mocks.tickerRemove).toHaveBeenCalledTimes(1)
    expect(removeListenerSpy).toHaveBeenCalledWith('resize', resizeHandler)
  })

  it('reduces the distance of a wheel gesture on the home story', () => {
    const { wrapper } = mountStory()
    expect(mocks.lenisConstructed).toHaveBeenCalledWith(expect.objectContaining({
      smoothWheel: true,
      wheelMultiplier: 0.6
    }))
    wrapper.unmount()
  })

  it('only refreshes ScrollTrigger on resize instead of rebuilding the story', () => {
    const { wrapper } = mountStory()
    const resizeHandler = addListenerSpy.mock.calls.find((call: unknown[]) => call[0] === 'resize')?.[1]

    expect(resizeHandler).toBeTypeOf('function')
    ;(resizeHandler as () => void)()

    expect(mocks.refresh).toHaveBeenCalledTimes(1)
    expect(mocks.timeline).toHaveBeenCalledTimes(2)
    expect(mocks.lenisConstructed).toHaveBeenCalledTimes(1)

    wrapper.unmount()
  })

  it('keeps static chapters under reduced motion without initializing GSAP or Lenis', () => {
    vi.mocked(window.matchMedia).mockImplementation((query: string) =>
      mediaQueryList(query, true)
    )
    const { wrapper } = mountStory()

    expect(document.documentElement.classList.contains('reduced')).toBe(true)
    expect(mocks.timeline).not.toHaveBeenCalled()
    expect(mocks.lenisConstructed).not.toHaveBeenCalled()
    expect(mocks.set).not.toHaveBeenCalled()

    wrapper.unmount()

    expect(document.documentElement.classList.contains('reduced')).toBe(false)
    expect(mocks.lenisDestroy).not.toHaveBeenCalled()
  })

  it('is safe to destroy more than once', () => {
    const { wrapper, story } = mountStory()

    story.destroy()
    story.destroy()
    wrapper.unmount()

    expect(mocks.timelineKill).toHaveBeenCalledTimes(2)
    expect(mocks.scrollTriggerKill).toHaveBeenCalledTimes(1)
    expect(mocks.lenisDestroy).toHaveBeenCalledTimes(1)
  })
})
