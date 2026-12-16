// Address and map pin published by Greyhound, verified 2026-12-16.
export const phoenixStation = Object.freeze({
  label: 'Phoenix Bus Station, 2115 E. Buckeye Rd., Phoenix, AZ 85034',
  lat: 33.435899, lon: -112.035612,
  source: 'https://www.greyhound.com/bus/phoenix-tempe-az/phoenix-bus-station',
});

export const stationPolicy = `When the person says Greyhound as their location or asks where Greyhound is, use ${phoenixStation.label}. This is a known release drop-off point. Do not ask for the city, ZIP, address or cross streets again. Use Phoenix for local resource searches and Greyhound for the journey origin. Read back the station when confirming the trip. Respect a different city, stop or correction. Do not infer that someone was incarcerated or that every release goes there.`;

export function isPhoenixStation(value) {
  const name = value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(?:i m |im |i am )?(?:at |near |from )?(?:the )?/, '')
    .replace(/ (?:az|arizona)(?: 85034)?$/, '');
  // Match the whole location so a named stop elsewhere always takes precedence.
  return /^(?:phoenix )?grey ?hound(?: bus)?(?: station| terminal| stop| depot)?(?: on buckeye(?: rd| road)?)?(?: in)?(?: phoenix)?$/.test(name)
    || name === 'phoenix bus station'
    || /^(?:(?:phoenix bus station|greyhound(?: bus)? station) )?2115 (?:e|east) buckeye (?:rd|road)(?: phoenix)?(?: 85034)?$/.test(name);
}
