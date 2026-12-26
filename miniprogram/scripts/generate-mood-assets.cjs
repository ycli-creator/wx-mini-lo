// Rebuild the transparent stills and loops with Node and Sharp. Optional argument: output directory.
const fs = require('node:fs/promises')
const path = require('node:path')
const sharp = require('sharp')

const artwork = path.join(__dirname, 'artwork/mood-parts.png')
const output = path.resolve(process.argv[2] || path.join(__dirname, '../assets/moods'))
const size = 320
const frameCount = 44
const frameMs = 42
const ink = '#36132f'

// Pixel rectangles in the artwork sheet. The animation itself uses a 200 × 200 stage.
const parts = {
  skin: [0, 0, 288, 288], laugh: [296, 0, 108, 79], smile: [408, 0, 99, 45],
  dash: [408, 48, 74, 20], lid: [296, 84, 114, 50], yawn: [416, 84, 61, 78],
  sadEye: [296, 144, 116, 101], pout: [418, 168, 81, 39],
}

function part(name, x, y, width, height) {
  const [, , w, h] = parts[name]
  return `<use xlink:href="#${name}" transform="translate(${x - width / 2} ${y - height / 2}) scale(${width / w} ${height / h})"/>`
}

function ease(start, end, time) {
  const t = Math.max(0, Math.min(1, (time - start) / (end - start)))
  return t * t * (3 - 2 * t)
}

function beat(time, start, peak, end) {
  return ease(start, peak, time) * (1 - ease(peak, end, time))
}

function cheeks(x, y, width, height, opacity) {
  return `<g fill="#fa655a" opacity="${opacity}">
    <ellipse cx="${x}" cy="${y}" rx="${width}" ry="${height}"/>
    <ellipse cx="${200 - x}" cy="${y}" rx="${width}" ry="${height}"/>
  </g>`
}

function starGlint(scale, angle) {
  return `<g transform="rotate(${angle}) scale(${scale})" fill="#fff6d9">
    <path d="M0 -10.4 Q1.9 -2.2 9.3 0 Q2.2 2.1 0 10.2 Q-2 2.3 -9.4 0 Q-2 -2.2 0 -10.4Z"/>
    <circle cx="-9.2" cy="-9" r="1.6"/><circle cx="8.3" cy="8.4" r="1.2"/>
  </g>`
}

function eye(x, y, { open = 1, scale = 1, gaze = 0, lashes = 0, glint = '' } = {}) {
  const lid = 1 - ease(0.12, 0.38, open)
  const lashArt = lashes ? `<g transform="scale(${lashes} 1) translate(0 ${8 * (1 - open)})" fill="none" stroke="${ink}" stroke-width="2.5" stroke-linecap="round">
    <path d="M13 -12 Q18 -15 19 -19.5 M16 -7.6 Q21 -9 24 -13.4"/>
  </g>` : ''
  return `<g transform="translate(${x} ${y}) scale(${scale})">
    ${lashArt}
    <g transform="scale(1 ${Math.max(0.05, open)})" opacity="${1 - lid}">
      <ellipse rx="19.5" ry="20" fill="#fffbf4"/>
      <g clip-path="url(#eye-edge)"><g transform="translate(${gaze} -0.6)">
        <ellipse rx="15.8" ry="16.5" fill="url(#iris)"/>${glint}
      </g></g>
    </g>
    <path d="M-15.8 2 Q-1 -6.5 15.8 1" fill="none" stroke="${ink}" stroke-width="4.2" stroke-linecap="round" opacity="${lid}"/>
  </g>`
}

function ecstatic(t) {
  const lift = beat(t, 0.06, 0.31, 0.65) + 0.38 * beat(t, 0.65, 0.77, 0.93)
  const tuck = beat(t, 0, 0.09, 0.23)
  const leftTwinkle = beat(t, 0.08, 0.32, 0.66)
  const rightTwinkle = beat(t, 0.15, 0.40, 0.73)
  const heart = beat(t, 0.18, 0.39, 0.83)
  const rise = ease(0.18, 0.83, t)
  const eyeScale = 1.04 + 0.10 * lift - 0.025 * tuck
  return `<g transform="translate(0 ${1.6 * tuck - 3.5 * lift})">
    ${cheeks(44, 105 - 2 * lift, 12.8, 7.4, 0.95)}
    ${eye(65, 79, { scale: eyeScale, glint: starGlint(0.84 + 0.37 * leftTwinkle, -12 + 32 * leftTwinkle) })}
    ${eye(135, 79, { scale: eyeScale, glint: starGlint(0.92 + 0.30 * rightTwinkle, 8 - 32 * rightTwinkle) })}
    ${part('laugh', 100, 110.5 + 1.8 * lift, 36 + 6 * lift, 25 + 6 * lift - 3 * tuck)}
  </g>
  <g transform="translate(${30 - 13 * rise} ${153 - 24 * rise}) rotate(${-20 + 9 * rise}) scale(${0.67 + 0.55 * heart})" opacity="${heart}">
    <path d="M0 7.8 C-2.2 4.8 -9 1.1 -8.1 -4.2 C-7.4 -9.2 -1.8 -9.5 0 -5.1 C3.4 -9.3 8.9 -7.7 8.3 -2.5 C8 1.7 3.1 5.2 0 7.8Z" fill="#da315f"/>
  </g>`
}

function happy(t) {
  const wink = ease(0.14, 0.28, t) * (1 - ease(0.41, 0.57, t))
  const smile = beat(t, 0.07, 0.36, 0.72)
  const glint = '<ellipse cx="-4.7" cy="-6.2" rx="3.2" ry="3.8" fill="#fff9f4"/>'
  return `<g transform="rotate(${-4 * smile} 100 103) translate(0 ${-1.6 * smile})">
    ${cheeks(44.5, 109 - 3 * smile, 13.8, 5.4 + smile, 0.88)}
    ${eye(66, 85, { scale: 0.99, lashes: -1, gaze: 0.9 * smile, glint })}
    ${eye(134, 85 + 1.2 * wink, { scale: 0.99, open: 1 - wink, lashes: 1, glint })}
    ${part('smile', 100, 112, 28 + 6 * smile, 14.5 + 1.8 * smile)}
  </g>`
}

function calm(t) {
  const look = -ease(0.08, 0.22, t) + 2 * ease(0.39, 0.56, t) - ease(0.70, 0.84, t)
  const blink = beat(t, 0.80, 0.85, 0.92)
  const options = { open: 1 - blink, scale: 0.98, gaze: 4.5 * look }
  return `<g transform="translate(${1.6 * look} 0)">
    ${eye(66, 81, options)}${eye(134, 81, options)}
    ${part('dash', 100 + 0.7 * look, 111, 26, 5.3)}
  </g>`
}

function sleepMark(phase) {
  const alpha = ease(0, 0.22, phase) * (1 - ease(0.72, 1, phase))
  return `<g transform="translate(${37 - 21 * phase} ${59 - 35 * phase}) rotate(${-15 + 9 * phase}) scale(${0.8 + 1.12 * phase})" opacity="${alpha}">
    <path d="M-4 -3.6 H4 L-3.6 3.9 H4.5" fill="none" stroke="#483348" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>`
}

function tired(t) {
  const yawn = ease(0.07, 0.38, t) * (1 - ease(0.49, 0.84, t))
  const nod = beat(t, 0.28, 0.61, 0.94)
  return `<g transform="rotate(${3.4 * nod} 100 102) translate(0 ${3.5 * nod})">
    ${part('lid', 67, 89 + 2 * nod, 37, 13 - yawn)}
    ${part('lid', 133, 89 + 2 * nod, 37, 13 - yawn)}
    ${part('yawn', 100, 113 + 3.5 * yawn, 16.5 + 5.5 * yawn, 14 + 17 * yawn)}
  </g>
  ${sleepMark((t + 0.09) % 1)}${sleepMark((t + 0.57) % 1)}`
}

function teardrop(x, y, scale, stretch, opacity) {
  return `<g transform="translate(${x} ${y}) scale(${scale} ${scale * stretch})" opacity="${opacity}">
    <path d="M0 -1 C-1.3 3 -6.1 8 -6.1 11.5 C-6.1 19.5 6.8 19.3 6.8 11.5 C6.8 7.9 2.3 2 0 -1Z" fill="url(#water)"/>
    <ellipse cx="-2.3" cy="10.8" rx="1.45" ry="2.2" fill="#eafffc"/>
  </g>`
}

function down(t) {
  const sigh = beat(t, 0.08, 0.46, 0.90)
  const quiver = Math.sin(4 * Math.PI * ease(0.14, 0.49, t)) * beat(t, 0.12, 0.29, 0.53)
  const fall = Math.max(0, Math.min(1, (t - 0.24) / 0.44)) ** 2
  const refill = ease(0.68, 0.94, t)
  return `<g transform="rotate(${-2.8 * sigh} 100 106) translate(0 ${2.3 * sigh})">
    ${part('sadEye', 65, 88 + sigh, 41, 35 - 2 * sigh)}
    <g transform="translate(200 0) scale(-1 1)">${part('sadEye', 65, 88 + sigh, 41, 35 - 2 * sigh)}</g>
    ${part('pout', 100 + 1.4 * quiver, 117 + sigh, 25 + 1.5 * quiver, 12.5 + sigh)}
    ${teardrop(147 + fall * 1.9, 99.5 + 52 * fall, 0.97 + 0.16 * ease(0, 0.22, t), 1 + 0.35 * fall, 1 - ease(0.49, 0.68, t))}
    ${teardrop(147, 99.5, 0.97 * refill, 1, refill)}
  </g>`
}

async function makeDefinitions() {
  const images = await Promise.all(Object.entries(parts).map(async ([name, [left, top, width, height]]) => {
    const png = await sharp(artwork).extract({ left, top, width, height }).png().toBuffer()
    return `<image id="${name}" width="${width}" height="${height}" xlink:href="data:image/png;base64,${png.toString('base64')}"/>`
  }))
  return `<defs>${images.join('')}
    <radialGradient id="iris" cx="0.30" cy="0.22" r="0.95"><stop stop-color="#522044"/><stop offset="1" stop-color="#28142f"/></radialGradient>
    <linearGradient id="water" x2="0.7" y2="1"><stop stop-color="#a1f6e9"/><stop offset="1" stop-color="#4cbbcd"/></linearGradient>
    <clipPath id="eye-edge"><ellipse rx="18.9" ry="19.4"/></clipPath>
  </defs>`
}

async function buildMood(name, draw, definitions) {
  const frames = []
  for (let frame = 0; frame < frameCount; frame++) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${size}" height="${size}" viewBox="0 0 200 200">
      ${definitions}${part('skin', 100, 100, 180, 180)}${draw(frame / frameCount)}
    </svg>`
    const pixels = await sharp(Buffer.from(svg), { density: 144 }).resize(size, size).ensureAlpha().raw().toBuffer()
    frames.push(pixels)
  }

  const raw = { width: size, height: size, channels: 4 }
  await sharp(frames[0], { raw }).resize(176, 176).webp({ quality: 88 }).toFile(path.join(output, `${name}-static.webp`))
  const filmstrip = { ...raw, height: size * frameCount, pageHeight: size }
  await sharp(Buffer.concat(frames), { raw: filmstrip }).webp({
    quality: 75, alphaQuality: 90, effort: 5, minSize: true, mixed: true, loop: 0, delay: Array(frameCount).fill(frameMs),
  }).toFile(path.join(output, `${name}-anim.webp`))
}

async function main() {
  await fs.mkdir(output, { recursive: true })
  const definitions = await makeDefinitions()
  for (const [name, draw] of Object.entries({ ecstatic, happy, calm, tired, down })) {
    await buildMood(name, draw, definitions)
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1 })
