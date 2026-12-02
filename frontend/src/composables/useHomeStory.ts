import { onBeforeUnmount, onMounted } from 'vue'
import type { Ref } from 'vue'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'

const BOUNDS = [0, 0.18, 0.38, 0.58, 0.76, 0.92, 1]
const CAPTIONS = [
  '云端的视觉资产库，为创作者与团队而生。',
  '上传的每一张图，都会被读懂：文字、色彩、尺寸、语义。',
  '以图搜图、按色检索、自然语言——三种方式，同一个答案。',
  '私有空间、团队协作、流转审批，权限精确到每一张图。',
  '一句描述，生成新素材，自动入库。',
  '所有操作可追溯，所有素材可度量。'
]
const PROMPT = '黄昏下的混凝土美术馆，长焦，胶片颗粒，暖色高光'

type Timeline = ReturnType<typeof gsap.timeline>

export interface HomeStory {
  /** Kills this page's timelines/ScrollTriggers, Lenis and listeners. Idempotent. */
  destroy: () => void
}

/**
 * Owns the cinematic home's full animation lifecycle.
 *
 * Everything GSAP/Lenis related lives here so the home route chunk is the only
 * place that pulls those dependencies in. The returned `destroy()` is called by
 * the component on unmount and is safe to call more than once.
 */
export function useHomeStory(rootRef: Ref<HTMLElement | null>): HomeStory {
  let destroyed = false
  let reduced = false
  let lenis: Lenis | null = null
  let introTimeline: Timeline | null = null
  let masterTimeline: Timeline | null = null
  let resizeHandler: (() => void) | null = null
  let tickerHandler: ((time: number) => void) | null = null
  const typeTimers = new Map<HTMLElement, number>()

  function select<T extends Element = HTMLElement>(selector: string): T[] {
    const root = rootRef.value
    return root ? Array.from(root.querySelectorAll<T>(selector)) : []
  }

  function selectOne<T extends Element = HTMLElement>(selector: string): T | null {
    return rootRef.value?.querySelector<T>(selector) ?? null
  }

  function typeInto(el: HTMLElement | null, text: string, speed: number): void {
    if (!el) return
    const timer = typeTimers.get(el)
    if (timer !== undefined) window.clearInterval(timer)
    el.textContent = ''
    let index = 0
    const next = window.setInterval(() => {
      el.textContent = text.slice(0, ++index)
      if (index >= text.length) {
        window.clearInterval(next)
        typeTimers.delete(el)
      }
    }, speed)
    typeTimers.set(el, next)
  }

  function start(): void {
    if (!rootRef.value) return

    gsap.registerPlugin(ScrollTrigger)

    lenis = new Lenis({
      duration: 1.1,
      smoothWheel: true,
      wheelMultiplier: 1,
      touchMultiplier: 1.5
    })
    lenis.on('scroll', ScrollTrigger.update)
    tickerHandler = (time) => lenis?.raf(time * 1000)
    gsap.ticker.add(tickerHandler)
    gsap.ticker.lagSmoothing(0)

    const segs = select('.seg')
    const railLabels = select('.rail-label')
    const railFill = selectOne('.rail-fill')
    const captionEl = selectOne('#captionText')
    const promptEl = selectOne('#promptText')
    const idxEl = selectOne('#sceneIdx')
    const cue = selectOne('.scroll-cue')
    let active = -1

    function setActive(index: number): void {
      if (index === active) return
      active = index
      segs.forEach((seg, i) => seg.classList.toggle('on', i === index))
      railLabels.forEach((label, i) => label.classList.toggle('on', i === index))
      if (idxEl) idxEl.textContent = String(index + 1).padStart(2, '0')
      typeInto(captionEl, CAPTIONS[index], 30)
      if (index === 4) typeInto(promptEl, PROMPT, 42)
    }

    function updateUI(progress: number): void {
      const index =
        progress < 0.18
          ? 0
          : progress < 0.38
            ? 1
            : progress < 0.58
              ? 2
              : progress < 0.76
                ? 3
                : progress < 0.92
                  ? 4
                  : 5
      setActive(index)
      segs.forEach((seg, i) => {
        const local = Math.max(0, Math.min(1, (progress - BOUNDS[i]) / (BOUNDS[i + 1] - BOUNDS[i])))
        const fill = seg.querySelector<HTMLElement>('.fill')
        if (fill) fill.style.transform = `scaleX(${local})`
      })
      if (railFill) railFill.style.transform = `scaleY(${progress})`
      if (cue) cue.style.opacity = progress > 0.015 ? '0' : '1'
    }

    // Initial states: only the first scene is visible until the scroll starts.
    gsap.set(select('.scene'), { autoAlpha: 0 })
    gsap.set(select('.scene-1'), { autoAlpha: 1 })
    if (promptEl) promptEl.textContent = ''

    introTimeline = gsap.timeline({ delay: 0.25 })
    introTimeline
      .from(select('.hdr'), { autoAlpha: 0, y: -16, duration: 0.8, ease: 'power2.out' })
      .from(select('.s1-kicker'), { autoAlpha: 0, y: 18, duration: 0.8, ease: 'power2.out' }, 0.15)
      .from(
        select('.s1-title .line > span'),
        { yPercent: 118, duration: 1.15, stagger: 0.12, ease: 'power4.out' },
        0.2
      )
      .from(select('.s1-lead'), { autoAlpha: 0, y: 18, duration: 0.9, ease: 'power2.out' }, 0.75)
      .from(select('.s1-meta'), { autoAlpha: 0, y: 12, duration: 0.7, ease: 'power2.out' }, 0.95)
      .from(select('.s1-side'), { autoAlpha: 0, x: 14, duration: 0.8, ease: 'power2.out' }, 1)
      .from(select('.s1-back img'), { scale: 1.16, duration: 2.6, ease: 'power2.out' }, 0)

    masterTimeline = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: selectOne('#stage'),
        start: 'top top',
        end: () => `+=${window.innerHeight * 5}`,
        pin: true,
        scrub: 0.8,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: (self) => updateUI(self.progress)
      }
    })

    masterTimeline.to({ pad: 0 }, { pad: 1, duration: 100 }, 0)

    const crossfade = 2.5
    masterTimeline
      .to(select('.scene-1'), { autoAlpha: 0, duration: crossfade }, 18 - crossfade)
      .to(select('.scene-2'), { autoAlpha: 1, duration: crossfade }, 18 - crossfade)
      .to(select('.scene-2'), { autoAlpha: 0, duration: crossfade }, 38 - crossfade)
      .to(select('.scene-3'), { autoAlpha: 1, duration: crossfade }, 38 - crossfade)
      .to(select('.scene-3'), { autoAlpha: 0, duration: crossfade }, 58 - crossfade)
      .to(select('.scene-4'), { autoAlpha: 1, duration: crossfade }, 58 - crossfade)
      .to(select('.scene-4'), { autoAlpha: 0, duration: crossfade }, 76 - crossfade)
      .to(select('.scene-5'), { autoAlpha: 1, duration: crossfade }, 76 - crossfade)
      .to(select('.scene-5'), { autoAlpha: 0, duration: crossfade }, 91)
      .to(select('.scene-6'), { autoAlpha: 1, duration: crossfade }, 91)

    // Scene 1 parallax.
    masterTimeline.to(select('.ridge'), { yPercent: -6, duration: 20 }, 0)

    // Scene 2.
    masterTimeline.fromTo(
      select('.s2-card'),
      {
        xPercent: () => gsap.utils.random(-260, 260),
        yPercent: () => gsap.utils.random(-220, 220),
        rotate: () => gsap.utils.random(-28, 28),
        scale: 0.5,
        autoAlpha: 0
      },
      {
        xPercent: 0,
        yPercent: 0,
        rotate: 0,
        scale: 1,
        autoAlpha: 1,
        duration: 6,
        stagger: 0.45,
        ease: 'power2.out'
      },
      19
    )
    masterTimeline.fromTo(
      select('.s2-hud .hud'),
      { autoAlpha: 0, y: 16 },
      { autoAlpha: 1, y: 0, duration: 3.5, stagger: 1, ease: 'power2.out' },
      22.5
    )

    // Scene 3.
    masterTimeline.fromTo(
      select('.s3-copy .kicker, .s3-copy .h2, .s3-copy .chip'),
      { autoAlpha: 0, y: 26 },
      { autoAlpha: 1, y: 0, duration: 4, stagger: 0.6, ease: 'power2.out' },
      39
    )
    masterTimeline.fromTo(
      select('.scanline'),
      { x: 0, autoAlpha: 0 },
      { x: () => window.innerWidth, autoAlpha: 1, duration: 15, ease: 'power1.inOut' },
      40
    )
    masterTimeline.fromTo(
      select('.hit'),
      { autoAlpha: 0, scale: 0.82 },
      { autoAlpha: 1, scale: 1, duration: 3.5, stagger: 2.2, ease: 'back.out(1.6)' },
      44
    )

    // Scene 4.
    masterTimeline.fromTo(
      select('.s4-copy .kicker, .s4-copy .h2, .s4-copy .scene-line'),
      { autoAlpha: 0, y: 26 },
      { autoAlpha: 1, y: 0, duration: 4, stagger: 0.6, ease: 'power2.out' },
      59
    )
    masterTimeline.fromTo(
      select('.map-node'),
      { autoAlpha: 0 },
      { autoAlpha: 1, duration: 3, stagger: 1.3, ease: 'power2.out' },
      58.5
    )
    const route = selectOne<SVGPathElement>('.route-active')
    if (route) {
      const length = route.getTotalLength()
      gsap.set(route, { strokeDasharray: length, strokeDashoffset: length })
      masterTimeline.to(route, { strokeDashoffset: 0, duration: 11, ease: 'power1.inOut' }, 61)
    }
    masterTimeline.fromTo(
      select('.cursor-pill'),
      { autoAlpha: 0, y: 12, scale: 0.9 },
      { autoAlpha: 1, y: 0, scale: 1, duration: 3, stagger: 1.4, ease: 'power2.out' },
      64
    )
    masterTimeline.fromTo(
      select('.edit-lock'),
      { autoAlpha: 0, scale: 0.8 },
      { autoAlpha: 1, scale: 1, duration: 3, ease: 'back.out(2)' },
      68
    )

    // Scene 5.
    masterTimeline.fromTo(
      select('.s5-copy .kicker, .s5-copy .h2, .s5-copy .scene-line'),
      { autoAlpha: 0, y: 26 },
      { autoAlpha: 1, y: 0, duration: 4, stagger: 0.6, ease: 'power2.out' },
      77
    )
    masterTimeline.fromTo(
      select('.prompt-card'),
      { autoAlpha: 0, y: 36 },
      { autoAlpha: 1, y: 0, duration: 5, ease: 'power2.out' },
      78
    )
    masterTimeline.fromTo(
      select('.s5-glow'),
      { autoAlpha: 0.35, scale: 0.9 },
      { autoAlpha: 1, scale: 1.12, duration: 14 },
      78
    )
    masterTimeline.fromTo(
      select('.gen-card'),
      { autoAlpha: 0, clipPath: 'inset(0 100% 0 0)' },
      { autoAlpha: 1, clipPath: 'inset(0 0% 0 0)', duration: 7, ease: 'power2.inOut' },
      83
    )

    // Scene 6.
    masterTimeline.fromTo(
      select('.s6-left .kicker, .s6-left .h2, .s6-left .scene-line'),
      { autoAlpha: 0, y: 26 },
      { autoAlpha: 1, y: 0, duration: 3.5, stagger: 0.6, ease: 'power2.out' },
      93
    )
    masterTimeline.fromTo(
      select('.stat'),
      { autoAlpha: 0, y: 24 },
      { autoAlpha: 1, y: 0, duration: 3.5, stagger: 1, ease: 'power2.out' },
      93.5
    )
    masterTimeline.fromTo(
      select('.s6-cta'),
      { autoAlpha: 0, y: 18 },
      { autoAlpha: 1, y: 0, duration: 3, ease: 'power2.out' },
      97.5
    )

    function count(selector: string, target: number, decimals: number, at: number, duration: number): void {
      const el = selectOne(selector)
      if (!el) return
      const value = { v: 0 }
      el.textContent = decimals ? '0.0' : '0'
      masterTimeline?.to(
        value,
        {
          v: target,
          duration,
          onUpdate: () => {
            el.textContent = value.v.toLocaleString('en-US', {
              minimumFractionDigits: decimals,
              maximumFractionDigits: decimals
            })
          }
        },
        at
      )
    }
    count('.assets', 12480, 0, 93.5, 4)
    count('.spaces', 36, 0, 93.5, 3.5)
    count('.speed', 0.3, 1, 94, 3.5)
    count('.uptime', 99.9, 1, 94, 3.5)

    // Keep pinned measurements correct without rebuilding the story.
    resizeHandler = () => ScrollTrigger.refresh()
    window.addEventListener('resize', resizeHandler)
  }

  function destroy(): void {
    if (destroyed) return
    destroyed = true

    typeTimers.forEach((timer) => window.clearInterval(timer))
    typeTimers.clear()

    if (tickerHandler) {
      gsap.ticker.remove(tickerHandler)
      tickerHandler = null
    }
    if (resizeHandler) {
      window.removeEventListener('resize', resizeHandler)
      resizeHandler = null
    }

    introTimeline?.kill()
    introTimeline = null
    masterTimeline?.scrollTrigger?.kill()
    masterTimeline?.kill()
    masterTimeline = null

    lenis?.destroy()
    lenis = null

    if (reduced) {
      document.documentElement.classList.remove('reduced')
      reduced = false
    }
  }

  onMounted(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) {
      reduced = true
      document.documentElement.classList.add('reduced')
      return
    }
    start()
  })

  onBeforeUnmount(destroy)

  return { destroy }
}
