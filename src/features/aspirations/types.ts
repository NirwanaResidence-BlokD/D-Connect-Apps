export type AspirationStatus = 'new' | 'completed' | 'closed'

export type Aspiration = {
  id: string
  content: string
  attachmentMediaId: string | null
  reporterHouseNumber: string | null
  reporterName: string | null
  status: AspirationStatus
  isPublic: boolean
  officialResponse: string | null
  respondedAt: string | null
  voteScore: number
  upvotes: number
  downvotes: number
  createdAt: string
  updatedAt: string
}

export type AspirationModerationInput = {
  status: AspirationStatus
  isPublic: boolean
  officialResponse: string | null
}

export type AspirationsAdminService = {
  list(): Promise<Aspiration[]>
  moderate(id: string, input: AspirationModerationInput): Promise<void>
  softDelete(id: string): Promise<void>
}

export type PublicAspirationSort = 'latest' | 'popular'

export type PublicAspirationFilter = AspirationStatus | 'all'

export type PublicAspirationsService = {
  list(sort: PublicAspirationSort, filter: PublicAspirationFilter): Promise<Aspiration[]>
  submit(input: { content: string; houseNumber: string; anonymousToken: string; honeypot: string; attachmentFile?: File | null }): Promise<string>
  vote(input: { aspirationId: string; anonymousToken: string; vote: -1 | 1 }): Promise<number>
}
