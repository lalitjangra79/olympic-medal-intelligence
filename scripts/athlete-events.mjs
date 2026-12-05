/**
 * Loader for Kaggle's "120 years of Olympic history" dataset.
 *
 * Input : data/raw/athlete_events.csv — one row per athlete per event, with
 *         columns ID, Name, Sex, Age, Height, Weight, Team, NOC, Games,
 *         Year, Season, City, Sport, Event, Medal.
 * Output: one row per NOC per event per edition with medal counts, which is
 *         the schema stages 2 and 3 of the pipeline already understand.
 *
 * Why the collapse matters: team sports list every squad member on its own
 * row, so a 12-player basketball gold is 12 rows. Counting rows would inflate
 * the medal table; this loader keeps one medal per NOC per event, which is how
 * published medal tables count team medals.
 */

import { readFileSync } from 'node:fs'

/* ------------------------------------------------------------------ */
/* CSV parsing (RFC 4180: quotes, escaped quotes, CRLF, BOM)           */
/* ------------------------------------------------------------------ */

export function parseCsv(text) {
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  const rows = []
  let row = []
  let field = ''
  let quoted = false

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"'
          i++
        } else {
          quoted = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      quoted = true
    } else if (ch === ',') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else if (ch !== '\r') {
      field += ch
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows
}

/* ------------------------------------------------------------------ */
/* Reference dimensions the CSV does not carry                         */
/* ------------------------------------------------------------------ */

const REGION_NOCS = {
  Africa:
    'ALG ANG BEN BOT BUR BDI CMR CPV CAF CHA COM CGO COD CIV DJI EGY ERI ETH GAB GAM GHA GUI GBS KEN LES LBR LBA MAD MAW MLI MTN MRI MAR MOZ NAM NIG NGR RWA STP SEN SEY SLE SOM RSA SSD SUD SWZ TAN TOG TUN UGA ZAM ZIM VOL ZAI RHO',
  Americas:
    'ANT ARG ARU BAH BAR BIZ BER BOL BRA IVB CAN CAY CHI COL CRC CUB DMA DOM ECU ESA GRN GUA GUY HAI HON JAM MEX AHO NCA PAN PAR PER PUR SKN LCA VIN SUR TTO USA URU VEN ISV AIA MSR',
  Asia:
    'AFG BRN BAN BHU BRU CAM CHN HKG IND INA IRI IRQ JPN JOR KAZ PRK KOR KUW KGZ LAO LIB MAS MDV MGL MYA NEP OMA PAK PLE PHI QAT KSA SGP SRI SYR TPE TJK THA TLS TKM UAE UZB VIE YEM ISR',
  Europe:
    'ALB AND ARM AUT AZE BLR BEL BIH BUL CRO CYP CZE TCH DEN EST FIN FRA GEO GER GDR FRG GBR GRE HUN ISL IRL ITA KOS LAT LIE LTU LUX MLT MDA MON MNE NED MKD NOR POL POR ROU RUS URS EUN SMR SRB SCG SVK SLO ESP SWE SUI TUR UKR EUA BOH OAR AIN',
  Oceania: 'ASA AUS COK FIJ GUM KIR MHL FSM NRU NZL PLW PNG SAM SOL TGA TUV VAN ANZ',
}

const NOC_REGION = new Map()
for (const [region, codes] of Object.entries(REGION_NOCS)) {
  for (const code of codes.split(/\s+/)) NOC_REGION.set(code, region)
}

/** Host NOC per edition. Keyed by `${year}-${season}` so it survives the
 *  city-name variants Kaggle uses ("Athina", "Roma", "Moskva", ...). */
const HOSTS = {
  '1896-Summer': ['Athens', 'GRE'],
  '1900-Summer': ['Paris', 'FRA'],
  '1904-Summer': ['St. Louis', 'USA'],
  '1906-Summer': ['Athens', 'GRE'],
  '1908-Summer': ['London', 'GBR'],
  '1912-Summer': ['Stockholm', 'SWE'],
  '1920-Summer': ['Antwerp', 'BEL'],
  '1924-Summer': ['Paris', 'FRA'],
  '1924-Winter': ['Chamonix', 'FRA'],
  '1928-Summer': ['Amsterdam', 'NED'],
  '1928-Winter': ['St. Moritz', 'SUI'],
  '1932-Summer': ['Los Angeles', 'USA'],
  '1932-Winter': ['Lake Placid', 'USA'],
  '1936-Summer': ['Berlin', 'GER'],
  '1936-Winter': ['Garmisch-Partenkirchen', 'GER'],
  '1948-Summer': ['London', 'GBR'],
  '1948-Winter': ['St. Moritz', 'SUI'],
  '1952-Summer': ['Helsinki', 'FIN'],
  '1952-Winter': ['Oslo', 'NOR'],
  '1956-Summer': ['Melbourne', 'AUS'],
  '1956-Winter': ["Cortina d'Ampezzo", 'ITA'],
  '1960-Summer': ['Rome', 'ITA'],
  '1960-Winter': ['Squaw Valley', 'USA'],
  '1964-Summer': ['Tokyo', 'JPN'],
  '1964-Winter': ['Innsbruck', 'AUT'],
  '1968-Summer': ['Mexico City', 'MEX'],
  '1968-Winter': ['Grenoble', 'FRA'],
  '1972-Summer': ['Munich', 'FRG'],
  '1972-Winter': ['Sapporo', 'JPN'],
  '1976-Summer': ['Montreal', 'CAN'],
  '1976-Winter': ['Innsbruck', 'AUT'],
  '1980-Summer': ['Moscow', 'URS'],
  '1980-Winter': ['Lake Placid', 'USA'],
  '1984-Summer': ['Los Angeles', 'USA'],
  '1984-Winter': ['Sarajevo', 'YUG'],
  '1988-Summer': ['Seoul', 'KOR'],
  '1988-Winter': ['Calgary', 'CAN'],
  '1992-Summer': ['Barcelona', 'ESP'],
  '1992-Winter': ['Albertville', 'FRA'],
  '1994-Winter': ['Lillehammer', 'NOR'],
  '1996-Summer': ['Atlanta', 'USA'],
  '1998-Winter': ['Nagano', 'JPN'],
  '2000-Summer': ['Sydney', 'AUS'],
  '2002-Winter': ['Salt Lake City', 'USA'],
  '2004-Summer': ['Athens', 'GRE'],
  '2006-Winter': ['Turin', 'ITA'],
  '2008-Summer': ['Beijing', 'CHN'],
  '2010-Winter': ['Vancouver', 'CAN'],
  '2012-Summer': ['London', 'GBR'],
  '2014-Winter': ['Sochi', 'RUS'],
  '2016-Summer': ['Rio de Janeiro', 'BRA'],
  '2018-Winter': ['Pyeongchang', 'KOR'],
  '2020-Summer': ['Tokyo', 'JPN'],
  '2022-Winter': ['Beijing', 'CHN'],
  '2024-Summer': ['Paris', 'FRA'],
}

const REQUIRED = ['name', 'team', 'noc', 'year', 'season', 'city', 'sport', 'event', 'medal']
const MEDALS = { gold: 'gold', silver: 'silver', bronze: 'bronze' }

const mostFrequent = (counts) => {
  let best = ''
  let bestCount = -1
  for (const [value, count] of counts) {
    if (count > bestCount || (count === bestCount && value.localeCompare(best) < 0)) {
      best = value
      bestCount = count
    }
  }
  return best
}

const bump = (map, key) => map.set(key, (map.get(key) ?? 0) + 1)

/* ------------------------------------------------------------------ */
/* Loader                                                              */
/* ------------------------------------------------------------------ */

export function loadAthleteEvents(csvPath) {
  let text
  try {
    text = readFileSync(csvPath, 'utf8')
  } catch {
    throw new Error(
      `could not read ${csvPath}. Download Kaggle's athlete_events.csv and save it there.`,
    )
  }

  const table = parseCsv(text)
  if (table.length < 2) throw new Error(`${csvPath} is empty or has no data rows`)

  const header = table[0].map((h) => h.trim().toLowerCase())
  const missing = REQUIRED.filter((col) => !header.includes(col))
  if (missing.length > 0) {
    throw new Error(
      `${csvPath} is missing required column(s): ${missing.join(', ')}. ` +
        `Found: ${header.join(', ')}. This loader expects Kaggle's athlete_events.csv schema.`,
    )
  }

  const at = Object.fromEntries(header.map((h, i) => [h, i]))
  const cell = (row, key) => (row[at[key]] ?? '').trim()

  const issues = {
    malformed: 0,
    badYear: 0,
    badSeason: 0,
    missingNoc: 0,
    missingSport: 0,
    missingEvent: 0,
    badMedal: 0,
  }

  const medals = new Map() // dedupe key -> true
  const aggregate = new Map() // year|season|sport|noc -> medal counts
  const teamCounts = new Map() // noc -> Map(team -> rows)
  const cityCounts = new Map() // gid -> Map(city -> rows)
  const editions = new Set()
  let athleteRows = 0
  let medalRows = 0
  let dedupedRows = 0
  let rejectedRows = 0

  for (let i = 1; i < table.length; i++) {
    const row = table[i]
    if (row.length === 1 && row[0].trim() === '') continue
    athleteRows++
    if (row.length !== header.length) {
      issues.malformed++
      rejectedRows++
      continue
    }

    const medalRaw = cell(row, 'medal').toLowerCase()
    if (!medalRaw || medalRaw === 'na' || medalRaw === 'nan') continue
    const medal = MEDALS[medalRaw]
    if (!medal) {
      issues.badMedal++
      rejectedRows++
      continue
    }
    medalRows++

    const year = Number(cell(row, 'year'))
    const season = cell(row, 'season')
    const noc = cell(row, 'noc').toUpperCase()
    const sport = cell(row, 'sport')
    const event = cell(row, 'event')

    if (!Number.isInteger(year) || year < 1896 || year > 2100) {
      issues.badYear++
      rejectedRows++
      continue
    }
    if (season !== 'Summer' && season !== 'Winter') {
      issues.badSeason++
      rejectedRows++
      continue
    }
    if (!/^[A-Z]{2,4}$/.test(noc)) {
      issues.missingNoc++
      rejectedRows++
      continue
    }
    if (!sport) {
      issues.missingSport++
      rejectedRows++
      continue
    }
    if (!event) {
      issues.missingEvent++
      rejectedRows++
      continue
    }

    // One medal per NOC per event: collapses every squad member / crew row.
    const key = `${year}|${season}|${sport}|${event}|${noc}|${medal}`
    if (medals.has(key)) {
      dedupedRows++
      continue
    }
    medals.set(key, true)

    const gid = `${year}-${season}`
    editions.add(gid)

    const team = cell(row, 'team') || noc
    let teams = teamCounts.get(noc)
    if (!teams) teamCounts.set(noc, (teams = new Map()))
    bump(teams, team)

    const city = cell(row, 'city')
    if (city) {
      let cities = cityCounts.get(gid)
      if (!cities) cityCounts.set(gid, (cities = new Map()))
      bump(cities, city)
    }

    const rowKey = `${year}|${season}|${sport}|${noc}`
    let entry = aggregate.get(rowKey)
    if (!entry) {
      entry = { year, season, sport, noc, gold: 0, silver: 0, bronze: 0 }
      aggregate.set(rowKey, entry)
    }
    entry[medal] += 1
  }

  if (medalRows === 0) {
    throw new Error(
      `${csvPath} has no medal rows. Check that it is Kaggle's athlete_events.csv and that the Medal column is populated.`,
    )
  }

  const nameByNoc = new Map()
  for (const [noc, teams] of teamCounts) nameByNoc.set(noc, mostFrequent(teams) || noc)

  const rows = [...aggregate.values()]
    .map((entry) => {
      const gid = `${entry.year}-${entry.season}`
      const host = HOSTS[gid]
      const city = mostFrequent(cityCounts.get(gid) ?? new Map()) || (host ? host[0] : '')
      return {
        year: entry.year,
        season: entry.season,
        city,
        hostNoc: host ? host[1] : '',
        sport: entry.sport,
        noc: entry.noc,
        name: nameByNoc.get(entry.noc) || entry.noc,
        region: NOC_REGION.get(entry.noc) ?? 'Other',
        gold: entry.gold,
        silver: entry.silver,
        bronze: entry.bronze,
      }
    })
    .sort(
      (a, b) =>
        a.year - b.year ||
        a.season.localeCompare(b.season) ||
        a.sport.localeCompare(b.sport) ||
        a.noc.localeCompare(b.noc),
    )

  return {
    rows,
    quality: { athleteRows, medalRows, dedupedRows, rejectedRows, editions: editions.size, issues },
  }
}
