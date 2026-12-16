// Only reviewed populations may pass. ID plus name protects against import renumbering.
const reviewed = new Map([
  ['R0115', { name: "UMOM Halle Women's Center", gender: 'female', minimum: 18 }],
  ['R0136', { name: "A New Leaf - East Valley Men's Center", gender: 'male', minimum: 18 }],
]);

export const shelterPolicy = "Before giving any shelter or abuse-service location, name, phone, directions or text, ask for the age in years and gender of the person needing help. Ask only for missing details. Use their self-reported information, never infer it from voice, name, requested shelter, or the person calling on their behalf. Pass constraints.age and constraints.gender (female, male, nonbinary or other) on each search. If declined or unclear, withhold locations. Recheck after corrections or a change of client and discard earlier options. Only offer a matching result from Luna. Never give women's services to men or men's services to women. If no match, say so without naming excluded places. Do not delay immediate emergency guidance.";

const sensitive = /\b(?:shelters?|emergency housing|emergency lodging|abusive relationships?|rape crisis|safe[ -]?houses?|domestic (?:violence|abuse)|intimate partner (?:violence|abuse)|sexual (?:assault|abuse)|family violence|gender[ -]based violence|domestic victim[s]?|victims? of violence|spousal violence|battered|abused|abuse|trafficking|confidential location)\b/i;
function protectedText(text) {
  return sensitive.test(text.replace(/\b(?:substance|drug|alcohol|opioid) abuse\b/gi, ''));
}

export function canRefer(record, scope, client = {}) {
  const rule = reviewed.get(record.id);
  if (rule) {
    return scope.has('shelter') && record.name === rule.name
      && Number.isInteger(client.age) && client.age >= rule.minimum && client.age <= 120
      && client.gender === rule.gender;
  }
  // Mixed-service records may also appear through food, housing or other gates.
  return !scope.has('shelter') && !protectedText([record.name, record.description,
    record.eligibility_text, record.intake_text, record.address].join(' '));
}

export function screeningQuestion(request, namedProtected = false) {
  if (!namedProtected && !request.needs.some(need => protectedText(need) || reviewed.has(need.toUpperCase())
    || /\b(?:homeless(?:ness)?|place to sleep|somewhere to stay|halle women|east valley men)\b/i.test(need))) return;
  const { age, gender } = request.constraints;
  const missing = [age == null && 'age in years', !gender && 'gender'].filter(Boolean);
  if (missing.length === 2) return 'What are the age in years and gender of the person who needs help?';
  if (missing.length) return 'What is the ' + missing[0] + ' of the person who needs help?';
}
