const PUBLIC_ROUTES = [
  '/',
  '/transparansi-dana',
  '/agenda',
  '/agenda/arsip',
  '/aspirasi',
  '/pengumuman',
  '/pengumuman/arsip',
  '/galeri',
  '/tentang',
  '/system-information',
  '/kebijakan-privasi',
  '/ketentuan-penggunaan',
]

function escapeXml(value: string) {
  return value.replace(/[&<>'"]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&apos;', '"': '&quot;' })[character] ?? character)
}

export default (request: Request) => {
  const origin = new URL(request.url).origin
  const urls = PUBLIC_ROUTES.map((route) => `  <url><loc>${escapeXml(`${origin}${route}`)}</loc><changefreq>${route === '/' ? 'weekly' : 'daily'}</changefreq><priority>${route === '/' ? '1.0' : '0.7'}</priority></url>`).join('\n')
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
  return new Response(body, {
    headers: {
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
      'Content-Type': 'application/xml; charset=UTF-8',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
