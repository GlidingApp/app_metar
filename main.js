import { gliding } from './glidingConnector/index.js'

const REFRESH_MS = 10 * 60 * 1000
const ICAO = /^[A-Z0-9]{4}$/

const TEXTS = {
  en: { wind: 'Wind', visibility: 'Visibility', clouds: 'Clouds', temperature: 'Temperature', qnh: 'QNH', none: 'No METAR for', noCode: 'No ICAO code found. Ask the application admin to fill in the ICAO code in the settings of this app.', clear: 'No significant cloud', cavok: 'CAVOK', variable: 'variable', gusting: 'gusting', dew: 'dew point', from: 'airfield of the day', club: 'airfield of the club', setting: 'setting of the app' },
  nl: { wind: 'Wind', visibility: 'Zicht', clouds: 'Bewolking', temperature: 'Temperatuur', qnh: 'QNH', none: 'Geen METAR voor', noCode: 'Geen ICAO-code gevonden. Vraag de app-beheerder de ICAO-code in te vullen bij de instellingen van deze app.', clear: 'Geen significante bewolking', cavok: 'CAVOK', variable: 'variabel', gusting: 'vlagen', dew: 'dauwpunt', from: 'vliegveld van de dag', club: 'vliegveld van de club', setting: 'instelling van de app' }
}

const $ = (id) => document.getElementById(id)

/**
 * The ICAO code: the airfield of the day, otherwise the airfield of the club,
 * otherwise the answer of the application admin to the question in the manifest.
 */
async function findIcao (app) {
  const { available = [], config = {}, context = {} } = app.init

  if (available.includes('day.read')) {
    try {
      const { days } = await app.request('day.read', context.date ? { date: context.date } : {})
      const day = days.find((d) => ICAO.test(d.airfield?.icao || ''))
      if (day) return { icao: day.airfield.icao, source: 'from' }
    } catch (err) {
      console.warn('day.read failed', err)
    }
  }

  if (available.includes('club.read')) {
    try {
      const { airfields } = await app.request('club.read')
      const field = airfields.find((f) => ICAO.test(f.icao || ''))
      if (field) return { icao: field.icao, source: 'club' }
    } catch (err) {
      console.warn('club.read failed', err)
    }
  }

  const fallback = String(config.icao || '').trim().toUpperCase()
  return ICAO.test(fallback) ? { icao: fallback, source: 'setting' } : null
}

/** The raw METAR of the airfield, empty if there is none. */
async function fetchMetar (icao) {
  const response = await fetch(`https://metar.vatsim.net/${icao}`)
  if (!response.ok) throw new Error(`METAR service answered ${response.status}`)
  return (await response.text()).trim()
}

/** The parts of a METAR that a pilot looks for first. Anything that is not understood is left out. */
function decode (raw, t) {
  const result = { clouds: [] }
  raw.split(/\s+/).forEach((part) => {
    let m
    if ((m = part.match(/^(\d{2})(\d{2})(\d{2})Z$/))) {
      result.time = `${m[2]}:${m[3]} UTC`
    } else if ((m = part.match(/^(VRB|\d{3})(\d{2,3})(?:G(\d{2,3}))?(KT|MPS)$/))) {
      const direction = m[1] === 'VRB' ? t.variable : `${m[1]}\u00b0`
      const unit = m[4] === 'KT' ? 'kt' : 'm/s'
      result.wind = `${direction} ${Number(m[2])} ${unit}${m[3] ? `, ${t.gusting} ${Number(m[3])} ${unit}` : ''}`
    } else if (part === 'CAVOK') {
      result.visibility = t.cavok
      result.clouds.push(t.cavok)
    } else if (/^\d{4}$/.test(part) && !result.visibility) {
      result.visibility = part === '9999' ? '10 km+' : `${Number(part)} m`
    } else if ((m = part.match(/^(M?\d{2})\/(M?\d{2})$/))) {
      const degrees = (value) => Number(value.replace('M', '-'))
      result.temperature = `${degrees(m[1])}\u00b0C, ${t.dew} ${degrees(m[2])}\u00b0C`
    } else if ((m = part.match(/^Q(\d{4})$/))) {
      result.qnh = `${Number(m[1])} hPa`
    } else if ((m = part.match(/^A(\d{4})$/))) {
      result.qnh = `${(Number(m[1]) / 100).toFixed(2)} inHg`
    } else if ((m = part.match(/^(FEW|SCT|BKN|OVC)(\d{3})/))) {
      result.clouds.push(`${m[1]} ${Number(m[2]) * 100} ft`)
    } else if (['NSC', 'NCD', 'SKC', 'CLR'].includes(part)) {
      result.clouds.push(t.clear)
    }
  })
  return result
}

function show (code, raw, t) {
  const decoded = decode(raw, t)
  $('icao').textContent = code.icao
  $('source').textContent = t[code.source]
  $('time').textContent = decoded.time || ''
  $('raw').textContent = raw
  $('decoded').replaceChildren(
    ...[
      [t.wind, decoded.wind],
      [t.visibility, decoded.visibility],
      [t.clouds, decoded.clouds.join(', ')],
      [t.temperature, decoded.temperature],
      [t.qnh, decoded.qnh]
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

function say (text) {
  $('metar').hidden = true
  $('message').hidden = false
  $('message').textContent = text
}

async function main () {
  let app
  try {
    app = await gliding.connect()
  } catch (err) {
    return say(err.code === 'not_framed' ? 'Open this app in GlidingApp.' : err.message)
  }

  const t = TEXTS[(app.init.locale || '').startsWith('nl') ? 'nl' : 'en']
  document.documentElement.dataset.theme = app.init.theme
  app.subscribe('theme.changed', ({ theme }) => { document.documentElement.dataset.theme = theme })

  const code = await findIcao(app)
  if (!code) return say(t.noCode)

  const update = async () => {
    try {
      const raw = await fetchMetar(code.icao)
      if (raw) show(code, raw, t)
      else say(`${t.none} ${code.icao}`)
    } catch (err) {
      say(err.message)
    }
  }
  await update()
  setInterval(update, REFRESH_MS)
}

main()
