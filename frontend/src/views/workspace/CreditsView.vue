<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { creditsApi, type CreditOverview } from '@/api/credits'
import { useUserStore } from '@/stores/user'

const email = 'sdguyq010@gmail.com'
const user = useUserStore()
const overview = ref<CreditOverview>()
const loading = ref(true)
const loadError = ref('')
const updating = ref(false)
const confirmation = ref('')
const rechargeError = ref('')
const form = ref({ userId: '', points: 1000, reference: '' })

const states: Record<string, string> = {
  PENDING: '已冻结',
  SPENT: '已扣除',
  REFUNDED: '已退回',
  CREDITED: '已入账'
}

const contact = computed(() => {
  const account = overview.value?.userId ?? ''
  const body = `用户编号：${account}\n需要充值的积分：`
  return `mailto:${email}?subject=${encodeURIComponent('LUMEN 积分充值')}&body=${encodeURIComponent(body)}`
})

const dateTime = new Intl.DateTimeFormat('zh-CN', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'Asia/Shanghai'
})

function label(action: string): string {
  if (action === 'RECHARGE') return '人工充值'
  return overview.value?.prices.find((price) => price.action === action)?.label ?? action
}

async function load(): Promise<void> {
  loading.value = true
  loadError.value = ''
  try {
    overview.value = await creditsApi.overview()
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : '加载积分失败，请重试'
  } finally {
    loading.value = false
  }
}

async function recharge(): Promise<void> {
  if (updating.value) return
  updating.value = true
  rechargeError.value = ''
  confirmation.value = ''
  try {
    await creditsApi.recharge({
      ...form.value,
      userId: form.value.userId.trim(),
      reference: form.value.reference.trim()
    })
    confirmation.value = '充值已入账。'
    form.value.reference = ''
    await load()
  } catch (cause) {
    rechargeError.value = cause instanceof Error ? cause.message : '入账失败，请重试'
  } finally {
    updating.value = false
  }
}

onMounted(load)
</script>

<template>
  <div class="credits">
    <h1>积分与充值</h1>
    <div class="credits__summary">
      <section
        class="credits__card"
        aria-labelledby="credit-balance"
      >
        <h2 id="credit-balance">
          可用积分
        </h2>
        <p
          v-if="loading"
          role="status"
        >
          正在查询余额…
        </p>
        <p
          v-else-if="loadError"
          role="alert"
        >
          {{ loadError }}
          <button
            type="button"
            @click="load"
          >
            重试
          </button>
        </p>
        <template v-else-if="overview">
          <p
            class="credits__balance"
            data-test="balance"
          >
            {{ overview.available }} 分
          </p>
          <p>赠送 {{ overview.gift }} 分 · 购买 {{ overview.purchased }} 分</p>
          <p>每月赠送 {{ overview.monthlyGift }} 分，下次刷新 {{ dateTime.format(new Date(overview.giftExpiresAt)) }}。</p>
          <p>优先扣赠送积分，购买积分可跨月使用。</p>
        </template>
      </section>

      <section
        class="credits__card"
        aria-labelledby="credit-recharge"
      >
        <h2 id="credit-recharge">
          联系管理员充值
        </h2>
        <p class="credits__offer">
          ¥10 / 1000 积分
        </p>
        <p>邮件里请附上你的用户编号和需要充值的积分数量。管理员确认后手动入账。</p>
        <p v-if="overview">
          用户编号 <code>{{ overview.userId }}</code>
        </p>
        <a
          class="credits__contact"
          :href="contact"
        >{{ email }}</a>
      </section>
    </div>

    <section
      v-if="overview"
      class="credits__card"
      aria-labelledby="credit-prices"
    >
      <h2 id="credit-prices">
        AI 扣分标准
      </h2>
      <dl class="credits__prices">
        <div
          v-for="price in overview.prices"
          :key="price.action"
        >
          <dt>{{ price.label }}</dt>
          <dd>{{ price.points }} 分</dd>
        </div>
      </dl>
      <p>失败会退回冻结积分。存储和普通上传保留，积分不足时跳过上传自动分析。</p>
    </section>

    <section
      v-if="overview"
      class="credits__card"
      aria-labelledby="credit-history"
    >
      <h2 id="credit-history">
        最近积分明细
      </h2>
      <p v-if="!overview.history.length">
        暂无积分记录。
      </p>
      <table v-else>
        <thead>
          <tr><th>操作</th><th>状态</th><th>积分</th><th>时间</th></tr>
        </thead>
        <tbody>
          <tr
            v-for="(entry, index) in overview.history"
            :key="index"
          >
            <td>{{ label(entry.action) }}</td>
            <td>{{ states[entry.state] ?? entry.state }}</td>
            <td>{{ entry.points }}</td>
            <td>{{ dateTime.format(new Date(entry.createdAt)) }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section
      v-if="user.isAdmin"
      class="credits__card"
      aria-labelledby="credit-manual"
    >
      <h2 id="credit-manual">
        管理员手动入账
      </h2>
      <form
        class="credits__form"
        @submit.prevent="recharge"
      >
        <label>用户编号 <input
          v-model="form.userId"
          inputmode="numeric"
          pattern="[0-9]+"
          required
        ></label>
        <label>积分数量 <input
          v-model.number="form.points"
          type="number"
          min="1"
          max="100000"
          required
        ></label>
        <label>收款凭证编号 <input
          v-model="form.reference"
          maxlength="100"
          required
        ></label>
        <button
          type="submit"
          :disabled="updating"
        >
          {{ updating ? '正在入账…' : '确认入账' }}
        </button>
      </form>
      <p
        v-if="confirmation"
        role="status"
      >
        {{ confirmation }}
      </p>
      <p
        v-if="rechargeError"
        role="alert"
      >
        {{ rechargeError }}
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.credits {
  display: grid;
  gap: 20px;
  max-width: 1000px;

  h1,
  h2,
  p,
  dl,
  dd {
    margin: 0;
  }

  h1 {
    font-family: var(--font-display);
  }

  h2 {
    font-size: 16px;
  }

  p {
    color: var(--haze);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
  }

  th,
  td {
    padding: 8px;
    border-bottom: 1px solid var(--ash);
  }
}

.credits__summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
}

.credits__card {
  display: grid;
  align-content: start;
  gap: 12px;
  padding: 20px;
  border: 1px solid var(--ash);
  border-radius: 10px;
  background: var(--charcoal);
  overflow-x: auto;
}

.credits .credits__balance,
.credits .credits__offer {
  color: var(--bone);
  font-size: 26px;
  font-weight: 700;
}

.credits__contact {
  justify-self: start;
  overflow-wrap: anywhere;
  color: var(--bone);
  text-decoration: underline;
}

.credits__prices {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 20px;

  div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding-block: 6px;
    border-bottom: 1px solid var(--ash);
  }
}

.credits__form {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 12px;

  label {
    display: grid;
    gap: 6px;
  }

  button {
    padding: 6px 12px;
    color: var(--charcoal);
    background: var(--bone);
    border: 1px solid var(--bone);
    border-radius: 4px;
  }

  input {
    max-width: 100%;
    padding: 6px 8px;
    color: var(--bone);
    background: transparent;
    border: 1px solid var(--haze);
    border-radius: 4px;
  }
}

@media (max-width: 720px) {
  .credits__summary,
  .credits__prices {
    grid-template-columns: 1fr;
  }
}
</style>
