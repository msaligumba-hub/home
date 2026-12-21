const MODEL = 'claude-sonnet-5-5';

const TOOL = {
  name: 'record_events',
  description: 'Record every calendar event found in the input. Return an empty list if there are none.',
  input_schema: {
    type: 'object',
    properties: {
      events: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            date: { type: 'string', description: 'YYYY-MM-DD' },
            startTime: { type: ['string', 'null'], description: 'HH:MM 24-hour, null if no time given' },
            endTime: { type: ['string', 'null'], description: 'HH:MM 24-hour, null if not given' },
            location: { type: 'string' },
            notes: { type: 'string' },
            yearAssumed: { type: 'boolean', description: 'true if the year was not written and you inferred it' },
          },
          required: ['title', 'date'],
        },
      },
    },
    required: ['events'],
  },
};

const clean = (e) => ({
  title: String(e.title ?? '').trim(),
  date: String(e.date ?? ''),
  startTime: e.startTime || null,
  endTime: e.endTime || null,
  location: e.location || '',
  notes: e.notes || '',
  yearAssumed: !!e.yearAssumed,
});

async function extractEvents({ apiKey, fetchImpl = fetch, text, imageBase64, mediaType, today, timeZone }) {
  if (!apiKey) throw Object.assign(new Error('Add your Claude API key in Settings'), { code: 'NO_KEY' });
  if (!text && !imageBase64) throw new Error('Provide text or an image');
  const content = [];
  if (imageBase64) content.push({ type: 'image', source: { type: 'base64', media_type: mediaType, data: imageBase64 } });
  content.push({
    type: 'text',
    text:
      `Today is ${today}; the user's timezone is ${timeZone}. Find every event with a date in the ${imageBase64 ? 'image' : 'text below'} and record it with the record_events tool (always call it, with an empty list if there are none).\n` +
      `Rules: if no year is written, use the next upcoming occurrence of that date and set yearAssumed true. ` +
      `If no time is written, set startTime and endTime to null. Use 24-hour HH:MM. Put anything useful (cost, who, what to bring) in notes.` +
      (text ? `\n\n---\n${text}` : ''),
  });
  const r = await fetchImpl('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2000,
      tools: [TOOL],
      tool_choice: { type: 'auto' }, // this model rejects forcing a tool; the prompt asks for it instead
      messages: [{ role: 'user', content }],
    }),
  });
  const res = await r.json();
  if (!r.ok) throw new Error(res?.error?.message || `Claude error ${r.status}`);
  const block = res.content.find((b) => b.type === 'tool_use');
  if (!block) throw new Error('Claude did not return any events. Try again');
  const events = (block.input?.events ?? []).map(clean);
  return events.filter((e) => e.title && /^\d{4}-\d{2}-\d{2}$/.test(e.date));
}

export { extractEvents };
