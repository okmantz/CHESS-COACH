// Optional: a conversational teacher powered by Claude, using YOUR Anthropic API key. Off unless you add a key.
// The key is kept in its own localStorage entry (never in the save file or backups) and is sent only to api.anthropic.com.
// Stockfish stays the judge: the model is handed the engine's lines and told to argue from them.
const KEY = 'chesscoach.aikey';
const MODEL = 'chesscoach.aimodel';
export const DEFAULT_MODEL = 'claude-sonnet-5-5';

const read = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
export const getKey = () => read(KEY);
export const getModel = () => read(MODEL) || DEFAULT_MODEL;
export const hasKey = () => !!getKey();
export function saveAi({ key, model }) {
  try {
    if (key !== undefined) { if (key.trim()) localStorage.setItem(KEY, key.trim()); else localStorage.removeItem(KEY); }
    if (model !== undefined) { if (model.trim()) localStorage.setItem(MODEL, model.trim()); else localStorage.removeItem(MODEL); }
  } catch (e) { /* private mode */ }
}

export function systemPrompt(student) {
  return [
    'You are a strong, demanding, encouraging chess coach debating a position with your student, the way two great players analyse together.',
    `Student: rated about ${student.level}, aiming for ${student.goal}. Weakest areas: ${student.weak || 'not yet measured'}. Habits seen in their games: ${student.traits || 'not enough games yet'}.`,
    'Rules: the ENGINE FACTS in each message are the truth about the position. Argue from them and never invent a line, a threat or an evaluation that is not there or plainly visible from the FEN. If you are asked about a line you have no facts for, say so and ask them to play the move on the board so it can be checked.',
    'When they are right, concede plainly. When they are wrong, show the concrete refutation in moves, then the idea behind it. End with one pointed question that makes them calculate.',
    'Keep each reply under 110 words. No headings, no bullet lists, no markdown.',
  ].join('\n');
}

export async function ask({ system, messages, signal }) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    signal,
    headers: { 'content-type': 'application/json', 'x-api-key': getKey(), 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: getModel(), max_tokens: 500, system, messages }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data.error && data.error.message) || `The AI service answered ${res.status}.`);
  return (data.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n').trim();
}
