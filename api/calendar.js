// מנוי ליומן: /api/calendar?t=<cal_token של המחזור>
// מחזיר קובץ ics עם כל מפגשי המחזור. קורא ל-Supabase עם המפתח הציבורי בלבד, דרך הפונקציה cohort_calendar,
// שמחזירה רק תאריכים, שעות, מקום ושמות מפגשים. אין כאן שום מידע על משתמשים.
const SUPABASE_URL = process.env.SUPABASE_URL || 'https://zlpgqmpbqdpkrhfzgthq.supabase.co';
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_rh-dESWtKajZD7tQDIt7GQ_pTTYG5VH';

const VTZ = ['BEGIN:VTIMEZONE', 'TZID:Asia/Jerusalem',
  'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0300', 'TZNAME:IDT', 'DTSTART:19700327T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYMONTHDAY=23,24,25,26,27,28,29;BYDAY=FR', 'END:DAYLIGHT',
  'BEGIN:STANDARD', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0200', 'TZNAME:IST', 'DTSTART:19701025T020000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'END:VTIMEZONE'];
const esc = t => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
function fold(line) {
  const out = []; let cur = '';
  for (const ch of line) {
    if (Buffer.byteLength(cur + ch) > (out.length ? 74 : 75)) { out.push(cur); cur = ch; } else cur += ch;
  }
  out.push(cur);
  return out.join('\r\n ');
}
const stamp = (day, t) => day.replace(/-/g, '') + 'T' + t.replace(':', '').slice(0, 4) + '00';

function buildIcs(rows, { name, uidBase, site }) {
  const now = new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//stage-a//schedule//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Asia/Jerusalem', 'REFRESH-INTERVAL;VALUE=DURATION:PT6H', 'X-PUBLISHED-TTL:PT6H', ...VTZ];
  for (const e of rows) {
    L.push('BEGIN:VEVENT', `UID:${uidBase}-s${e.num}@stage-a`, `DTSTAMP:${now}`,
      `DTSTART;TZID=Asia/Jerusalem:${stamp(e.day, e.start_time)}`, `DTEND;TZID=Asia/Jerusalem:${stamp(e.day, e.end_time)}`,
      `SUMMARY:${esc(`מפגש ${e.num}: ${e.title}`)}`);
    if (e.location) L.push(`LOCATION:${esc(e.location)}`);
    const desc = [e.note, `חומר ההכנה: ${site}/#/session/${e.num}/prep`].filter(Boolean).join('\n');
    L.push(`DESCRIPTION:${esc(desc)}`);
    L.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:תזכורת למפגש', 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

module.exports = async (req, res) => {
  const t = String((req.query && req.query.t) || '');
  if (!/^[0-9a-f-]{36}$/i.test(t)) { res.statusCode = 400; res.end('missing or bad token'); return; }
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/cohort_calendar`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_token: t }),
    });
    if (!r.ok) { res.statusCode = 502; res.end('calendar unavailable'); return; }
    const rows = await r.json();
    const site = `https://${req.headers['x-forwarded-host'] || req.headers.host}`;
    const name = rows[0] ? `שלב א' – ${rows[0].cohort}` : "שלב א'";
    res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
    res.setHeader('Content-Disposition', 'inline; filename="stage-a.ics"');
    res.setHeader('Cache-Control', 'public, s-maxage=900, max-age=300');
    res.end(buildIcs(rows, { name, uidBase: 'stagea-' + t.slice(0, 8), site }));
  } catch (e) {
    res.statusCode = 500; res.end('error');
  }
};
