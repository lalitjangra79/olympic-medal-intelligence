/**
 * Olympic medal analytics — data pipeline.
 *
 * Source selection:
 *   data/raw/athlete_events.csv present  -> real Kaggle athlete rows
 *   otherwise                            -> seeded model (offline fallback)
 * Force either path with --source=real or --source=model.
 *
 * Stage 0  load     : parses and validates athlete_events.csv, collapses
 *                     team-sport athlete rows to one medal per NOC per event,
 *                     and writes the normalised table.
 * Stage 2  clean    : validates the normalised CSV (types, ranges,
 *                     duplicates, impossible medal counts).
 * Stage 3  aggregate: produces the two payloads the dashboard reads.
 *
 * Run:  npm run data        (auto-detects the real file)
 *       npm run data:real   (requires data/raw/athlete_events.csv)
 *       npm run data:model  (regenerates the modelled sample)
 */

import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadAthleteEvents, parseCsv } from './athlete-events.mjs'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const RAW_DIR = join(ROOT, 'data', 'raw')
const OUT_DIR = join(ROOT, 'src', 'data')
const RAW_FILE = join(RAW_DIR, 'olympic_medals_raw.csv')

/* ------------------------------------------------------------------ */
/* Games                                                               */
/* ------------------------------------------------------------------ */

const GAMES = [
  [1896, 'Summer', 'Athens', 'GRE'],
  [1900, 'Summer', 'Paris', 'FRA'],
  [1904, 'Summer', 'St. Louis', 'USA'],
  [1908, 'Summer', 'London', 'GBR'],
  [1912, 'Summer', 'Stockholm', 'SWE'],
  [1920, 'Summer', 'Antwerp', 'BEL'],
  [1924, 'Summer', 'Paris', 'FRA'],
  [1928, 'Summer', 'Amsterdam', 'NED'],
  [1932, 'Summer', 'Los Angeles', 'USA'],
  [1936, 'Summer', 'Berlin', 'GER'],
  [1948, 'Summer', 'London', 'GBR'],
  [1952, 'Summer', 'Helsinki', 'FIN'],
  [1956, 'Summer', 'Melbourne', 'AUS'],
  [1960, 'Summer', 'Rome', 'ITA'],
  [1964, 'Summer', 'Tokyo', 'JPN'],
  [1968, 'Summer', 'Mexico City', 'MEX'],
  [1972, 'Summer', 'Munich', 'GER'],
  [1976, 'Summer', 'Montreal', 'CAN'],
  [1980, 'Summer', 'Moscow', 'RUS'],
  [1984, 'Summer', 'Los Angeles', 'USA'],
  [1988, 'Summer', 'Seoul', 'KOR'],
  [1992, 'Summer', 'Barcelona', 'ESP'],
  [1996, 'Summer', 'Atlanta', 'USA'],
  [2000, 'Summer', 'Sydney', 'AUS'],
  [2004, 'Summer', 'Athens', 'GRE'],
  [2008, 'Summer', 'Beijing', 'CHN'],
  [2012, 'Summer', 'London', 'GBR'],
  [2016, 'Summer', 'Rio de Janeiro', 'BRA'],
  [2020, 'Summer', 'Tokyo', 'JPN'],
  [2024, 'Summer', 'Paris', 'FRA'],
  [1924, 'Winter', 'Chamonix', 'FRA'],
  [1928, 'Winter', 'St. Moritz', 'SUI'],
  [1932, 'Winter', 'Lake Placid', 'USA'],
  [1936, 'Winter', 'Garmisch-Partenkirchen', 'GER'],
  [1948, 'Winter', 'St. Moritz', 'SUI'],
  [1952, 'Winter', 'Oslo', 'NOR'],
  [1956, 'Winter', 'Cortina d\u2019Ampezzo', 'ITA'],
  [1960, 'Winter', 'Squaw Valley', 'USA'],
  [1964, 'Winter', 'Innsbruck', 'AUT'],
  [1968, 'Winter', 'Grenoble', 'FRA'],
  [1972, 'Winter', 'Sapporo', 'JPN'],
  [1976, 'Winter', 'Innsbruck', 'AUT'],
  [1980, 'Winter', 'Lake Placid', 'USA'],
  [1984, 'Winter', 'Sarajevo', 'BIH'],
  [1988, 'Winter', 'Calgary', 'CAN'],
  [1992, 'Winter', 'Albertville', 'FRA'],
  [1994, 'Winter', 'Lillehammer', 'NOR'],
  [1998, 'Winter', 'Nagano', 'JPN'],
  [2002, 'Winter', 'Salt Lake City', 'USA'],
  [2006, 'Winter', 'Turin', 'ITA'],
  [2010, 'Winter', 'Vancouver', 'CAN'],
  [2014, 'Winter', 'Sochi', 'RUS'],
  [2018, 'Winter', 'Pyeongchang', 'KOR'],
  [2022, 'Winter', 'Beijing', 'CHN'],
].map(([year, season, city, hostNoc], i) => ({
  id: `${year}-${season}`,
  year,
  season,
  city,
  hostNoc,
  index: i,
}))

/* ------------------------------------------------------------------ */
/* Sports: base number of medal events in the modern era               */
/* ------------------------------------------------------------------ */

const SPORTS = [
  ['Athletics', 'Summer', 48, 1896],
  ['Swimming', 'Summer', 37, 1896],
  ['Gymnastics', 'Summer', 20, 1896],
  ['Rowing', 'Summer', 14, 1900],
  ['Cycling', 'Summer', 22, 1896],
  ['Fencing', 'Summer', 12, 1896],
  ['Wrestling', 'Summer', 18, 1896],
  ['Boxing', 'Summer', 13, 1904],
  ['Weightlifting', 'Summer', 10, 1896],
  ['Judo', 'Summer', 15, 1964],
  ['Sailing', 'Summer', 10, 1900],
  ['Canoeing', 'Summer', 16, 1936],
  ['Equestrian', 'Summer', 6, 1900],
  ['Shooting', 'Summer', 15, 1896],
  ['Archery', 'Summer', 5, 1900],
  ['Tennis', 'Summer', 5, 1896],
  ['Football', 'Summer', 2, 1900],
  ['Basketball', 'Summer', 2, 1936],
  ['Volleyball', 'Summer', 4, 1964],
  ['Handball', 'Summer', 2, 1972],
  ['Hockey', 'Summer', 2, 1908],
  ['Water Polo', 'Summer', 2, 1900],
  ['Diving', 'Summer', 8, 1904],
  ['Artistic Swimming', 'Summer', 2, 1984],
  ['Taekwondo', 'Summer', 8, 2000],
  ['Badminton', 'Summer', 5, 1992],
  ['Table Tennis', 'Summer', 5, 1988],
  ['Triathlon', 'Summer', 3, 2000],
  ['Modern Pentathlon', 'Summer', 2, 1912],
  ['Golf', 'Summer', 2, 2016],
  ['Rugby Sevens', 'Summer', 2, 2016],
  ['Skateboarding', 'Summer', 4, 2020],
  ['Sport Climbing', 'Summer', 4, 2020],
  ['Surfing', 'Summer', 2, 2020],
  ['Breaking', 'Summer', 2, 2024, 2024],
  ['Alpine Skiing', 'Winter', 11, 1936],
  ['Cross-Country Skiing', 'Winter', 12, 1924],
  ['Biathlon', 'Winter', 11, 1960],
  ['Figure Skating', 'Winter', 5, 1924],
  ['Speed Skating', 'Winter', 14, 1924],
  ['Short Track', 'Winter', 9, 1992],
  ['Ice Hockey', 'Winter', 2, 1924],
  ['Ski Jumping', 'Winter', 3, 1924],
  ['Nordic Combined', 'Winter', 3, 1924],
  ['Bobsleigh', 'Winter', 4, 1924],
  ['Luge', 'Winter', 4, 1964],
  ['Skeleton', 'Winter', 2, 1928],
  ['Snowboarding', 'Winter', 11, 1998],
  ['Freestyle Skiing', 'Winter', 13, 1992],
  ['Curling', 'Winter', 3, 1924],
].map(([name, season, base, from, until]) => ({
  name,
  season,
  base,
  from,
  until: until ?? 2100,
}))

/* ------------------------------------------------------------------ */
/* Nations: base strength + signature sports + era modifiers           */
/* ------------------------------------------------------------------ */

const N = (noc, name, region, start, base, sig = [], extra = {}) => ({
  noc,
  name,
  region,
  start,
  base,
  sig,
  aff: extra.aff ?? {},
  ramp: extra.ramp ?? null,
  decline: extra.decline ?? null,
  winter: extra.winter ?? 1,
  summer: extra.summer ?? 1,
})

const WINTER_SIGS = new Set(SPORTS.filter((s) => s.season === 'Winter').map((s) => s.name))
const hasWinterProgramme = (c) => c.sig.some((s) => WINTER_SIGS.has(s))

const COUNTRIES = [
  // Americas
  N('USA', 'United States', 'Americas', 1896, 1.55, ['Athletics', 'Swimming', 'Basketball', 'Tennis', 'Gymnastics', 'Wrestling', 'Rowing', 'Boxing', 'Golf', 'Surfing', 'Skateboarding', 'Alpine Skiing', 'Freestyle Skiing', 'Snowboarding', 'Figure Skating', 'Speed Skating', 'Short Track', 'Ice Hockey', 'Bobsleigh', 'Skeleton'], { winter: 0.6 }),
  N('CAN', 'Canada', 'Americas', 1900, 0.58, ['Ice Hockey', 'Swimming', 'Rowing', 'Athletics', 'Canoeing', 'Curling', 'Freestyle Skiing', 'Short Track', 'Snowboarding', 'Sailing'], { winter: 1.6 }),
  N('BRA', 'Brazil', 'Americas', 1920, 0.44, ['Football', 'Volleyball', 'Judo', 'Sailing', 'Swimming', 'Athletics', 'Basketball', 'Gymnastics', 'Skateboarding', 'Canoeing'], { summer: 1.08 }),
  N('CUB', 'Cuba', 'Americas', 1900, 0.42, ['Boxing', 'Athletics', 'Wrestling', 'Judo', 'Volleyball', 'Weightlifting', 'Shooting'], { decline: { from: 1992, to: 2000, factor: 0.55 } }),
  N('JAM', 'Jamaica', 'Americas', 1948, 0.26, ['Athletics', 'Cycling', 'Bobsleigh']),
  N('MEX', 'Mexico', 'Americas', 1900, 0.21, ['Athletics', 'Boxing', 'Football', 'Diving', 'Taekwondo', 'Weightlifting']),
  N('ARG', 'Argentina', 'Americas', 1900, 0.23, ['Football', 'Basketball', 'Hockey', 'Sailing', 'Tennis', 'Rowing', 'Volleyball', 'Judo', 'Rugby Sevens']),
  N('COL', 'Colombia', 'Americas', 1936, 0.17, ['Athletics', 'Weightlifting', 'Cycling', 'Boxing', 'Judo', 'Skateboarding']),
  N('VEN', 'Venezuela', 'Americas', 1948, 0.13, ['Boxing', 'Athletics', 'Weightlifting', 'Fencing']),
  N('CHI', 'Chile', 'Americas', 1896, 0.11, ['Athletics', 'Tennis', 'Football', 'Sailing', 'Shooting', 'Rowing']),
  N('DOM', 'Dominican Republic', 'Americas', 1964, 0.1, ['Athletics', 'Boxing', 'Taekwondo', 'Weightlifting']),
  N('PUR', 'Puerto Rico', 'Americas', 1948, 0.09, ['Athletics', 'Boxing', 'Wrestling', 'Tennis']),
  N('BAH', 'Bahamas', 'Americas', 1952, 0.09, ['Athletics', 'Sailing']),
  N('TTO', 'Trinidad and Tobago', 'Americas', 1948, 0.09, ['Athletics', 'Cycling', 'Swimming']),
  N('URU', 'Uruguay', 'Americas', 1924, 0.09, ['Football', 'Rowing', 'Cycling', 'Sailing']),
  N('ECU', 'Ecuador', 'Americas', 1924, 0.08, ['Athletics', 'Weightlifting', 'Cycling', 'Judo']),
  N('PER', 'Peru', 'Americas', 1936, 0.07, ['Shooting', 'Athletics', 'Sailing', 'Volleyball']),
  N('GRN', 'Grenada', 'Americas', 1984, 0.05, ['Athletics']),
  N('PAN', 'Panama', 'Americas', 1928, 0.05, ['Athletics', 'Boxing']),
  N('CRC', 'Costa Rica', 'Americas', 1936, 0.04, ['Swimming', 'Athletics', 'Football']),
  N('GUA', 'Guatemala', 'Americas', 1952, 0.04, ['Athletics', 'Shooting', 'Badminton']),
  N('PAR', 'Paraguay', 'Americas', 1968, 0.03, ['Football', 'Athletics', 'Judo']),

  // Europe
  N('RUS', 'Russia / USSR', 'Europe', 1952, 0.95, ['Gymnastics', 'Wrestling', 'Weightlifting', 'Athletics', 'Swimming', 'Fencing', 'Boxing', 'Canoeing', 'Figure Skating', 'Cross-Country Skiing', 'Biathlon'], { decline: { from: 1992, to: 2002, factor: 0.72 } }),
  N('GER', 'Germany', 'Europe', 1896, 0.9, ['Rowing', 'Canoeing', 'Equestrian', 'Athletics', 'Swimming', 'Cycling', 'Gymnastics', 'Shooting', 'Alpine Skiing', 'Biathlon', 'Bobsleigh', 'Luge', 'Ski Jumping'], { winter: 1.35 }),
  N('GBR', 'Great Britain', 'Europe', 1896, 0.78, ['Rowing', 'Cycling', 'Sailing', 'Athletics', 'Swimming', 'Boxing', 'Equestrian', 'Tennis', 'Canoeing', 'Curling'], { ramp: { from: 2004, to: 2012, factor: 1.55 }, winter: 0.32 }),
  N('FRA', 'France', 'Europe', 1896, 0.72, ['Judo', 'Fencing', 'Cycling', 'Rowing', 'Athletics', 'Swimming', 'Handball', 'Canoeing', 'Alpine Skiing', 'Biathlon', 'Figure Skating']),
  N('ITA', 'Italy', 'Europe', 1896, 0.68, ['Fencing', 'Cycling', 'Rowing', 'Gymnastics', 'Shooting', 'Athletics', 'Sailing', 'Water Polo', 'Alpine Skiing', 'Speed Skating', 'Luge'], { winter: 1.2 }),
  N('SWE', 'Sweden', 'Europe', 1896, 0.5, ['Athletics', 'Wrestling', 'Canoeing', 'Equestrian', 'Swimming', 'Gymnastics', 'Cross-Country Skiing', 'Speed Skating'], { winter: 1.5 }),
  N('NOR', 'Norway', 'Europe', 1900, 0.5, ['Cross-Country Skiing', 'Biathlon', 'Alpine Skiing', 'Speed Skating', 'Ski Jumping', 'Nordic Combined', 'Sailing', 'Athletics', 'Handball'], { winter: 2.4, summer: 0.5 }),
  N('NED', 'Netherlands', 'Europe', 1900, 0.52, ['Speed Skating', 'Swimming', 'Cycling', 'Rowing', 'Sailing', 'Short Track', 'Hockey', 'Equestrian', 'Skateboarding'], { winter: 1.8 }),
  N('FIN', 'Finland', 'Europe', 1906, 0.42, ['Athletics', 'Wrestling', 'Cross-Country Skiing', 'Ski Jumping', 'Gymnastics', 'Sailing', 'Nordic Combined', 'Biathlon'], { winter: 1.8, summer: 0.9 }),
  N('HUN', 'Hungary', 'Europe', 1896, 0.46, ['Fencing', 'Swimming', 'Canoeing', 'Water Polo', 'Gymnastics', 'Wrestling', 'Athletics', 'Shooting']),
  N('POL', 'Poland', 'Europe', 1924, 0.36, ['Athletics', 'Weightlifting', 'Rowing', 'Wrestling', 'Boxing', 'Canoeing', 'Ski Jumping', 'Speed Skating', 'Volleyball'], { winter: 1.1 }),
  N('CZE', 'Czechia / Czechoslovakia', 'Europe', 1896, 0.31, ['Canoeing', 'Rowing', 'Athletics', 'Gymnastics', 'Shooting', 'Ice Hockey', 'Tennis', 'Biathlon'], { winter: 1.15 }),
  N('ROU', 'Romania', 'Europe', 1924, 0.32, ['Gymnastics', 'Rowing', 'Wrestling', 'Canoeing', 'Athletics', 'Boxing', 'Fencing'], { decline: { from: 1992, to: 2004, factor: 0.55 } }),
  N('BUL', 'Bulgaria', 'Europe', 1952, 0.29, ['Weightlifting', 'Wrestling', 'Rowing', 'Boxing', 'Athletics', 'Canoeing', 'Shooting'], { decline: { from: 1992, to: 2002, factor: 0.55 } }),
  N('ESP', 'Spain', 'Europe', 1900, 0.43, ['Sailing', 'Canoeing', 'Athletics', 'Swimming', 'Cycling', 'Judo', 'Football', 'Tennis', 'Gymnastics', 'Basketball']),
  N('SUI', 'Switzerland', 'Europe', 1896, 0.42, ['Gymnastics', 'Alpine Skiing', 'Rowing', 'Cycling', 'Equestrian', 'Fencing', 'Snowboarding', 'Curling'], { winter: 1.6, summer: 0.85 }),
  N('AUT', 'Austria', 'Europe', 1896, 0.38, ['Alpine Skiing', 'Luge', 'Ski Jumping', 'Sailing', 'Canoeing', 'Judo', 'Nordic Combined', 'Snowboarding'], { winter: 2.2, summer: 0.7 }),
  N('DEN', 'Denmark', 'Europe', 1896, 0.3, ['Sailing', 'Rowing', 'Cycling', 'Swimming', 'Handball', 'Badminton', 'Equestrian']),
  N('BEL', 'Belgium', 'Europe', 1900, 0.3, ['Cycling', 'Rowing', 'Judo', 'Sailing', 'Athletics', 'Equestrian', 'Hockey']),
  N('UKR', 'Ukraine', 'Europe', 1994, 0.34, ['Gymnastics', 'Athletics', 'Wrestling', 'Boxing', 'Weightlifting', 'Canoeing', 'Biathlon', 'Fencing']),
  N('BLR', 'Belarus', 'Europe', 1994, 0.22, ['Wrestling', 'Weightlifting', 'Athletics', 'Gymnastics', 'Biathlon', 'Rowing', 'Canoeing']),
  N('SLO', 'Slovenia', 'Europe', 1992, 0.2, ['Alpine Skiing', 'Ski Jumping', 'Judo', 'Canoeing', 'Cycling', 'Rowing', 'Sport Climbing'], { winter: 1.8 }),
  N('CRO', 'Croatia', 'Europe', 1992, 0.2, ['Handball', 'Rowing', 'Athletics', 'Water Polo', 'Sailing', 'Tennis', 'Basketball']),
  N('SRB', 'Serbia', 'Europe', 1912, 0.2, ['Wrestling', 'Basketball', 'Volleyball', 'Water Polo', 'Athletics', 'Judo', 'Tennis', 'Shooting']),
  N('GRE', 'Greece', 'Europe', 1896, 0.28, ['Athletics', 'Weightlifting', 'Wrestling', 'Sailing', 'Swimming', 'Gymnastics', 'Shooting']),
  N('TUR', 'T\u00fcrkiye', 'Europe', 1936, 0.26, ['Wrestling', 'Weightlifting', 'Taekwondo', 'Judo', 'Athletics', 'Boxing', 'Archery']),
  N('POR', 'Portugal', 'Europe', 1912, 0.17, ['Athletics', 'Sailing', 'Judo', 'Canoeing', 'Cycling', 'Football']),
  N('SVK', 'Slovakia', 'Europe', 1994, 0.16, ['Canoeing', 'Shooting', 'Athletics', 'Biathlon', 'Ice Hockey', 'Wrestling'], { winter: 1.5 }),
  N('IRL', 'Ireland', 'Europe', 1924, 0.14, ['Rowing', 'Boxing', 'Athletics', 'Sailing', 'Equestrian', 'Swimming']),
  N('AZE', 'Azerbaijan', 'Europe', 1996, 0.13, ['Wrestling', 'Boxing', 'Judo', 'Weightlifting', 'Taekwondo', 'Shooting']),
  N('GEO', 'Georgia', 'Europe', 1994, 0.13, ['Wrestling', 'Judo', 'Weightlifting', 'Boxing', 'Shooting']),
  N('EST', 'Estonia', 'Europe', 1920, 0.12, ['Wrestling', 'Athletics', 'Rowing', 'Cross-Country Skiing', 'Weightlifting', 'Cycling'], { winter: 1.4 }),
  N('LAT', 'Latvia', 'Europe', 1924, 0.12, ['Bobsleigh', 'Athletics', 'Weightlifting', 'Skeleton', 'Luge', 'Cycling'], { winter: 2.0, summer: 0.6 }),
  N('LTU', 'Lithuania', 'Europe', 1924, 0.11, ['Basketball', 'Athletics', 'Rowing', 'Cycling', 'Swimming']),
  N('ARM', 'Armenia', 'Europe', 1994, 0.1, ['Wrestling', 'Weightlifting', 'Boxing', 'Gymnastics', 'Judo']),
  N('ISR', 'Israel', 'Asia', 1952, 0.08, ['Judo', 'Sailing', 'Gymnastics', 'Swimming', 'Athletics', 'Sport Climbing']),
  N('BIH', 'Bosnia and Herzegovina', 'Europe', 1992, 0.06, ['Athletics', 'Judo', 'Shooting', 'Bobsleigh']),
  N('MKD', 'North Macedonia', 'Europe', 1996, 0.05, ['Wrestling', 'Taekwondo', 'Athletics', 'Shooting']),
  N('MNE', 'Montenegro', 'Europe', 2008, 0.05, ['Handball', 'Water Polo', 'Judo', 'Athletics']),
  N('KOS', 'Kosovo', 'Europe', 2016, 0.05, ['Judo', 'Boxing', 'Wrestling', 'Athletics']),
  N('CYP', 'Cyprus', 'Europe', 1980, 0.04, ['Sailing', 'Athletics', 'Shooting', 'Gymnastics']),
  N('ISL', 'Iceland', 'Europe', 1908, 0.04, ['Athletics', 'Handball', 'Judo', 'Swimming']),
  N('LUX', 'Luxembourg', 'Europe', 1900, 0.03, ['Cycling', 'Athletics', 'Weightlifting']),

  // Asia + Oceania
  N('CHN', 'China', 'Asia', 1984, 0.9, ['Gymnastics', 'Diving', 'Weightlifting', 'Table Tennis', 'Badminton', 'Shooting', 'Artistic Swimming', 'Taekwondo', 'Short Track', 'Figure Skating', 'Speed Skating', 'Freestyle Skiing', 'Snowboarding'], { ramp: { from: 1992, to: 2008, factor: 2.0 } }),
  N('JPN', 'Japan', 'Asia', 1912, 0.65, ['Judo', 'Gymnastics', 'Swimming', 'Wrestling', 'Athletics', 'Figure Skating', 'Speed Skating', 'Ski Jumping', 'Baseball', 'Skateboarding', 'Sport Climbing'], { ramp: { from: 2012, to: 2021, factor: 1.45 } }),
  N('AUS', 'Australia', 'Oceania', 1896, 0.66, ['Swimming', 'Athletics', 'Rowing', 'Cycling', 'Sailing', 'Canoeing', 'Hockey', 'Basketball', 'Tennis', 'Skateboarding', 'Surfing', 'Freestyle Skiing', 'Snowboarding'], { winter: 0.45 }),
  N('KOR', 'South Korea', 'Asia', 1948, 0.53, ['Archery', 'Taekwondo', 'Judo', 'Shooting', 'Short Track', 'Speed Skating', 'Fencing', 'Badminton', 'Wrestling', 'Gymnastics']),
  N('IND', 'India', 'Asia', 1900, 0.17, ['Hockey', 'Shooting', 'Wrestling', 'Badminton', 'Boxing', 'Athletics', 'Weightlifting']),
  N('IRI', 'Iran', 'Asia', 1948, 0.25, ['Wrestling', 'Weightlifting', 'Taekwondo', 'Athletics', 'Shooting', 'Judo', 'Boxing']),
  N('KAZ', 'Kazakhstan', 'Asia', 1994, 0.21, ['Boxing', 'Wrestling', 'Weightlifting', 'Athletics', 'Judo', 'Cycling', 'Biathlon']),
  N('THA', 'Thailand', 'Asia', 1952, 0.17, ['Boxing', 'Weightlifting', 'Taekwondo', 'Badminton', 'Shooting', 'Golf']),
  N('INA', 'Indonesia', 'Asia', 1952, 0.17, ['Badminton', 'Weightlifting', 'Archery', 'Boxing', 'Sport Climbing']),
  N('PRK', 'North Korea', 'Asia', 1972, 0.16, ['Weightlifting', 'Wrestling', 'Boxing', 'Judo', 'Gymnastics', 'Table Tennis', 'Shooting', 'Diving']),
  N('UZB', 'Uzbekistan', 'Asia', 1994, 0.15, ['Boxing', 'Wrestling', 'Judo', 'Weightlifting', 'Taekwondo', 'Gymnastics']),
  N('TPE', 'Chinese Taipei', 'Asia', 1956, 0.15, ['Weightlifting', 'Taekwondo', 'Badminton', 'Archery', 'Judo', 'Boxing', 'Table Tennis']),
  N('MAS', 'Malaysia', 'Asia', 1956, 0.09, ['Badminton', 'Diving', 'Cycling', 'Archery']),
  N('HKG', 'Hong Kong', 'Asia', 1952, 0.09, ['Fencing', 'Swimming', 'Table Tennis', 'Badminton', 'Sailing']),
  N('QAT', 'Qatar', 'Asia', 1984, 0.09, ['Athletics', 'Shooting', 'Weightlifting']),
  N('PHI', 'Philippines', 'Asia', 1924, 0.08, ['Boxing', 'Weightlifting', 'Athletics', 'Gymnastics']),
  N('SGP', 'Singapore', 'Asia', 1948, 0.07, ['Swimming', 'Table Tennis', 'Sailing', 'Badminton']),
  N('MGL', 'Mongolia', 'Asia', 1964, 0.07, ['Judo', 'Boxing', 'Wrestling', 'Shooting']),
  N('BRN', 'Bahrain', 'Asia', 1984, 0.07, ['Athletics', 'Weightlifting', 'Shooting']),
  N('KSA', 'Saudi Arabia', 'Asia', 1972, 0.06, ['Athletics', 'Equestrian', 'Weightlifting', 'Karate']),
  N('PAK', 'Pakistan', 'Asia', 1948, 0.07, ['Hockey', 'Athletics', 'Wrestling', 'Boxing', 'Shooting']),
  N('VIE', 'Vietnam', 'Asia', 1952, 0.06, ['Weightlifting', 'Taekwondo', 'Shooting', 'Boxing']),
  N('JOR', 'Jordan', 'Asia', 1984, 0.04, ['Taekwondo', 'Boxing', 'Karate']),
  N('SRI', 'Sri Lanka', 'Asia', 1948, 0.04, ['Athletics', 'Swimming']),
  N('KUW', 'Kuwait', 'Asia', 1968, 0.03, ['Shooting', 'Athletics']),
  N('UAE', 'United Arab Emirates', 'Asia', 1984, 0.03, ['Judo', 'Shooting', 'Swimming']),
  N('NEP', 'Nepal', 'Asia', 1964, 0.02, ['Athletics', 'Taekwondo']),
  N('NZL', 'New Zealand', 'Oceania', 1908, 0.33, ['Rowing', 'Sailing', 'Athletics', 'Cycling', 'Equestrian', 'Rugby Sevens', 'Canoeing', 'Swimming', 'Golf']),
  N('FIJ', 'Fiji', 'Oceania', 1956, 0.08, ['Rugby Sevens', 'Athletics', 'Judo']),
  N('SAM', 'Samoa', 'Oceania', 1984, 0.05, ['Athletics', 'Weightlifting', 'Rugby Sevens']),
  N('TGA', 'Tonga', 'Oceania', 1984, 0.03, ['Athletics', 'Weightlifting']),
  N('PNG', 'Papua New Guinea', 'Oceania', 1976, 0.02, ['Athletics', 'Weightlifting']),

  // Africa
  N('KEN', 'Kenya', 'Africa', 1956, 0.27, ['Athletics', 'Boxing', 'Rugby Sevens'], { summer: 1.1 }),
  N('ETH', 'Ethiopia', 'Africa', 1956, 0.25, ['Athletics'], { summer: 1.1 }),
  N('RSA', 'South Africa', 'Africa', 1904, 0.23, ['Athletics', 'Swimming', 'Rowing', 'Cycling', 'Boxing', 'Rugby Sevens', 'Golf', 'Surfing']),
  N('EGY', 'Egypt', 'Africa', 1912, 0.17, ['Wrestling', 'Weightlifting', 'Boxing', 'Judo', 'Taekwondo', 'Shooting', 'Fencing']),
  N('NGR', 'Nigeria', 'Africa', 1952, 0.16, ['Athletics', 'Boxing', 'Wrestling', 'Weightlifting', 'Football', 'Basketball']),
  N('ALG', 'Algeria', 'Africa', 1964, 0.15, ['Athletics', 'Boxing', 'Judo', 'Wrestling']),
  N('MAR', 'Morocco', 'Africa', 1960, 0.15, ['Athletics', 'Boxing', 'Judo', 'Football', 'Taekwondo']),
  N('TUN', 'Tunisia', 'Africa', 1960, 0.13, ['Athletics', 'Swimming', 'Taekwondo', 'Judo', 'Wrestling', 'Fencing']),
  N('UGA', 'Uganda', 'Africa', 1956, 0.09, ['Athletics', 'Boxing']),
  N('ZIM', 'Zimbabwe', 'Africa', 1980, 0.08, ['Swimming', 'Athletics', 'Rowing', 'Hockey']),
  N('CMR', 'Cameroon', 'Africa', 1964, 0.07, ['Athletics', 'Football', 'Boxing', 'Judo']),
  N('NAM', 'Namibia', 'Africa', 1992, 0.06, ['Athletics', 'Cycling']),
  N('BOT', 'Botswana', 'Africa', 1980, 0.06, ['Athletics']),
  N('SEN', 'Senegal', 'Africa', 1964, 0.06, ['Athletics', 'Judo', 'Basketball', 'Taekwondo']),
  N('GHA', 'Ghana', 'Africa', 1952, 0.06, ['Athletics', 'Boxing', 'Football']),
  N('ERI', 'Eritrea', 'Africa', 2000, 0.06, ['Athletics', 'Cycling']),
  N('BDI', 'Burundi', 'Africa', 1996, 0.05, ['Athletics']),
  N('CIV', 'Ivory Coast', 'Africa', 1964, 0.05, ['Athletics', 'Taekwondo', 'Football']),
  N('MOZ', 'Mozambique', 'Africa', 1980, 0.04, ['Athletics', 'Judo']),
  N('ZAM', 'Zambia', 'Africa', 1964, 0.04, ['Athletics', 'Boxing', 'Football']),
  N('SUD', 'Sudan', 'Africa', 1960, 0.03, ['Athletics', 'Judo']),
]

const COUNTRY_BY_NOC = new Map(COUNTRIES.map((c) => [c.noc, c]))

/* ------------------------------------------------------------------ */
/* Model helpers                                                       */
/* ------------------------------------------------------------------ */

function mulberry32(seed) {
  let a = seed >>> 0
  return function rng() {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v)

function eraMultiplier(country, year) {
  if (year < country.start) return 0
  let m = 1
  if (country.ramp) {
    const { from, to, factor } = country.ramp
    m *= 1 + (factor - 1) * clamp((year - from) / (to - from), 0, 1)
  }
  if (country.decline) {
    const { from, to, factor } = country.decline
    m *= 1 - (1 - factor) * clamp((year - from) / (to - from), 0, 1)
  }
  return m
}

function affinity(country, sport) {
  if (country.aff[sport] != null) return country.aff[sport]
  // depth matters: a nation only competes for medals in the disciplines it
  // actually funds, so non-signature sports carry a small baseline weight
  return country.sig.includes(sport) ? 3.0 : 0.5
}

function yearScale(year) {
  if (year <= 1900) return 0.26
  if (year <= 1920) return 0.32
  if (year <= 1936) return 0.44
  if (year <= 1956) return 0.56
  if (year <= 1972) return 0.68
  if (year <= 1988) return 0.82
  return 1
}

function eventsFor(sport, year) {
  if (year < sport.from || year > sport.until) return 0
  return Math.max(1, Math.round(sport.base * yearScale(year)))
}

/* ------------------------------------------------------------------ */
/* Stage 1 — generate raw results                                      */
/* ------------------------------------------------------------------ */

function generate() {
  const rng = mulberry32(20240726)
  const rows = new Map()

  for (const game of GAMES) {
    const seasonSports = SPORTS.filter((s) => s.season === game.season)

    for (const sport of seasonSports) {
      const events = eventsFor(sport, game.year)
      if (events === 0) continue

      const pool = []
      for (const country of COUNTRIES) {
        const era = eraMultiplier(country, game.year)
        if (era <= 0) continue
        let w = country.base * affinity(country, sport.name) * era
        if (game.season === 'Winter') {
          w *= country.winter * (hasWinterProgramme(country) ? 1 : 0.18)
        } else {
          w *= country.summer
        }
        if (country.noc === game.hostNoc) w *= 1.35
        if (w <= 0) continue
        // per-edition form and per-discipline noise
        w *= 0.84 + 0.32 * rng()
        w *= 0.86 + 0.28 * rng()
        pool.push({ country, weight: Math.pow(w, 2.2) })
      }
      if (pool.length === 0) continue

      // a programme can dominate a discipline, but not sweep every final
      const goldCap = Math.max(2, Math.round(events * 0.34))
      const golds = new Map()

      const pick = (exclude) => {
        let total = 0
        for (const p of pool) {
          if (p.country.noc === exclude) continue
          if ((golds.get(p.country.noc) ?? 0) >= goldCap) continue
          total += p.weight
        }
        if (total <= 0) return null
        let r = rng() * total
        for (const p of pool) {
          if (p.country.noc === exclude) continue
          if ((golds.get(p.country.noc) ?? 0) >= goldCap) continue
          r -= p.weight
          if (r <= 0) return p.country
        }
        return null
      }

      for (let i = 0; i < events; i++) {
        const gold = pick(null)
        if (!gold) break
        const silver = pick(rng() < 0.3 ? null : gold.noc)
        const bronze = pick(rng() < 0.3 ? null : silver ? silver.noc : gold.noc)

        golds.set(gold.noc, (golds.get(gold.noc) ?? 0) + 1)

        const add = (noc, key) => {
          if (!noc) return
          const key2 = `${game.id}|${sport.name}|${noc}`
          const row = rows.get(key2) ?? {
            year: game.year,
            season: game.season,
            city: game.city,
            hostNoc: game.hostNoc,
            sport: sport.name,
            noc,
            region: COUNTRY_BY_NOC.get(noc).region,
            gold: 0,
            silver: 0,
            bronze: 0,
          }
          row[key] += 1
          rows.set(key2, row)
        }
        add(gold.noc, 'gold')
        add(silver?.noc, 'silver')
        add(bronze?.noc, 'bronze')
      }
    }
  }

  mkdirSync(RAW_DIR, { recursive: true })
  const header = ['year', 'season', 'city', 'host_noc', 'sport', 'noc', 'name', 'region', 'gold', 'silver', 'bronze']
  const lines = [header.join(',')]
  for (const row of rows.values()) {
    lines.push(
      [
        row.year,
        row.season,
        row.city,
        row.hostNoc,
        row.sport,
        row.noc,
        COUNTRY_BY_NOC.get(row.noc)?.name ?? row.noc,
        row.region,
        row.gold,
        row.silver,
        row.bronze,
      ].join(','),
    )
  }
  writeFileSync(RAW_FILE, lines.join('\n') + '\n', 'utf8')
  return { rows: rows.size, file: RAW_FILE }
}

/* ------------------------------------------------------------------ */
/* Stage 2 — clean + validate                                          */
/* ------------------------------------------------------------------ */

function clean() {
  const table = parseCsv(readFileSync(RAW_FILE, 'utf8'))
  if (table.length === 0) throw new Error('raw data is empty')
  const header = table[0].map((h) => h.trim())
  const required = ['year', 'season', 'city', 'host_noc', 'sport', 'noc', 'region', 'gold', 'silver', 'bronze']
  for (const col of required) {
    if (!header.includes(col)) {
      throw new Error(`raw data is missing column "${col}" (found: ${header.join(', ')})`)
    }
  }

  const seen = new Set()
  const issues = {
    malformed: 0,
    badYear: 0,
    badSeason: 0,
    missingNoc: 0,
    missingSport: 0,
    negative: 0,
    duplicate: 0,
    empty: 0,
  }
  const cleaned = []
  const dataRows = Math.max(0, table.length - 1)

  for (let i = 1; i < table.length; i++) {
    const cells = table[i]
    if (cells.length === 1 && cells[0].trim() === '') {
      issues.empty++
      continue
    }
    if (cells.length !== header.length) {
      issues.malformed++
      continue
    }
    const rec = Object.fromEntries(header.map((h, j) => [h, cells[j].trim()]))
    const year = Number(rec.year)
    const season = rec.season
    const noc = rec.noc.toUpperCase()
    const sportName = rec.sport
    const g = Number(rec.gold)
    const s = Number(rec.silver)
    const b = Number(rec.bronze)

    if (!Number.isInteger(year) || year < 1896 || year > 2100) {
      issues.badYear++
      continue
    }
    if (season !== 'Summer' && season !== 'Winter') {
      issues.badSeason++
      continue
    }
    if (!/^[A-Z]{2,4}$/.test(noc)) {
      issues.missingNoc++
      continue
    }
    if (!sportName) {
      issues.missingSport++
      continue
    }
    if (![g, s, b].every((v) => Number.isInteger(v) && v >= 0)) {
      issues.negative++
      continue
    }
    if (g + s + b === 0) {
      issues.empty++
      continue
    }
    const key = `${year}|${season}|${sportName}|${noc}`
    if (seen.has(key)) {
      issues.duplicate++
      continue
    }
    seen.add(key)
    cleaned.push({
      year,
      season,
      city: rec.city,
      hostNoc: rec.host_noc,
      sport: sportName,
      noc,
      name: rec.name || noc,
      region: rec.region || 'Other',
      g,
      s,
      b,
    })
  }

  return { cleaned, issues, rawCount: dataRows }
}

/* ------------------------------------------------------------------ */
/* Stage 3 — aggregate + derive metrics                                */
/* ------------------------------------------------------------------ */

const seasonIndex = { Summer: 0, Winter: 1 }

function aggregate({ cleaned, source }) {
  const sportNames = [...new Set(cleaned.map((r) => r.sport))].sort((a, b) => a.localeCompare(b))
  const sportIdx = new Map(sportNames.map((n, i) => [n, i]))

  const meta = new Map()
  for (const r of cleaned) {
    const entry = meta.get(r.noc) ?? { name: '', region: 'Other', firstYear: 3000 }
    if (!entry.name) entry.name = r.name
    if (entry.region === 'Other' && r.region !== 'Other') entry.region = r.region
    entry.firstYear = Math.min(entry.firstYear, r.year)
    meta.set(r.noc, entry)
  }
  const nocOrder = [...meta.keys()].sort((a, b) => a.localeCompare(b))
  const nocIdx = new Map(nocOrder.map((n, i) => [n, i]))
  const countries = nocOrder.map((noc) => {
    const entry = meta.get(noc)
    return {
      noc,
      name: entry.name || noc,
      region: entry.region,
      firstYear: entry.firstYear === 3000 ? 0 : entry.firstYear,
    }
  })

  const results = []
  const gamesMap = new Map()

  for (const r of cleaned) {
    const ci = nocIdx.get(r.noc)
    const si = sportIdx.get(r.sport)
    results.push([r.year, seasonIndex[r.season], si, ci, r.g, r.s, r.b])

    const gid = `${r.year}-${r.season}`
    const game = gamesMap.get(gid) ?? {
      year: r.year,
      season: seasonIndex[r.season],
      city: r.city,
      hostNoc: r.hostNoc,
      sports: new Set(),
      nations: new Set(),
      golds: 0,
    }
    if (!game.city && r.city) game.city = r.city
    if (!game.hostNoc && r.hostNoc) game.hostNoc = r.hostNoc
    game.sports.add(r.sport)
    game.nations.add(r.noc)
    game.golds += r.g
    gamesMap.set(gid, game)
  }

  const games = [...gamesMap.values()]
    .sort((a, b) => a.year - b.year || a.season - b.season)
    .map((g) => ({
      year: g.year,
      season: g.season,
      city: g.city,
      hostNoc: g.hostNoc,
      sports: g.sports.size,
      golds: g.golds,
      nations: g.nations.size,
    }))

  /* ---- derived metrics ---- */

  const goldByNocYear = new Map() // `${noc}|${year}|${season}` -> golds
  const goldBySport = new Map() // sport -> Map(noc -> golds)
  for (const [year, season, si, ci, g] of results) {
    const key = `${ci}|${year}|${season}`
    goldByNocYear.set(key, (goldByNocYear.get(key) ?? 0) + g)
    let m = goldBySport.get(si)
    if (!m) goldBySport.set(si, (m = new Map()))
    m.set(ci, (m.get(ci) ?? 0) + g)
  }

  const allTimeTop = countries
    .map((c, ci) => {
      let gold = 0
      for (const [key, v] of goldByNocYear) if (key.startsWith(`${ci}|`)) gold += v
      return { noc: c.noc, name: c.name, gold }
    })
    .sort((a, b) => b.gold - a.gold)
    .slice(0, 12)

  // Host advantage: host golds vs that nation's non-host average for the season.
  const hostLift = []
  for (const game of games) {
    if (!game.hostNoc) continue
    const ci = nocIdx.get(game.hostNoc)
    if (ci == null) continue
    const hostGold = goldByNocYear.get(`${ci}|${game.year}|${game.season}`) ?? 0
    let sum = 0
    let editions = 0
    for (const other of games) {
      if (other.season !== game.season) continue
      if (other.hostNoc === game.hostNoc) continue
      const v = goldByNocYear.get(`${ci}|${other.year}|${other.season}`) ?? 0
      sum += v
      editions += 1
    }
    const baseline = editions ? sum / editions : 0
    if (baseline < 0.6) continue
    hostLift.push({
      noc: countries[ci].noc,
      name: countries[ci].name,
      year: game.year,
      season: game.season,
      city: game.city,
      golds: hostGold,
      baseline: Math.round(baseline * 10) / 10,
      lift: Math.round((hostGold / baseline) * 100) / 100,
    })
  }
  hostLift.sort((a, b) => b.lift - a.lift)
  const avgHostLift = hostLift.length
    ? Math.round((hostLift.reduce((s, h) => s + h.lift, 0) / hostLift.length) * 100) / 100
    : 0

  // Concentration: share of golds won by the top five nations per edition.
  const concentration = []
  for (const game of games) {
    const totals = new Map()
    for (const c of countries) {
      const v = goldByNocYear.get(`${nocIdx.get(c.noc)}|${game.year}|${game.season}`) ?? 0
      if (v > 0) totals.set(c.noc, v)
    }
    const sorted = [...totals.values()].sort((a, b) => b - a)
    const golds = sorted.reduce((s, v) => s + v, 0)
    const top5 = sorted.slice(0, 5).reduce((s, v) => s + v, 0)
    const hhi = sorted.reduce((s, v) => s + (v / golds) ** 2, 0)
    concentration.push({
      year: game.year,
      season: game.season,
      top5Share: Math.round((top5 / golds) * 1000) / 1000,
      hhi: Math.round(hhi * 10000) / 10000,
    })
  }

  // Movers: recent golds per edition vs the 1992-2007 average.
  const movers = []
  for (const [ci, c] of countries.entries()) {
    const windowAvg = (from, to) => {
      let sum = 0
      let n = 0
      for (const game of games) {
        if (game.year < from || game.year > to) continue
        sum += goldByNocYear.get(`${ci}|${game.year}|${game.season}`) ?? 0
        n++
      }
      return n ? sum / n : 0
    }
    const prior = windowAvg(1992, 2007)
    const recent = windowAvg(2008, 2024)
    if (prior < 0.8) continue
    movers.push({
      noc: c.noc,
      name: c.name,
      prior: Math.round(prior * 10) / 10,
      recent: Math.round(recent * 10) / 10,
      multiple: Math.round((recent / prior) * 100) / 100,
    })
  }
  movers.sort((a, b) => b.multiple - a.multiple)

  // Discipline dominance over the last 20 years.
  const recentYears = new Set(games.filter((g) => g.year >= 2004).map((g) => `${g.year}|${g.season}`))
  const recentSport = new Map()
  for (const [year, season, si, ci, g] of results) {
    if (!recentYears.has(`${year}|${season}`)) continue
    let m = recentSport.get(si)
    if (!m) recentSport.set(si, (m = new Map()))
    m.set(ci, (m.get(ci) ?? 0) + g)
  }
  const sportDominance = [...recentSport.entries()]
    .map(([si, m]) => {
      const total = [...m.values()].reduce((s, v) => s + v, 0)
      const [ci, gold] = [...m.entries()].sort((a, b) => b[1] - a[1])[0]
      return {
        sport: sportNames[si],
        noc: countries[ci].noc,
        name: countries[ci].name,
        share: Math.round((gold / total) * 1000) / 1000,
        golds: gold,
        total,
      }
    })
    // ignore low-volume disciplines where a single edition swings the share
    .filter((s) => s.total >= 40)
    .sort((a, b) => b.golds - a.golds)

  const totalGolds = results.reduce((s, r) => s + r[4], 0)
  const totalMedals = results.reduce((s, r) => s + r[4] + r[5] + r[6], 0)
  const activeNations = new Set(results.map((r) => r[3])).size

  const REGION_ORDER = ['Africa', 'Americas', 'Asia', 'Europe', 'Oceania']
  const presentRegions = new Set(countries.map((c) => c.region))
  const regions = [
    ...REGION_ORDER.filter((r) => presentRegions.has(r)),
    ...(presentRegions.has('Other') ? ['Other'] : []),
  ]

  const dataset = {
    generatedAt: new Date().toISOString().slice(0, 10),
    source,
    seasons: ['Summer', 'Winter'],
    regions,
    sports: sportNames,
    countries,
    games,
    results,
  }

  const insights = {
    totals: {
      editions: games.length,
      nations: activeNations,
      sports: new Set(results.map((r) => r[2])).size,
      golds: totalGolds,
      medals: totalMedals,
    },
    hostLift,
    avgHostLift,
    concentration,
    movers: movers.slice(0, 6),
    sportDominance: sportDominance.slice(0, 12),
    allTimeTop,
    quality: null,
  }

  return { dataset, insights }
}

/* ------------------------------------------------------------------ */
/* Run                                                                 */
/* ------------------------------------------------------------------ */

const REAL_FILE = join(RAW_DIR, 'athlete_events.csv')

function writeNormalised(rows) {
  mkdirSync(RAW_DIR, { recursive: true })
  const header = ['year', 'season', 'city', 'host_noc', 'sport', 'noc', 'name', 'region', 'gold', 'silver', 'bronze']
  const csvCell = (value) => {
    const text = String(value ?? '')
    return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const lines = [header.join(',')]
  for (const r of rows) {
    lines.push(
      [r.year, r.season, r.city, r.hostNoc, r.sport, r.noc, r.name, r.region, r.gold, r.silver, r.bronze]
        .map(csvCell)
        .join(','),
    )
  }
  writeFileSync(RAW_FILE, lines.join('\n') + '\n', 'utf8')
}

function main() {
  const keepRaw = process.argv.includes('--keep-raw')
  const forceReal = process.argv.includes('--source=real')
  const forceModel = process.argv.includes('--source=model')
  const hasReal = existsSync(REAL_FILE)

  if (forceReal && !hasReal) {
    console.error(
      [
        `athlete_events.csv not found at ${REAL_FILE}`,
        '',
        'Download "120 years of Olympic history: athletes and results" from Kaggle,',
        'unzip it, and save athlete_events.csv to data/raw/athlete_events.csv.',
      ].join('\n'),
    )
    process.exit(1)
  }

  let source = 'modelled'
  let sourceQuality = null

  if (!keepRaw) {
    if (forceReal || (!forceModel && hasReal)) {
      source = 'real'
      const real = loadAthleteEvents(REAL_FILE)
      writeNormalised(real.rows)
      sourceQuality = real.quality
      console.log('stage 1  source          : athlete_events.csv (Kaggle)')
      console.log(`stage 1  athlete rows    : ${real.quality.athleteRows}`)
      console.log(`stage 1  medal rows      : ${real.quality.medalRows}`)
      console.log(`stage 1  NOC-event rows  : ${real.rows.length}`)
      console.log(`stage 1  team rows merged: ${real.quality.dedupedRows}`)
      if (real.quality.rejectedRows > 0) {
        console.log(`stage 1  rejected rows   : ${real.quality.rejectedRows} ${JSON.stringify(real.quality.issues)}`)
      }
    } else {
      const raw = generate()
      console.log('stage 1  source          : modelled sample')
      console.log(`stage 1  raw rows written: ${raw.rows}`)
    }
  } else {
    if (!existsSync(RAW_FILE)) throw new Error(`--keep-raw needs an existing ${RAW_FILE}`)
    source = hasReal && !forceModel ? 'real' : 'modelled'
    console.log(`stage 1  kept existing   : ${RAW_FILE}`)
  }

  const { cleaned, issues, rawCount } = clean()
  console.log(`stage 2  rows read       : ${rawCount}`)
  console.log(`stage 2  rows kept       : ${cleaned.length}`)
  const totalIssues = Object.values(issues).reduce((s, v) => s + v, 0)
  console.log(`stage 2  rejected rows   : ${totalIssues}`)
  if (totalIssues > 0) console.log(`         ${JSON.stringify(issues)}`)

  const { dataset, insights } = aggregate({ cleaned, source })
  mkdirSync(OUT_DIR, { recursive: true })
  insights.quality = {
    source,
    rawRows: rawCount,
    keptRows: cleaned.length,
    rejectedRows: totalIssues,
    dedupedRows: sourceQuality?.dedupedRows ?? 0,
    athleteRows: sourceQuality?.athleteRows ?? rawCount,
    issues,
  }
  writeFileSync(join(OUT_DIR, 'olympic.json'), JSON.stringify(dataset), 'utf8')
  writeFileSync(join(OUT_DIR, 'insights.json'), JSON.stringify(insights, null, 2), 'utf8')

  const sizes = (o) => `${(JSON.stringify(o).length / 1024).toFixed(0)} KB`
  console.log(`stage 3  editions         : ${dataset.games.length}`)
  console.log(`stage 3  nations          : ${dataset.countries.length}`)
  console.log(`stage 3  golds / medals   : ${insights.totals.golds} / ${insights.totals.medals}`)
  console.log(`stage 3  avg host lift    : ${insights.avgHostLift}x`)
  console.log(`stage 3  olympic.json     : ${sizes(dataset)}`)
  console.log(`stage 3  insights.json    : ${sizes(insights)}`)
  console.log(`stage 3  top nations      : ${insights.allTimeTop.slice(0, 8).map((c) => `${c.noc} ${c.gold}`).join(', ')}`)
  console.log(`stage 3  host lift sample : ${insights.hostLift.slice(0, 5).map((h) => `${h.noc} ${h.year} ${h.lift}x`).join(', ')}`)
}

main()
