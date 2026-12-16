import { phoenixStation, isPhoenixStation } from './greyhound.mjs';
import { readFile } from 'node:fs/promises';
import { gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { withinBounds } from './geocode.mjs';

const aliases = new Map(Object.entries({
  north:'n', south:'s', east:'e', west:'w', avenue:'ave', street:'st', road:'rd',
  drive:'dr', boulevard:'blvd', lane:'ln', place:'pl', court:'ct', parkway:'pkwy',
  highway:'hwy', trail:'trl', center:'ctr', university:'univ', first:'1st',
  second:'2nd', third:'3rd', fourth:'4th', fifth:'5th', sixth:'6th', seventh:'7th',
  eighth:'8th', ninth:'9th', tenth:'10th', nineteenth:'19th',
}));
const clean = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'')
  .replace(/['’]/g,'').replace(/[^a-z0-9]+/g,' ').trim().split(' ')
  .map(w => aliases.get(w) || w).join(' ');
const undirected = name => name.replace(/^[nsew] /,'');
const short = name => name.replace(/ (ave|st|rd|dr|blvd|ln|pl|ct|pkwy|hwy|trl)$/,'');
function roadMatch(actual, input) {
  const name = clean(actual);
  input = input.replace(/^([0-9]+)(?= |$)/, (_, n) => {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({1:'st',2:'nd',3:'rd'})[n % 10] || 'th';
    return n + suffix;
  });
  const candidate = /^[nsew] /.test(input) ? name : undirected(name);
  return candidate === input || short(candidate) === input;
}

let loading;
async function load() {
  const bytes = await readFile(new URL('../../catalog/origins.json.gz', import.meta.url));
  const cities = new Map();
  for (const row of JSON.parse(await promisify(gunzip)(bytes))) {
    const city = clean(row[2]);
    if (!cities.has(city)) cities.set(city, []);
    cities.get(city).push(row);
  }
  return cities;
}

const clarification = reason => ({status:'needs_clarification', reason});
const separator = /\s+(?:and|at|crossing|intersects|with)\s+|\s*[&/@+]\s*/i;
export async function publicOrigin(description, bounds) {
  if (isPhoenixStation(description)) {
    return withinBounds(phoenixStation, bounds)
      ? { ...phoenixStation, status:'matched', kind:'landmark' }
      : clarification('Phoenix Bus Station is outside the loaded transit area.');
  }
  const cities = await (loading ??= load());
  const raw = description.trim().replace(/^(?:near |at |(?:the )?(?:intersection|crossroads|corner) of )/i,'')
    .replace(/[, ]+(?:az|arizona)\b\.?/gi,'').replace(/[, ]+\d{5}(-\d{4})?$/,'').trim();
  const words = raw.split(/[,\s]+/);
  let city, end;
  for (let i = Math.max(0,words.length-5); i < words.length; i++) {
    const suffix = clean(words.slice(i).join(' '));
    if (cities.has(suffix)) { city = suffix; end = i; break; }
  }
  const crossing = separator.test(raw);
  if (!city) return crossing ? clarification('Which city are those cross streets in?') : null;
  if (!end) return clarification('What public landmark or two cross streets are you near?');
  const place = words.slice(0,end).join(' ').replace(/\s+in$/i,'');
  const query = clean(place).replace(/^the /,'');
  const pair = place.split(separator).map(clean);
  const matches = [];
  // Most crossings share street names. Normalize each name once per lookup.
  const streetCache = new Map();
  function street(name, input) {
    if (!streetCache.has(name)) streetCache.set(name, pair.map(part => roadMatch(name, part)));
    return streetCache.get(name)[input];
  }
  for (const [a,b,town,lat,lon] of cities.get(city)) {
    if (!withinBounds({lat,lon},bounds)) continue;
    if (b) {
      if (pair.length !== 2 || !pair.every(Boolean)) continue;
      if (!((street(a,0) && street(b,1)) || (street(a,1) && street(b,0)))) continue;
    } else if (clean(a).replace(/^the /,'') !== query) continue;
    // A rail platform can be named for the intersection but sit a block away.
    if (b && matches[0]?.kind === 'landmark') matches.length = 0;
    if (!b && matches[0]?.kind === 'intersection') continue;
    if (matches.some(m => Math.hypot((m.lat-lat)*111000,(m.lon-lon)*93000) < 120)) continue;
    matches.push({label: (b ? a + ' & ' + b : a) + ', ' + town, lat, lon,
      approximate:true, source:'OpenStreetMap contributors (local map)', kind:b ? 'intersection' : 'landmark'});
  }
  if (matches.length === 1) return {status:'matched', ...matches[0]};
  if (matches.length) return {...clarification('Several places match. Ask for a street suffix, nearby cross street or a more specific landmark.'),matches:matches.slice(0,4)};
  // Never let a geocoder turn an unrecognized pair into a point on just one road.
  return crossing ? clarification('I could not match both streets in that city. Check the street names or give a nearby public landmark.') : null;
}
