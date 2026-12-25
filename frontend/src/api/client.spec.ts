import { describe, it, expect, vi, afterEach } from 'vitest'
import MockAdapter from 'axios-mock-adapter'
import { http, request, ApiError, setUnauthorizedHandler, clampPageSize } from './client'
import { authApi } from './auth'
import { pictureApi } from './pictures'
import { spaceApi } from './spaces'

describe('request', () => {
  const mock = new MockAdapter(http)
  afterEach(() => {
    mock.reset()
    setUnauthorizedHandler(() => {})
  })

  it('unwraps data and keeps long ids as strings', async () => {
    mock.onGet('/demo').reply(200, {
      code: 0,
      data: { id: '1850000000000000001' },
      message: 'ok'
    })
    await expect(request({ url: '/demo' })).resolves.toEqual({ id: '1850000000000000001' })
  })

  it('throws ApiError on a non-zero business code', async () => {
    mock.onGet('/demo').reply(200, { code: 40000, data: null, message: '参数错误' })
    await expect(request({ url: '/demo' })).rejects.toMatchObject({ code: 40000, message: '参数错误' })
  })

  it('calls the unauthorized handler on 40100', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    mock.onGet('/demo').reply(200, { code: 40100, data: null, message: '未登录' })
    await expect(request({ url: '/demo' })).rejects.toBeInstanceOf(ApiError)
    expect(handler).toHaveBeenCalledOnce()
  })

  it('does not call the handler when skipAuthRedirect is set', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    mock.onGet('/demo').reply(200, { code: 40100, data: null, message: '未登录' })
    await expect(request({ url: '/demo', skipAuthRedirect: true })).rejects.toBeInstanceOf(ApiError)
    expect(handler).not.toHaveBeenCalled()
  })

  it('omits the space ID from a public gallery file upload', async () => {
    mock.onPost('/picture/upload').reply(200, {
      code: 0, data: { id: '1', name: 'public', url: '/image.png' }, message: 'ok'
    })
    const file = new File(['image'], 'public.png', { type: 'image/png' })

    await pictureApi.upload(file, { picName: 'public' })

    const form = mock.history.post[0].data as FormData
    expect(form.has('spaceId')).toBe(false)
    expect(form.get('file')).toBeInstanceOf(File)
    expect(form.get('picName')).toBe('public')
  })

  it('clamps the public page size to 20', () => {
    expect(clampPageSize(50)).toBe(20)
    expect(clampPageSize(10)).toBe(10)
  })

  it('clamps pageSize in public list requests', async () => {
    const page = { current: 1, pageSize: 20, total: 0, records: [] }
    mock.onPost('/picture/list/page/vo').reply(200, { code: 0, data: page, message: 'ok' })
    mock.onPost('/space/list/page/vo').reply(200, { code: 0, data: page, message: 'ok' })

    await pictureApi.listPage({ current: 1, pageSize: 50 })
    await spaceApi.listPage({ current: 1, pageSize: 99 })

    expect(JSON.parse(mock.history.post[0].data as string).pageSize).toBe(20)
    expect(JSON.parse(mock.history.post[1].data as string).pageSize).toBe(20)
  })

  it('normalizes real-mode page fields (string counts, size) in list APIs', async () => {
    mock.onPost('/picture/list/page/vo').reply(200, {
      code: 0,
      data: {
        current: '1',
        size: '20',
        total: '32',
        records: [{ id: '1850000000000000001', url: '/x.jpg', name: 'x' }]
      },
      message: 'ok'
    })

    const page = await pictureApi.listPage({ current: 1 })

    expect(page.current).toBe(1)
    expect(page.pageSize).toBe(20)
    expect(page.total).toBe(32)
    expect(page.records[0]?.id).toBe('1850000000000000001')
  })

  it('lets getLoginUser skip the unauthorized handler on 40100', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    mock.onGet('/user/get/login').reply(200, { code: 40100, data: null, message: '未登录' })

    await expect(authApi.getLoginUser()).rejects.toBeInstanceOf(ApiError)
    expect(handler).not.toHaveBeenCalled()
  })
})
