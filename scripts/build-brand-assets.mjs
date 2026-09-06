import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import sharp from 'sharp'

const root = process.cwd()
const sourceIcon = path.join(root, 'assets', 'icon_tittle.png')
const sourceLegacy = path.join(root, 'assets', 'old-logo.png')
const publicDir = path.join(root, 'public')
const brandDir = path.join(publicDir, 'brand')
const iconsDir = path.join(publicDir, 'icons')

await Promise.all([
  mkdir(brandDir, { recursive: true }),
  mkdir(iconsDir, { recursive: true }),
])

async function removeConnectedWhiteBackground(input) {
  const { data, info } = await sharp(input)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })

  const { width, height, channels } = info
  const visited = new Uint8Array(width * height)
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0

  const isBackground = (pixelIndex) => {
    const offset = pixelIndex * channels
    const red = data[offset]
    const green = data[offset + 1]
    const blue = data[offset + 2]
    const alpha = data[offset + 3]
    return alpha < 12 || (red > 238 && green > 238 && blue > 238)
  }

  const enqueue = (pixelIndex) => {
    if (visited[pixelIndex] || !isBackground(pixelIndex)) return
    visited[pixelIndex] = 1
    queue[tail] = pixelIndex
    tail += 1
  }

  for (let x = 0; x < width; x += 1) {
    enqueue(x)
    enqueue((height - 1) * width + x)
  }
  for (let y = 0; y < height; y += 1) {
    enqueue(y * width)
    enqueue(y * width + width - 1)
  }

  while (head < tail) {
    const pixelIndex = queue[head]
    head += 1
    const x = pixelIndex % width
    const y = Math.floor(pixelIndex / width)
    if (x > 0) enqueue(pixelIndex - 1)
    if (x + 1 < width) enqueue(pixelIndex + 1)
    if (y > 0) enqueue(pixelIndex - width)
    if (y + 1 < height) enqueue(pixelIndex + width)
  }

  for (let pixelIndex = 0; pixelIndex < visited.length; pixelIndex += 1) {
    if (visited[pixelIndex]) data[pixelIndex * channels + 3] = 0
  }

  return sharp(data, { raw: info })
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer()
}

const iconBuffer = await removeConnectedWhiteBackground(sourceIcon)

await sharp(iconBuffer)
  .resize({
    width: 512,
    height: 512,
    fit: 'contain',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .png({ compressionLevel: 9, palette: true })
  .toFile(path.join(brandDir, 'd-connect-icon.png'))

await sharp(iconBuffer)
  .resize({
    width: 256,
    height: 256,
    fit: 'contain',
    background: { r: 0, g: 0, b: 0, alpha: 0 },
  })
  .webp({ quality: 88, alphaQuality: 90 })
  .toFile(path.join(brandDir, 'd-connect-icon.webp'))

await sharp(sourceLegacy)
  .trim({ background: '#ffffff', threshold: 14 })
  .resize({ width: 720, withoutEnlargement: true })
  .webp({ quality: 82 })
  .toFile(path.join(brandDir, 'nirwana-legacy.webp'))

async function makeAppIcon(size, output, options = {}) {
  const { maskable = false } = options
  const inset = maskable ? Math.round(size * 0.22) : Math.round(size * 0.12)
  const icon = await sharp(iconBuffer)
    .resize({
      width: size - inset * 2,
      height: size - inset * 2,
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer()

  const radius = maskable ? 0 : Math.round(size * 0.22)
  const background = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f6fff3"/><stop offset="1" stop-color="#dff4d5"/></linearGradient></defs><rect width="${size}" height="${size}" rx="${radius}" fill="url(#g)"/></svg>`,
  )

  await sharp(background)
    .composite([{ input: icon, left: inset, top: inset }])
    .png({ compressionLevel: 9 })
    .toFile(path.join(publicDir, output))
}

await Promise.all([
  makeAppIcon(32, 'favicon-32.png'),
  makeAppIcon(48, 'favicon-48.png'),
  makeAppIcon(180, 'apple-touch-icon.png'),
  makeAppIcon(192, path.join('icons', 'pwa-192.png')),
  makeAppIcon(512, path.join('icons', 'pwa-512.png')),
  makeAppIcon(512, path.join('icons', 'pwa-maskable-512.png'), { maskable: true }),
])

console.log('Brand assets generated in public/.')
