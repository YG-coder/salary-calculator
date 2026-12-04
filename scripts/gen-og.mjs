// scripts/gen-og.mjs
// og-image.png 재생성 스크립트
// 실행: npm run gen:og
import sharp from 'sharp'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'

const __dir = dirname(fileURLToPath(import.meta.url))
const out   = join(__dir, '../public/og-image.png')

const W = 1200, H = 630

const svg = `
<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%"   stop-color="#0369a1"/>
      <stop offset="100%" stop-color="#0ea5e9"/>
    </linearGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="1080" cy="80"  r="220" fill="white" fill-opacity="0.05"/>
  <circle cx="150"  cy="540" r="160" fill="white" fill-opacity="0.05"/>
  <circle cx="980"  cy="500" r="100" fill="white" fill-opacity="0.07"/>
  <g font-family="Apple SD Gothic Neo,sans-serif" fill="white" text-anchor="middle">
    <text x="600" y="202" font-size="44" font-weight="700">연봉 실수령액 · 목표 연봉 역산</text>
    <text x="600" y="340" font-size="112" font-weight="900" letter-spacing="-3">연봉계산기.kr</text>
    <rect x="552" y="384" width="96" height="5" rx="2" fill-opacity="0.8"/>
    <text x="600" y="472" font-size="40" font-weight="600">시급·월급·연봉 환산 · 사업주 인건비</text>
  </g>
</svg>`

const info = await sharp(Buffer.from(svg)).png().toFile(out)
console.log(`✅ og-image.png 생성: ${info.width}×${info.height} → ${out}`)
