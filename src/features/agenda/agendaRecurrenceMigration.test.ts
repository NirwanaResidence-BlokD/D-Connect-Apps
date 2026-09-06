import { describe, expect, it } from 'vitest'
import migrationSql from '../../../supabase/migrations/20260810001300_anonymous_media_hardening.sql?raw'

describe('agenda recurrence migration contract', () => {
  it('expands weekly and monthly schedules into at most 52 child agendas', () => {
    expect(migrationSql).toMatch(/frequency not in \('weekly', 'monthly'\)/)
    expect(migrationSql).toMatch(/occurrence_sequence >= 52/)
    expect(migrationSql).toMatch(/make_interval\(weeks => recurrence_interval\)/)
    expect(migrationSql).toMatch(/make_interval\(months => recurrence_interval\)/)
  })

  it('creates concrete child rows without recursively copying recurrence configuration', () => {
    expect(migrationSql).toMatch(/recurrence_config,\s+recurrence_parent_id,\s+recurrence_sequence,/)
    expect(migrationSql).toMatch(/occurrence_end,\s+null,\s+new\.id,\s+occurrence_sequence,/)
    expect(migrationSql).toMatch(/after insert or update of recurrence_config on public\.agendas/)
    expect(migrationSql).toMatch(/Jadwal seri yang sudah dibuat tidak dapat diubah/)
  })
})
