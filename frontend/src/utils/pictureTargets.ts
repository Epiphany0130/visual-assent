import { spaceApi, spaceUserApi } from '@/api/spaces'
import type { SpaceVO } from '@/api/types'

async function listPrivateSpaces(userId: string): Promise<SpaceVO[]> {
  const spaces: SpaceVO[] = []
  for (let current = 1; ; current++) {
    const page = await spaceApi.listPage({ userId, spaceType: 0, current, pageSize: 20 })
    spaces.push(...page.records.filter((space) => space.spaceType === 0))
    if (!page.records.length || page.current * page.pageSize >= page.total) return spaces
  }
}

/** /spaceUser/list/my 包含自己创建的团队，嵌套空间的 permissionList 可能为空。 */
export async function listPictureTargets(userId: string): Promise<SpaceVO[]> {
  const [personal, memberships] = await Promise.all([listPrivateSpaces(userId), spaceUserApi.listMy()])
  const targets = new Map(personal.map((space) => [space.id, space]))
  for (const { space, spaceRole } of memberships) {
    if (space?.spaceType !== 1) continue
    const canUpload = space.permissionList?.length
      ? space.permissionList.includes('picture:upload')
      : spaceRole === 'editor' || spaceRole === 'admin'
    if (canUpload) targets.set(space.id, space)
  }
  return [...targets.values()]
}
