import { timedRange, addDays, fmtDateTime, reminderOf } from './events.js';

const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const compact = (s) => s.replace(/[-:]/g, '');

function toIcs(events) {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//doc-to-calendar//EN'];
  events.forEach((ev, i) => {
    lines.push('BEGIN:VEVENT', `UID:${Date.now()}-${i}@doc-to-calendar`);
    if (ev.startTime) {
      const { start, end } = timedRange(ev);
      lines.push(`DTSTART:${compact(fmtDateTime(start))}`, `DTEND:${compact(fmtDateTime(end))}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(ev.date)}`, `DTEND;VALUE=DATE:${compact(addDays(ev.date, 1))}`);
    }
    lines.push(`SUMMARY:${esc(ev.title)}`);
    if (ev.location) lines.push(`LOCATION:${esc(ev.location)}`);
    if (ev.notes) lines.push(`DESCRIPTION:${esc(ev.notes)}`);
    const r = reminderOf(ev);
    if (typeof r === 'number') lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Reminder', `TRIGGER:-PT${r}M`, 'END:VALARM');
    lines.push('END:VEVENT');
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

export { toIcs };
