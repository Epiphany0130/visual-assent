import type { RouteRecordRaw } from 'vue-router'

declare module 'vue-router' {
  interface RouteMeta {
    requiresAuth?: boolean
    requiresAdmin?: boolean
    immersive?: boolean
    title?: string
  }
}

/**
 * 路由表。`isMock` 只影响图片详情：
 * 真实后端的 `GET /picture/get/vo` 与日志接口都要求会话，未登录会返回
 * 40100 并被全局处理器带去登录页，所以真接口模式必须先登录；mock 演示
 * 保持详情公开，访客可以直接从图库点进详情。图库始终公开。
 */
export function createRoutes(isMock = import.meta.env.VITE_USE_MOCK === 'true'): RouteRecordRaw[] {
  return [
    {
      path: '/',
      component: () => import('@/layouts/PublicLayout.vue'),
      children: [
        {
          path: '',
          name: 'home',
          component: () => import('@/views/public/HomeView.vue'),
          meta: { immersive: true, title: 'LUMEN' }
        },
        {
          path: 'gallery',
          name: 'gallery',
          component: () => import('@/views/public/GalleryView.vue'),
          meta: { title: '图库' }
        },
        {
          path: 'curation',
          name: 'curation',
          component: () => import('@/views/public/CurationView.vue'),
          meta: { title: '策展台' }
        },
        {
          path: 'p/:id',
          name: 'picture',
          component: () => import('@/views/public/PictureDetailView.vue'),
          meta: { requiresAuth: !isMock, title: '图片详情' }
        },
        {
          // 协作房间只做实时预览，始终要求登录；空间/权限在页面进入前校验。
          path: 'p/:id/room',
          name: 'collab-room',
          component: () => import('@/views/workspace/CollabRoomView.vue'),
          meta: { requiresAuth: true, title: '协作房间' }
        },
        {
          path: 'login',
          name: 'login',
          component: () => import('@/views/public/LoginView.vue'),
          meta: { title: '登录' }
        },
        {
          path: 'register',
          name: 'register',
          component: () => import('@/views/public/RegisterView.vue'),
          meta: { title: '注册' }
        }
      ]
    },
    {
      path: '/spaces',
      component: () => import('@/layouts/WorkspaceLayout.vue'),
      children: [
        {
          path: '',
          name: 'spaces',
          component: () => import('@/views/workspace/SpacesView.vue'),
          meta: { requiresAuth: true, title: '我的空间' }
        },
        {
          path: 'boards/:id?',
          name: 'curation-boards',
          component: () => import('@/views/public/CurationView.vue'),
          meta: { requiresAuth: true, title: '我的看板' }
        },
        {
          path: ':id',
          name: 'space-detail',
          component: () => import('@/views/workspace/SpaceDetailView.vue'),
          meta: { requiresAuth: true, title: '空间详情' }
        }
      ]
    },
    {
      path: '/credits',
      component: () => import('@/layouts/WorkspaceLayout.vue'),
      children: [
        {
          path: '',
          name: 'credits',
          component: () => import('@/views/workspace/CreditsView.vue'),
          meta: { requiresAuth: true, title: '积分与充值' }
        }
      ]
    },
    {
      path: '/ai',
      component: () => import('@/layouts/WorkspaceLayout.vue'),
      children: [
        {
          path: '',
          name: 'ai',
          component: () => import('@/views/workspace/AiGenerateView.vue'),
          meta: { requiresAuth: true, title: 'AI 生图' }
        }
      ]
    },
    {
      // 管理后台六个板块共享 AdminLayout；每个页面都按需加载，避免拖大首屏。
      path: '/admin',
      name: 'admin',
      component: () => import('@/layouts/AdminLayout.vue'),
      meta: { requiresAdmin: true, title: '后台' },
      redirect: { name: 'admin-users' },
      children: [
        {
          path: 'users',
          name: 'admin-users',
          component: () => import('@/views/admin/AdminUsersView.vue'),
          meta: { requiresAdmin: true, title: '用户管理' }
        },
        {
          path: 'pictures',
          name: 'admin-pictures',
          component: () => import('@/views/admin/AdminPicturesView.vue'),
          meta: { requiresAdmin: true, title: '图片管理' }
        },
        {
          path: 'spaces',
          name: 'admin-spaces',
          component: () => import('@/views/admin/AdminSpacesView.vue'),
          meta: { requiresAdmin: true, title: '空间管理' }
        },
        {
          path: 'transfers',
          name: 'admin-transfers',
          component: () => import('@/views/admin/AdminTransfersView.vue'),
          meta: { requiresAdmin: true, title: '流转审批' }
        },
        {
          path: 'logs',
          name: 'admin-logs',
          component: () => import('@/views/admin/AdminLogsView.vue'),
          meta: { requiresAdmin: true, title: '操作日志' }
        },
        {
          path: 'ai-logs',
          name: 'admin-ai-logs',
          component: () => import('@/views/admin/AdminAiLogsView.vue'),
          meta: { requiresAdmin: true, title: '生图日志' }
        },
        {
          path: 'analyze',
          name: 'admin-analyze',
          component: () => import('@/views/admin/AdminAnalyzeView.vue'),
          meta: { requiresAdmin: true, title: '全站分析' }
        }
      ]
    },
    {
      path: '/403',
      name: 'forbidden',
      component: () => import('@/views/public/ForbiddenView.vue'),
      meta: { title: '无权访问' }
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/public/NotFoundView.vue'),
      meta: { title: '页面不存在' }
    }
  ]
}

export const routes: RouteRecordRaw[] = createRoutes()
