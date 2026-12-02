/**
 * 仅在 mock 模式下启动 MSW；生产/真实接口模式直接返回。
 * `msw/browser` 动态引入，避免真实模式把 worker 代码打进首屏。
 */
export async function startMockWorker(): Promise<void> {
  if (import.meta.env.VITE_USE_MOCK !== 'true') return
  const { setupWorker } = await import('msw/browser')
  const { handlers } = await import('./handlers')
  const worker = setupWorker(...handlers)
  await worker.start({ onUnhandledRequest: 'bypass' })
}
