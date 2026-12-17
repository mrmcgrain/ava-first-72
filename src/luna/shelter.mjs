// Public overnight services and intake points identified in the 211 housing export.
// Matching the import name guards against ID reuse. These are not bed confirmations.
const publicServices = new Map([
  ['R0013', { name: "Bisbee Coalition for the Homeless" }],
  ['R0023', { name: "Crossroads Mission" }],
  ['R0033', { name: "Verde Valley Homeless Coalition" }],
  ['R0035', { name: "Gospel Rescue Mission at the Center of Opportunity" }],
  ['R0036', { name: "Good Neighbor Alliance, Inc" }],
  ['R0044', { name: "Flagstaff Shelter Services Emergency Shelter" }],
  ['R0048', { name: "Hope Cottage", gender: 'female' }],
  ['R0049', { name: "Sanctuary House", gender: 'male' }],
  ['R0055', { name: "Prescott Area Shelter Services", gender: 'female' }],
  ['R0073', { name: "Cornerstone Mission Project, Inc" }],
  ['R0075', { name: "Stagger Straight Community Emergency Shelter" }],
  ['R0085', { name: "Keys to Change" }],
  ['R0087', { name: "Church on the Street Mission" }],
  ['R0091', { name: "I-HELP Shelter Program - Tempe" }],
  ['R0099', { name: "Primavera Men's Shelter", gender: 'male' }],
  ['R0110', { name: "The Salvation Army Hospitality House" }],
  ['R0115', { name: "UMOM Halle Women's Center", gender: 'female' }],
  ['R0132', { name: "Catholic Charities Legacy Foundation/Christine Stamper Center for Help & Hope" }],
  ['R0133', { name: "Catholic Charities Community Services Emergency Shelter" }],
  ['R0135', { name: "I-HELP Chandler" }],
  ['R0136', { name: "A New Leaf - East Valley Men's Center", gender: 'male' }],
]);

const protectedService = /\b(?:confidential|undisclosed|protected location|safe[ -]?house|violence|assault|abuse|abusive|trafficking|survivors?|victims?|crisis|stalking|battered)\b/i;

export function shelterRule(record) {
  if (!record) return null;
  // Halle's reviewed public contact replaces the confidential import address with null.
  const address = record.id === 'R0115' ? null : record.address;
  const text = [record.name, record.description, record.eligibility_text, record.intake_text].join(' ');
  if (protectedService.test(text) || protectedService.test(address || '')) return null;
  const known = publicServices.get(record.id);
  if (known) return known.name === record.name ? known : null;
  // New general listings need evidence of shelter service, not demographic keywords.
  if ((!/\bshelter$/i.test(record.name || '') && !/\b(?:emergency shelter|overnight shelter|adult shelter|homeless shelter|general shelter|adult homeless shelter|provides shelter|overnight sleeping space)\b/i.test(text))
    || /\b(?:referrals?|animal|pets? only|transitional|day shelter|does not|no shelter|youth|teens?|minors?|children|famil(?:y|ies)|seniors?|veterans?|men|women|males?|females?|boys?|girls?|mothers?|fathers?|older adults|\d{1,3} *[-–] *\d{1,3}|ages? (?!18\b)\d+)\b/i.test(text)
    || /\b(?!18\b)\d{2,3}\s*(?:\+|and older|or older)/i.test(text)) return null;
  return /^(?:no (?:eligibility )?(?:restrictions|requirements|rules)(?: listed)?|none|not listed|not specified|anyone|all|adults?(?: (?:age )?18(?:\+| (?:and|or) older))?|18\+|people experiencing homelessness)?[.]?$/i.test(record.eligibility_text?.trim() || '') ? {} : null;
}

export const shelterPolicy = "Before giving any shelter or abuse-service location, name, phone, directions or text, ask for the age in years and gender of the person needing help. Ask only for missing details. Use their self-reported information, never infer it from voice, name, requested shelter, or the person calling on their behalf. Pass constraints.age and constraints.gender (female, male, nonbinary or other) on each search. If declined or unclear, withhold locations. Recheck after corrections or a change of client and discard earlier options. Only offer a matching result from Luna. Never give women's services to men or men's services to women. For general shelters, missing eligibility rules or no mention of the caller’s age or gender means they qualify for consideration. Offer the listing and say to call to confirm intake and bed availability. Explain any stated restrictions and distinguish intake points from beds. If no match, say so without naming excluded places. Do not delay immediate emergency guidance.";

const sensitive = /\b(?:shelters?|emergency housing|emergency lodging|abusive relationships?|rape crisis|safe[ -]?houses?|domestic (?:violence|abuse)|intimate partner (?:violence|abuse)|sexual (?:assault|abuse)|family violence|gender[ -]based violence|domestic victim[s]?|victims? of violence|spousal violence|battered|abused|abuse|trafficking|confidential location)\b/i;
function protectedText(text) {
  return sensitive.test(text.replace(/\b(?:substance|drug|alcohol|opioid) abuse\b/gi, ''));
}

export function canRefer(record, scope, client = {}) {
  if (scope.has('shelter')) {
    const rule = shelterRule(record);
    return Boolean(rule && Number.isInteger(client.age) && client.age >= 18 && client.age <= 120
      && client.gender && (!rule.gender || client.gender === rule.gender)
      && !(client.has_photo_id === false && /must bring photo ID/i.test(record.intake_text)));
  }
  if (publicServices.has(record.id)) return false;
  // Mixed-service records may also appear through food, housing or other gates.
  return !protectedText([record.name, record.description,
    record.eligibility_text, record.intake_text, record.address].join(' '));
}

export function screeningQuestion(request, namedProtected = false) {
  if (!namedProtected && !request.needs.some(need => protectedText(need) || publicServices.has(need.toUpperCase())
    || /\b(?:homeless(?:ness)?|place to sleep|somewhere to stay|halle women|east valley men)\b/i.test(need))) return;
  const { age, gender } = request.constraints;
  const missing = [age == null && 'age in years', !gender && 'gender'].filter(Boolean);
  if (missing.length === 2) return 'What are the age in years and gender of the person who needs help?';
  if (missing.length) return 'What is the ' + missing[0] + ' of the person who needs help?';
}
