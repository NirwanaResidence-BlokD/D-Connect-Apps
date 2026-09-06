import { BrandMark } from '../../../components/brand/BrandMark'
import { PublicMediaImage } from '../../media/PublicMediaImage'
import type { PublicSiteConfiguration, PublicSiteDataService } from '../types'
import { usePublicSiteConfiguration } from '../useSettingsCms'

export function PublicBrandMark({
  configuration,
  compact = false,
  inverse = false,
}: {
  configuration: PublicSiteConfiguration
  compact?: boolean
  inverse?: boolean
}) {
  const { system } = configuration
  const logo = system.logo
    ? <PublicMediaImage alt={`Logo ${system.systemName}`} fallbackSrc="/brand/d-connect-icon.webp" height={56} loading="eager" mediaId={system.logo.id} width={56} />
    : undefined
  return <BrandMark compact={compact} inverse={inverse} logo={logo} name={system.systemName} subtitle={system.tagline} />
}

export function LivePublicBrandMark({
  compact = false,
  inverse = false,
  service,
}: {
  compact?: boolean
  inverse?: boolean
  service?: PublicSiteDataService
}) {
  const { configuration } = usePublicSiteConfiguration(service)
  return configuration
    ? <PublicBrandMark compact={compact} configuration={configuration} inverse={inverse} />
    : <BrandMark compact={compact} inverse={inverse} />
}
