// Builds assets/hameleon-offices.json: Econt and Speedy offices and lockers for the cart picker.
// Runs in GitHub Actions (.github/workflows/courier-offices.yml). Node 20+, no dependencies.
// Econt's office list is public. Speedy's needs the API login, read from the repository secrets
// SPEEDY_USER and SPEEDY_PASS; without them the previous Speedy list is kept.
import { readFile, writeFile } from 'node:fs/promises';

const OUT = 'assets/hameleon-offices.json';
const round = (n) => (typeof n === 'number' && isFinite(n) ? Math.round(n * 10000) / 10000 : null);
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();

let previous = { econt: [], speedy: [] };
try { previous = JSON.parse(await readFile(OUT, 'utf8')); } catch {}

async function econt() {
  const res = await fetch('https://ee.econt.com/services/Nomenclatures/NomenclaturesService.getOffices.json', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ countryCode: 'BGR' }),
  });
  if (!res.ok) throw new Error(`Econt HTTP ${res.status}`);
  const { offices = [] } = await res.json();
  return offices
    .filter((o) => o.address?.city?.country?.code3 === 'BGR')
    .map((o) => [
      String(o.code),
      clean(o.name),
      clean(o.address?.city?.name),
      clean(o.address?.fullAddress).replace(new RegExp('^' + clean(o.address?.city?.name) + ' '), ''),
      o.isAPS ? 1 : 0,
      round(o.address?.location?.latitude),
      round(o.address?.location?.longitude),
      clean(o.address?.city?.postCode),
    ]);
}

async function speedy() {
  const userName = process.env.SPEEDY_USER;
  const password = process.env.SPEEDY_PASS;
  if (!userName || !password) {
    console.log('Speedy: no SPEEDY_USER/SPEEDY_PASS secrets, keeping the previous list');
    return previous.speedy || [];
  }
  const res = await fetch('https://api.speedy.bg/v1/location/office/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userName, password, language: 'BG', countryId: 100 }),
  });
  if (!res.ok) throw new Error(`Speedy HTTP ${res.status}`);
  const data = await res.json();
  if (data.error) throw new Error(`Speedy: ${data.error.message || JSON.stringify(data.error)}`);
  return (data.offices || []).map((o) => [
    String(o.id),
    clean(o.name),
    clean(o.address?.siteName),
    clean(o.address?.localAddressString || o.address?.fullAddressString),
    o.type === 'APT' ? 1 : 0,
    round(o.address?.y),
    round(o.address?.x),
    clean(o.address?.postCode),
  ]);
}

const sort = (list) => list.sort((a, b) => a[2].localeCompare(b[2], 'bg') || a[1].localeCompare(b[1], 'bg'));
const out = {
  updated: new Date().toISOString().slice(0, 10),
  fields: ['id', 'name', 'city', 'address', 'locker', 'lat', 'lon', 'zip'],
  econt: sort(await econt()),
  speedy: sort(await speedy()),
};
if (!out.econt.length) throw new Error('Econt list is empty, not writing');
await writeFile(OUT, JSON.stringify(out));
console.log(`Econt ${out.econt.length}, Speedy ${out.speedy.length}`);
