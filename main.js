import { gliding } from './glidingConnector/index.js'

const REFRESH_MS = 10 * 60 * 1000
const ICAO = /^[A-Z0-9]{4}$/
const SVG = 'http://www.w3.org/2000/svg'

const $ = (id) => document.getElementById(id)
const say = (text) => { $('metar').hidden = true; $('message').hidden = false; $('message').textContent = text }

/** The configured override, otherwise the first airfield of the club with an ICAO code. */
async function findIcao (app) {
  const override = String(app.init.config?.override_airfield || '').trim().toUpperCase()
  if (ICAO.test(override)) return override
  const { airfields = [] } = await app.request('club.read')
  return airfields.find((f) => ICAO.test(f.icao || ''))?.icao || null
}

/** Runway headings in degrees from a value like "31/13" or "31". */
function parseRunways (value) {
  return String(value || '').split('/').map((n) => Number(n.trim().replace(/[LRC]$/i, '')) * 10).filter((deg) => deg > 0 && deg <= 360)
}

async function fetchMetar (icao) {
  const response = await fetch(`https://metar.vatsim.net/${icao}`)
  if (!response.ok) throw new Error(`METAR service answered ${response.status}`)
  return (await response.text()).trim()
}

/** Wind, visibility, temperature and QNH of a METAR. Anything that is not understood is left out. */
function decode (raw) {
  const result = { clouds: [] }
  raw.split(/\s+/).forEach((part) => {
    let m
    if ((m = part.match(/^(\d{2})(\d{2})(\d{2})Z$/))) {
      result.time = `${m[2]}:${m[3]} UTC`
    } else if ((m = part.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) {
      result.wind = { direction: m[1] === 'VRB' ? null : Number(m[1]), speed: Number(m[2]), gust: m[3] ? Number(m[3]) : null, unit: m[4] === 'KT' ? 'kt' : 'm/s' }
    } else if (part === 'CAVOK') {
      result.visibility = 'CAVOK'
    } else if (/^\d{4}$/.test(part) && !result.visibility) {
      result.visibility = part === '9999' ? '10 km+' : `${Number(part)} m`
    } else if ((m = part.match(/^(M?\d{2})\/(M?\d{2})$/))) {
      result.temperature = `${Number(m[1].replace('M', '-'))}\u00b0C`
    } else if ((m = part.match(/^Q(\d{4})$/))) {
      result.qnh = `${Number(m[1])} hPa`
    } else if ((m = part.match(/^A(\d{4})$/))) {
      result.qnh = `${(Number(m[1]) / 100).toFixed(2)} inHg`
    } else if ((m = part.match(/^(FEW|SCT|BKN|OVC)(\d{3})/))) {
      result.clouds.push(`${m[1]} ${Number(m[2]) * 100} ft`)
    }
  })
  return result
}

function svg (name, attributes = {}, text) {
  const element = document.createElementNS(SVG, name)
  Object.entries(attributes).forEach(([key, value]) => element.setAttribute(key, value))
  if (text !== undefined) element.textContent = text
  return element
}

/** Wind rose: compass, runway(s) and an arrow that shows where the wind comes from. */
function windRose (runways, wind) {
  const rose = svg('svg', { viewBox: '-110 -110 220 220', class: 'rose' })
  rose.append(svg('circle', { r: 90, class: 'ring' }))
  for (let deg = 0; deg < 360; deg += 30) {
    rose.append(svg('line', { y1: -90, y2: deg % 90 ? -82 : -76, transform: `rotate(${deg})`, class: 'tick' }))
  }
  ;[['N', 0, -96], ['E', 96, 4], ['S', 0, 104], ['W', -96, 4]].forEach(([label, x, y]) => {
    rose.append(svg('text', { x, y, class: 'cardinal' }, label))
  })

  if (runways.length) {
    const label = (deg) => String(Math.round(deg / 10)).padStart(2, '0')
    const strip = svg('g', { transform: `rotate(${runways[0]})` })
    strip.append(svg('line', { x1: -90, x2: 90, class: 'cross' }))
    strip.append(svg('rect', { x: -11, y: -70, width: 22, height: 140, rx: 1.5, class: 'runway' }))
    strip.append(svg('line', { y1: -32, y2: 32, class: 'centerline' }))
    // the threshold of a runway is at the end opposite to its landing direction; digits read from the approach
    const threshold = (text, flip) => {
      const end = svg('g', { transform: flip ? 'rotate(180)' : undefined })
      for (let i = 0; i < 7; i++) end.append(svg('rect', { x: -9.5 + i * 3.2, y: 57, width: 1.8, height: 10, class: 'mark' }))
      end.append(svg('text', { y: 50, class: 'digits' }, text))
      return end
    }
    strip.append(threshold(label(runways[0]), false))
    strip.append(threshold(label(runways[1] ?? ((runways[0] + 170) % 360 + 10)), true))
    rose.append(strip)
  }

  if (wind?.direction !== null && wind?.direction !== undefined && wind.speed > 0) {
    const arrow = svg('g', { transform: `rotate(${wind.direction})`, class: 'wind' })
    arrow.append(svg('line', { y1: -20, y2: 0, class: 'guide' }))
    arrow.append(svg('line', { y1: -90, y2: -34, class: 'shaft' }))
    arrow.append(svg('polygon', { points: '0,-20 -11,-44 11,-44' }))
    rose.append(arrow)
  }
  return rose
}

/** Crosswind of the runway direction that has a headwind, as "8 kt L" (wind from the left). */
function crosswind (runways, wind) {
  if (!runways.length || wind?.direction === null || wind?.direction === undefined || !wind.speed) return ''
  const rad = (deg) => (deg * Math.PI) / 180
  const [heading] = [runways[0], runways[1] ?? (runways[0] + 180) % 360]
    .sort((a, b) => Math.cos(rad(wind.direction - b)) - Math.cos(rad(wind.direction - a)))
  const side = Math.sin(rad(wind.direction - heading)) * wind.speed
  return `  ${side > 0 ? '\u2190' : '\u2192'} ${Math.round(Math.abs(side))} ${wind.unit} ${side > 0 ? 'R' : 'L'}`
}

function show (icao, raw, runways) {
  const decoded = decode(raw)
  const { wind } = decoded
  const windText = !wind ? '' : `${wind.direction === null ? 'VRB' : `${wind.direction}\u00b0`} ${wind.speed}${wind.gust ? `\u2013${wind.gust}` : ''} ${wind.unit}${crosswind(runways, wind)}`

  $('icao').textContent = icao
  $('time').textContent = decoded.time || ''
  $('rose').replaceChildren(windRose(runways, wind))
  $('windText').textContent = windText
  $('raw').textContent = raw
  $('decoded').replaceChildren(
    ...[
      ['Visibility', decoded.visibility],
      ['Clouds', decoded.clouds.join(', ')],
      ['Temperature', decoded.temperature],
      ['QNH', decoded.qnh]
    ].filter(([, value]) => value).flatMap(([label, value]) => {
      const term = document.createElement('dt')
      const description = document.createElement('dd')
      term.textContent = label
      description.textContent = value
      return [term, description]
    })
  )
  $('metar').hidden = false
  $('message').hidden = true
}

async function main () {
  let app
  try {
    app = await gliding.connect()
  } catch (err) {
    return say(err.code === 'not_framed' ? 'Open this app in GlidingApp.' : err.message)
  }

  document.documentElement.dataset.theme = app.init.theme
  app.subscribe('theme.changed', ({ theme }) => { document.documentElement.dataset.theme = theme })

  let icao
  try {
    icao = await findIcao(app)
  } catch (err) {
    return say(err.message)
  }
  if (!icao) return say('No airfield found. Fill in override_airfield in the settings of this app.')

  const runways = parseRunways(app.init.config?.airfield_orientation)
  const update = async () => {
    try {
      const raw = await fetchMetar(icao)
      if (raw) show(icao, raw, runways)
      else say(`No METAR for ${icao}`)
    } catch (err) {
      say(err.message)
    }
  }
  await update()
  setInterval(update, REFRESH_MS)
}

main()
