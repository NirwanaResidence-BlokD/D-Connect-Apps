import type { Json } from '../../lib/database.types'

export type AuditEntry = {
  id: number
  actorUserId: string | null
  actorDisplayName: string | null
  actorEmail: string | null
  action: string
  module: string
  entityId: string | null
  beforeData: Json | null
  afterData: Json | null
  createdAt: string
}

export type AuditFilters = {
  module: string
  action: string
  search: string
  limit: number
  offset: number
}

export type TrashItem = {
  tableName: string
  module: string
  entityId: string
  label: string
  deletedAt: string
  deletedBy: string | null
  deletedByName: string | null
  deletedByEmail: string | null
}

export type AuditTrashService = {
  listAudit(filters: AuditFilters): Promise<AuditEntry[]>
  listTrash(module: string): Promise<TrashItem[]>
  restoreTrash(tableName: string, entityId: string): Promise<void>
  permanentlyDeleteTrash(tableName: string, entityId: string, confirmation: string): Promise<void>
}
