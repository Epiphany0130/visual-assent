import { mount } from '@vue/test-utils'
import { defineComponent, nextTick, ref } from 'vue'
import { describe, expect, it } from 'vitest'
import { useFocusTrap } from './useFocusTrap'

const Harness = defineComponent({
  props: { open: { type: Boolean, default: false } },
  emits: ['escape'],
  setup(props, { emit }) {
    const panel = ref<HTMLElement | null>(null)
    const initial = ref<HTMLInputElement | null>(null)
    useFocusTrap({
      panel,
      open: () => props.open,
      onEscape: () => emit('escape'),
      initialFocus: () => initial.value
    })
    return { panel, initial }
  },
  template: `
    <section v-if="open" ref="panel" tabindex="-1">
      <input ref="initial" data-test="trap-input">
      <button type="button" data-test="trap-first">first</button>
      <button type="button" data-test="trap-last">last</button>
    </section>
  `
})

async function mountHarness() {
  const trigger = document.createElement('button')
  trigger.textContent = 'trigger'
  document.body.append(trigger)
  trigger.focus()

  const wrapper = mount(Harness, {
    props: { open: false },
    attachTo: document.body
  })
  await wrapper.setProps({ open: true })
  await nextTick()
  return { wrapper, trigger }
}

describe('useFocusTrap', () => {
  it('focuses the initial target when it opens', async () => {
    const { wrapper } = await mountHarness()

    expect(document.activeElement).toBe(wrapper.get('[data-test="trap-input"]').element)

    wrapper.unmount()
  })

  it('wraps Tab and Shift+Tab inside the panel', async () => {
    const { wrapper } = await mountHarness()
    const input = wrapper.get('[data-test="trap-input"]').element
    const first = wrapper.get('[data-test="trap-first"]').element
    const last = wrapper.get('[data-test="trap-last"]').element

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement).toBe(first)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement).toBe(last)

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }))
    expect(document.activeElement).toBe(input)

    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true })
    )
    expect(document.activeElement).toBe(last)

    wrapper.unmount()
  })

  it('calls onEscape when Escape is pressed', async () => {
    const { wrapper } = await mountHarness()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))

    expect(wrapper.emitted('escape')).toHaveLength(1)

    wrapper.unmount()
  })

  it('restores focus to the previously focused element on close', async () => {
    const { wrapper, trigger } = await mountHarness()
    expect(document.activeElement).not.toBe(trigger)

    await wrapper.setProps({ open: false })
    await nextTick()

    expect(document.activeElement).toBe(trigger)

    wrapper.unmount()
    trigger.remove()
  })

  it('stops trapping after close', async () => {
    const { wrapper } = await mountHarness()

    await wrapper.setProps({ open: false })
    await nextTick()

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
    expect(wrapper.emitted('escape')).toBeUndefined()

    wrapper.unmount()
  })
})
