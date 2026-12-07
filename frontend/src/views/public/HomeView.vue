<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import AccountMenu from '@/components/business/AccountMenu.vue'
import { pictureApi, siteApi } from '@/api'
import type { SiteStats } from '@/api/types'
import { useHomeStory } from '@/composables/useHomeStory'
import './home/home.css'

const root = ref<HTMLElement | null>(null)
/** 「06 数据」四格使用真实统计；加载完成前保留占位符，不显示写死的示意值。 */
const stats = ref<SiteStats | null>(null)
useHomeStory(root, stats)

const galleryImages = ref<string[]>([])
const ingestFallbacks = [2, 3, 4, 5, 6, 7, 8, 9].map(homePicture)

onMounted(() => {
  void siteApi.getStats().then((result) => {
    stats.value = result
  }).catch(() => {
    // 统计接口不可用时保留占位符。
  })

  const query = {
    current: 1,
    pageSize: ingestFallbacks.length,
    sortField: 'createTime',
    sortOrder: 'descend'
  }
  void pictureApi.listPage(query).then(({ records }) => {
    galleryImages.value = records.map(({ thumbnailUrl, url }) => thumbnailUrl || url).filter(Boolean)
  }).catch(() => {
    // 保留首页自带图片，图库暂不可用时画面依然完整。
  })
})

function homePicture(index: number): string {
  return `${import.meta.env.BASE_URL}mock/pictures/p${String(index).padStart(2, '0')}.jpg`
}

function restoreIngestImage(event: Event, fallback: string): void {
  const image = event.target as HTMLImageElement
  if (image.getAttribute('src') !== fallback) image.src = fallback
  else hideBrokenImage(event)
}

/** The prototype hid broken images so the gradient/ridge composition remains. */
function hideBrokenImage(event: Event): void {
  ;(event.target as HTMLImageElement).classList.add('img-fail')
}
</script>

<template>
  <div
    ref="root"
    class="home"
  >
    <header class="hdr">
      <RouterLink
        class="wordmark"
        to="/"
        aria-label="LUMEN 首页"
      >
        LUMEN <span class="wm-cn">云端视觉资产库</span>
      </RouterLink>
      <nav
        class="hdr-segs"
        aria-label="章节进度"
      >
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">01 开场</span>
        </div>
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">02 入库</span>
        </div>
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">03 检索</span>
        </div>
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">04 协作</span>
        </div>
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">05 生成</span>
        </div>
        <div class="seg">
          <span class="track"><i class="fill" /></span>
          <span class="seg-label">06 数据</span>
        </div>
      </nav>
      <div class="hdr-right">
        <span class="hdr-status">UTC+08:00 · SHANDONG</span>
        <RouterLink
          class="btn-pre"
          to="/gallery"
        >
          进入素材库
        </RouterLink>
        <AccountMenu />
      </div>
    </header>

    <section
      id="film"
      aria-label="LUMEN 品牌故事"
    >
      <div id="stage">
        <!-- ============ 01 开场 ============ -->
        <section
          class="scene scene-1"
          data-scene="1"
        >
          <div class="layer s1-back">
            <img
              class="scene-bg"
              :src="homePicture(1)"
              alt=""
              @error="hideBrokenImage"
            >
          </div>
          <div class="layer shade" />
          <svg
            class="ridge"
            viewBox="0 0 1440 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 210 C160 150 300 250 460 205 C620 160 760 245 920 200 C1080 155 1240 235 1440 175 L1440 300 L0 300 Z"
              fill="#0b0d10"
              opacity=".9"
            />
          </svg>
          <svg
            class="ridge ridge-front"
            viewBox="0 0 1440 300"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M0 250 C220 215 360 275 560 245 C760 215 900 280 1100 250 C1260 225 1360 270 1440 250 L1440 300 L0 300 Z"
              fill="#050607"
            />
          </svg>

          <div class="copy-wrap s1-wrap">
            <div class="container">
              <p class="kicker s1-kicker">
                01 / OPENING <span class="cn">· 云端视觉资产库</span>
              </p>
              <h1 class="s1-title">
                <span class="line"><span>每一帧</span></span>
                <span class="line"><span>都值得被找到</span></span>
              </h1>
              <p class="s1-lead">
                把散落在硬盘、聊天记录和网盘里的视觉资产，收进一个可检索、可协作、可追溯的云端图库。
              </p>
              <div class="s1-meta">
                <span>UTC+08:00</span>
                <span>SHANDONG</span>
                <span>SCROLL TO BEGIN</span>
              </div>
            </div>
          </div>
          <div class="s1-side">
            A CLOUD VISUAL ASSET LIBRARY · LUMEN
          </div>
          <p class="caps-static">
            云端的视觉资产库，为创作者与团队而生。
          </p>
        </section>

        <!-- ============ 02 入库 ============ -->
        <section
          class="scene scene-2"
          data-scene="2"
        >
          <div
            class="s2-num"
            aria-hidden="true"
          >
            02
          </div>
          <div
            class="s2-grid"
            aria-hidden="true"
          >
            <div
              v-for="(fallback, index) in ingestFallbacks"
              :key="fallback"
              class="s2-card"
            >
              <img
                :key="galleryImages[index]"
                :src="galleryImages[index] || fallback"
                alt=""
                decoding="async"
                @error="restoreIngestImage($event, fallback)"
              >
            </div>
          </div>
          <div
            class="s2-hud"
            aria-hidden="true"
          >
            <div class="hud hud-1">
              <span class="hud-dot" />OCR · 1,284 字符
            </div>
            <div class="hud hud-2">
              <span class="hud-dot" />DOMINANT #E8894A
            </div>
            <div class="hud hud-3">
              <span class="hud-dot" />4096 × 2731 · 8.2 MB
            </div>
            <div class="hud hud-4">
              <span class="hud-dot" />TAGS 建筑 / 夜景 / 胶片
            </div>
            <div class="hud hud-5">
              <span class="hud-dot" />EMBEDDING READY
            </div>
          </div>
          <div class="copy-wrap">
            <div class="container">
              <p class="kicker">
                02 / INGEST
              </p>
              <h2 class="h2">
                入库，<br>即理解
              </h2>
              <p class="scene-line">
                文字、色彩、尺寸、语义，在落库的那一刻被同时读出。
              </p>
            </div>
          </div>
          <p class="caps-static">
            上传的每一张图，都会被读懂：文字、色彩、尺寸、语义。
          </p>
        </section>

        <!-- ============ 03 检索 ============ -->
        <section
          class="scene scene-3"
          data-scene="3"
        >
          <div class="layer">
            <img
              class="scene-bg"
              :src="homePicture(5)"
              alt=""
              loading="lazy"
              @error="hideBrokenImage"
            >
          </div>
          <div class="layer shade" />
          <div
            class="scanline"
            aria-hidden="true"
          />
          <div
            class="hit hit-1"
            aria-hidden="true"
          >
            <span>98% MATCH</span>
          </div>
          <div
            class="hit hit-2"
            aria-hidden="true"
          >
            <span>94%</span>
          </div>
          <div
            class="hit hit-3"
            aria-hidden="true"
          >
            <span>91%</span>
          </div>
          <div class="copy-wrap">
            <div class="container s3-copy">
              <p class="kicker">
                03 / RETRIEVAL
              </p>
              <h2 class="h2">
                用图找图，<br>用色找色
              </h2>
              <p class="scene-line">
                以图搜图、按色检索、自然语言——三种方式，同一个答案。
              </p>
              <div class="chips">
                <span class="chip on">以图搜图</span>
                <span class="chip">按色检索</span>
                <span class="chip">自然语言</span>
              </div>
            </div>
          </div>
          <p class="caps-static">
            以图搜图、按色检索、自然语言——三种方式，同一个答案。
          </p>
        </section>

        <!-- ============ 04 协作 ============ -->
        <section
          class="scene scene-4"
          data-scene="4"
        >
          <svg
            class="map"
            viewBox="0 0 1440 900"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
          >
            <g class="map-grid">
              <line
                x1="0"
                y1="180"
                x2="1440"
                y2="180"
              />
              <line
                x1="0"
                y1="360"
                x2="1440"
                y2="360"
              />
              <line
                x1="0"
                y1="540"
                x2="1440"
                y2="540"
              />
              <line
                x1="0"
                y1="720"
                x2="1440"
                y2="720"
              />
              <line
                x1="240"
                y1="0"
                x2="240"
                y2="900"
              />
              <line
                x1="480"
                y1="0"
                x2="480"
                y2="900"
              />
              <line
                x1="720"
                y1="0"
                x2="720"
                y2="900"
              />
              <line
                x1="960"
                y1="0"
                x2="960"
                y2="900"
              />
              <line
                x1="1200"
                y1="0"
                x2="1200"
                y2="900"
              />
            </g>
            <path
              class="route route-ghost"
              d="M520 300 C700 250 860 660 760 720"
            />
            <path
              class="route route-ghost"
              d="M1020 280 C1100 380 1120 460 1120 560"
            />
            <path
              class="route route-ghost"
              d="M760 720 C900 700 1040 640 1120 560"
            />
            <path
              class="route route-active"
              d="M520 300 C640 220 840 300 940 400 C1010 470 1060 520 1120 560"
            />
            <g class="map-node">
              <circle
                cx="520"
                cy="300"
                r="14"
                fill="none"
                stroke="rgba(236,230,220,.25)"
              />
              <circle
                cx="520"
                cy="300"
                r="5"
                fill="#C8FF2E"
              />
              <text
                class="map-label on"
                x="544"
                y="296"
              >
                林的工作室 · PRIVATE
              </text>
            </g>
            <g class="map-node">
              <circle
                cx="1120"
                cy="560"
                r="14"
                fill="none"
                stroke="rgba(236,230,220,.25)"
              />
              <circle
                cx="1120"
                cy="560"
                r="5"
                fill="#ECE6DC"
              />
              <text
                class="map-label"
                x="940"
                y="590"
              >
                品牌中心 · TEAM
              </text>
            </g>
            <g class="map-node">
              <circle
                cx="760"
                cy="720"
                r="14"
                fill="none"
                stroke="rgba(236,230,220,.18)"
              />
              <circle
                cx="760"
                cy="720"
                r="4"
                fill="#9A958C"
              />
              <text
                class="map-label"
                x="784"
                y="716"
              >
                公共图库 · PUBLIC
              </text>
            </g>
            <g class="map-node">
              <circle
                cx="1020"
                cy="280"
                r="14"
                fill="none"
                stroke="rgba(236,230,220,.18)"
              />
              <circle
                cx="1020"
                cy="280"
                r="4"
                fill="#9A958C"
              />
              <text
                class="map-label"
                x="1044"
                y="276"
              >
                客户提案 · ARCHIVE
              </text>
            </g>
          </svg>
          <div class="cursor-pill p1">
            林 · 正在编辑
          </div>
          <div class="cursor-pill p2">
            Zoe · 查看中
          </div>
          <div class="cursor-pill p3">
            Ming · 已加入
          </div>
          <div class="edit-lock">
            EDIT LOCK · 林
          </div>
          <div class="copy-wrap">
            <div class="container s4-copy">
              <p class="kicker">
                04 / COLLABORATION
              </p>
              <h2 class="h2">
                一个人找图，<br>一群人用图
              </h2>
              <p class="scene-line">
                私有空间、团队协作、流转审批，权限精确到每一张图。
              </p>
            </div>
          </div>
          <p class="caps-static">
            私有空间、团队协作、流转审批，权限精确到每一张图。
          </p>
        </section>

        <!-- ============ 05 生成 ============ -->
        <section
          class="scene scene-5"
          data-scene="5"
        >
          <div
            class="s5-glow"
            aria-hidden="true"
          />
          <div class="copy-wrap">
            <div class="container s5-copy">
              <p class="kicker">
                05 / GENERATION
              </p>
              <h2 class="h2">
                描述它，<br>然后拥有它
              </h2>
              <p class="scene-line">
                一句描述，生成新素材，自动入库。
              </p>
            </div>
          </div>
          <div class="prompt-card">
            <div class="prompt-label">
              PROMPT / 描述
            </div>
            <p class="prompt-text">
              <span id="promptText">黄昏下的混凝土美术馆，长焦，胶片颗粒，暖色高光</span><span
                class="cursor"
              />
            </p>
            <div class="prompt-actions">
              <span>MIMO · TEXT-TO-IMAGE</span>
              <span class="prompt-btn">GENERATE →</span>
            </div>
          </div>
          <figure class="gen-card">
            <img
              :src="homePicture(6)"
              alt="AI 生成的暖色混凝土建筑视觉素材"
              loading="lazy"
              @error="hideBrokenImage"
            >
            <figcaption class="gen-tag">
              GENERATED · 1024²
            </figcaption>
          </figure>
          <p class="caps-static">
            一句描述，生成新素材，自动入库。
          </p>
        </section>

        <!-- ============ 06 数据 ============ -->
        <section
          class="scene scene-6"
          data-scene="6"
        >
          <div
            class="s6-word"
            aria-hidden="true"
          >
            ARCHIVE
          </div>
          <div class="copy-wrap">
            <div class="container s6-inner">
              <div class="s6-left">
                <p class="kicker">
                  06 / THE ARCHIVE
                </p>
                <h2 class="h2">
                  让素材<br>自己说话
                </h2>
                <p class="scene-line">
                  所有操作可追溯，所有素材可度量。
                </p>
                <RouterLink
                  class="cta s6-cta"
                  to="/gallery"
                >
                  进入素材库 <span class="arrow">→</span>
                </RouterLink>
              </div>
              <div class="stats">
                <div class="stat">
                  <div class="stat-num">
                    <span class="assets">—</span>
                  </div>
                  <div class="stat-label">
                    视觉素材 / ASSETS
                  </div>
                </div>
                <div class="stat">
                  <div class="stat-num">
                    <span class="spaces">—</span>
                  </div>
                  <div class="stat-label">
                    协作空间 / SPACES
                  </div>
                </div>
                <div class="stat">
                  <div class="stat-num">
                    <span class="downloads">—</span>
                  </div>
                  <div class="stat-label">
                    累计下载 / DOWNLOADS
                  </div>
                </div>
                <div class="stat">
                  <div class="stat-num">
                    <span class="generated">—</span>
                  </div>
                  <div class="stat-label">
                    AI 生成 / GENERATED
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p class="caps-static">
            所有操作可追溯，所有素材可度量。
          </p>
        </section>

        <!-- ============ 电影边框与字幕 ============ -->
        <div class="bar bar-top" />
        <div class="bar bar-bottom">
          <span class="bar-title">LUMEN — CLOUD VISUAL ASSET LIBRARY</span>
          <span class="bar-right">
            <span class="bar-rec">STORY MODE</span>
            <span><span id="sceneIdx">01</span> / 06</span>
          </span>
        </div>
        <div class="caption-slot">
          <p class="caption">
            <span id="captionText" /><span class="cursor" />
          </p>
        </div>
        <div
          class="scroll-cue"
          aria-hidden="true"
        >
          <span>SCROLL</span>
          <span class="cue-line"><i /></span>
        </div>
        <div
          class="rail"
          aria-hidden="true"
        >
          <span class="rail-line" />
          <span class="rail-fill" />
          <span
            class="rail-label"
            style="top: 0%"
          >01 开场</span>
          <span
            class="rail-label"
            style="top: 20%"
          >02 入库</span>
          <span
            class="rail-label"
            style="top: 40%"
          >03 检索</span>
          <span
            class="rail-label"
            style="top: 60%"
          >04 协作</span>
          <span
            class="rail-label"
            style="top: 80%"
          >05 生成</span>
          <span
            class="rail-label"
            style="top: 100%"
          >06 数据</span>
        </div>
        <div
          class="grain"
          aria-hidden="true"
        />
      </div>
    </section>
  </div>
</template>
