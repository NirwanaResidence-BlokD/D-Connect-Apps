export type AccessProfile = {
  id: string
  email: string
  displayName: string
  isActive: boolean
  createdAt: string
  updatedAt: string
  roleIds: string[]
}

export type AccessRole = {
  id: string
  key: string
  name: string
  description: string
  isSystem: boolean
  permissionIds: string[]
  memberCount: number
}

export type AccessPermission = {
  id: string
  key: string
  description: string
}

export type AccessAdminSnapshot = {
  profiles: AccessProfile[]
  roles: AccessRole[]
  permissions: AccessPermission[]
  activeSuperadminCount: number
}

export type CreateStaffInput = {
  email: string
  displayName: string
  password: string
  roleIds: string[]
}

export type SaveRoleInput = {
  id: string | null
  key: string
  name: string
  description: string
  permissionIds: string[]
}

export type AccessAdminService = {
  loadSnapshot: () => Promise<AccessAdminSnapshot>
  createStaff: (input: CreateStaffInput) => Promise<void>
  resetStaffPassword: (userId: string, password: string) => Promise<void>
  setAccountActive: (userId: string, isActive: boolean) => Promise<void>
  setStaffRoles: (userId: string, roleIds: string[]) => Promise<void>
  saveRole: (input: SaveRoleInput) => Promise<void>
  deleteRole: (roleId: string) => Promise<void>
  changeOwnPassword: (password: string) => Promise<void>
}
