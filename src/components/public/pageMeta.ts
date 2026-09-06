import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

export type PageMeta = {
  title: string
  description: string
  image?: string
  keywords?: string
  type?: 'website' | 'article'
  noindex?: boolean
  author?: string
  publishedTime?: string
  modifiedTime?: string
}

const SITE_NAME = 'D-Connect'
const DEFAULT_AUTHOR = 'D-Connect - Warga Blok D Nirwana Residence'
const DEFAULT_KEYWORDS = 'D-Connect, Blok D, Nirwana Residence, warga Blok D, informasi warga, agenda warga, transparansi dana, aspirasi warga'

function resolveSiteUrl() {
  const configured = String(import.meta.env.VITE_SITE_URL || '').trim().replace(/\/$/, '')
  const currentOrigin = window.location.origin.replace(/\/$/, '')
  const configuredIsLocal = /^(?:https?:\/\/)?(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(configured)
  const runtimeIsLocal = /^(?:localhost|127\.0\.0\.1)$/i.test(window.location.hostname)
  return configured && (!configuredIsLocal || runtimeIsLocal) ? configured : currentOrigin
}

function setMeta(name: string, content: string, property = false) {
  const selector = property ? `meta[property="${name}"]` : `meta[name="${name}"]`
  let element = document.head.querySelector<HTMLMetaElement>(selector)
  if (!content) {
    element?.remove()
    return
  }
  if (!element) {
    element = document.createElement('meta')
    element.setAttribute(property ? 'property' : 'name', name)
    document.head.appendChild(element)
  }
  element.content = content
}

export function applyPageMeta(meta: PageMeta, pathname: string) {
  const siteUrl = resolveSiteUrl()
  const canonicalUrl = `${siteUrl}${pathname}`
  const imageUrl = (() => {
    const source = meta.image || `${siteUrl}/brand/nirwana-hero.webp`
    try {
      return new URL(source, siteUrl).href
    } catch {
      return `${siteUrl}/brand/nirwana-hero.webp`
    }
  })()
  const imageType = /\.(?:png|jpe?g)(?:[?#]|$)/i.test(imageUrl)
    ? imageUrl.toLowerCase().includes('.png') ? 'image/png' : 'image/jpeg'
    : 'image/webp'
  const robots = meta.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1'
  document.title = meta.title
  setMeta('description', meta.description)
  setMeta('keywords', meta.keywords || DEFAULT_KEYWORDS)
  setMeta('author', meta.author || DEFAULT_AUTHOR)
  setMeta('robots', robots)
  setMeta('googlebot', robots)
  setMeta('og:title', meta.title, true)
  setMeta('og:description', meta.description, true)
  setMeta('og:type', meta.type || 'website', true)
  setMeta('og:url', canonicalUrl, true)
  setMeta('og:site_name', SITE_NAME, true)
  setMeta('og:locale', 'id_ID', true)
  setMeta('og:image', imageUrl, true)
  setMeta('og:image:alt', meta.title, true)
  setMeta('og:image:type', imageType, true)
  setMeta('og:image:width', '1200', true)
  setMeta('og:image:height', '630', true)
  setMeta('twitter:card', 'summary_large_image')
  setMeta('twitter:title', meta.title)
  setMeta('twitter:description', meta.description)
  setMeta('twitter:image', imageUrl)
  setMeta('twitter:image:alt', meta.title)
  setMeta('article:published_time', meta.type === 'article' ? meta.publishedTime || '' : '', true)
  setMeta('article:modified_time', meta.type === 'article' ? meta.modifiedTime || '' : '', true)
  setMeta('article:publisher', meta.type === 'article' ? siteUrl : '', true)

  let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.rel = 'canonical'
    document.head.appendChild(canonical)
  }
  canonical.href = canonicalUrl

  let structuredData = document.head.querySelector<HTMLScriptElement>('#dconnect-structured-data')
  if (!structuredData) {
    structuredData = document.createElement('script')
    structuredData.id = 'dconnect-structured-data'
    structuredData.type = 'application/ld+json'
    document.head.appendChild(structuredData)
  }
  structuredData.textContent = JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${siteUrl}/#organization`,
        name: SITE_NAME,
        url: siteUrl,
        logo: `${siteUrl}/brand/d-connect-icon.webp`,
        description: 'Platform komunitas digital resmi warga Blok D Nirwana Residence.',
        areaServed: { '@type': 'Place', name: 'Blok D Nirwana Residence' },
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        name: SITE_NAME,
        url: siteUrl,
        inLanguage: 'id-ID',
        publisher: { '@id': `${siteUrl}/#organization` },
      },
      {
        '@type': 'WebPage',
        '@id': `${canonicalUrl}#webpage`,
        name: meta.title,
        description: meta.description,
        url: canonicalUrl,
        isPartOf: { '@id': `${siteUrl}/#website` },
        inLanguage: 'id-ID',
        primaryImageOfPage: { '@type': 'ImageObject', url: imageUrl },
      },
    ],
  })
}

export function usePageMeta(meta: PageMeta | null) {
  const location = useLocation()
  const description = meta?.description
  const image = meta?.image
  const title = meta?.title
  const keywords = meta?.keywords
  const type = meta?.type
  const noindex = meta?.noindex
  const author = meta?.author
  const publishedTime = meta?.publishedTime
  const modifiedTime = meta?.modifiedTime

  useEffect(() => {
    if (title && description) applyPageMeta({ title, description, image, keywords, type, noindex, author, publishedTime, modifiedTime }, location.pathname)
  }, [author, description, image, keywords, location.pathname, modifiedTime, noindex, publishedTime, title, type])
}
