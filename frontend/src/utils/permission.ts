/** 判断空间权限列表是否包含指定权限键。 */
export function hasPermission(permissions: string[] | undefined, key: string): boolean {
  return permissions?.includes(key) ?? false
}
