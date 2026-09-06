export type DashboardOverview = {
  residents: { totalHouses: number; occupiedHouses: number } | null
  dues: { paidHouses: number; totalAmount: number; period: string } | null
  funds: { activeActivities: number; balance: number } | null
  nextAgenda: { id: string; referenceCode: string; title: string; slug: string; location: string; startAt: string; endAt: string } | null
  newAspirations: number | null
  activeAnnouncements: number | null
  recentActivity: Array<{ id: number; action: string; module: string; entityId: string | null; actorDisplayName: string | null; actorEmail: string | null; createdAt: string }>
}

export type DashboardSearchResult = {
  module: string
  entityId: string
  title: string
  subtitle: string
  path: string
  occurredAt: string
}

export type DashboardNotification = {
  id: string
  module: string
  title: string
  message: string
  path: string
  createdAt: string
}

export type DashboardLiveService = {
  overview(): Promise<DashboardOverview>
  search(query: string): Promise<DashboardSearchResult[]>
  notifications(): Promise<DashboardNotification[]>
}
