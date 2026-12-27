// Greeting follows the viewer's local hour (Intl), not a fixed "Good evening".
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
const m = src.match(/function timeGreeting[\s\S]*?\n}\n/);
if (!m) { console.error('FAIL timeGreeting not found'); process.exit(1); }
const timeGreeting = eval('(' + m[0].replace(/^function timeGreeting/, 'function') + ')');

let pass = 0, fail = 0;
const check = (name, got, want) => {
  if (got === want) { pass++; console.log('PASS', name); }
  else { fail++; console.log('FAIL', name, 'got', got, 'want', want); }
};
// Same instant, different viewer timezones: 2026-12-27T08:00:00Z
const t = new Date('2026-12-27T08:00:00Z');
check('Lagos 09:00 morning', timeGreeting(t, 'Africa/Lagos'), 'Good morning');
check('UTC 08:00 morning', timeGreeting(t, 'UTC'), 'Good morning');
check('New York 03:00 evening', timeGreeting(t, 'America/New_York'), 'Good evening');
check('Tokyo 17:00 evening', timeGreeting(t, 'Asia/Tokyo'), 'Good evening');
check('Dubai 12:00 afternoon', timeGreeting(t, 'Asia/Dubai'), 'Good afternoon');
// Boundaries (UTC)
const at = h => timeGreeting(new Date(`2026-12-27T${h}:00Z`), 'UTC');
check('04:59 evening', at('04:59'), 'Good evening');
check('05:00 morning', at('05:00'), 'Good morning');
check('11:59 morning', at('11:59'), 'Good morning');
check('12:00 afternoon', at('12:00'), 'Good afternoon');
check('16:59 afternoon', at('16:59'), 'Good afternoon');
check('17:00 evening', at('17:00'), 'Good evening');
check('00:30 evening (midnight h23)', at('00:30'), 'Good evening');
// Wiring present: live element + periodic update + cleanup on route change
check('home renders data-day-greeting', /data-day-greeting/.test(src), true);
check('wireGreeting interval updates', /greetingTimer=setInterval/.test(src), true);
check('route stops greeting timer', /stopGreetingTimer\(\);/.test(src), true);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
