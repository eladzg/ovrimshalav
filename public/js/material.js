// טקסט מלא של בלוק בפרק קריאה. זהה ללוגיקה שבפונקציית השרת ask, ומשמש את החיפוש במצב הדגמה.
const clean = t => String(t ?? '').replace(/\*\*|__|==/g, '').replace(/\s+/g, ' ').trim();
const flow = steps => (steps || []).map(s => typeof s === 'string' ? s : s.branches ? s.branches.map(b => `אם ${b.cond}: ${flow(b.steps)}`).join('; ') : s.text || '').join(' ← ');
export function fullText(b) {
  switch (b.type) {
    case 'p': case 'hy': case 'note': case 'verify': case 'h': return clean(b.text);
    case 'list': return (b.title ? clean(b.title) + ': ' : '') + (b.items || []).map(clean).join('; ');
    case 'table': return [b.head, ...(b.rows || [])].filter(Boolean).map(r => r.map(clean).join(' | ')).join(' / ');
    case 'compare': return `${clean(b.a?.title)}: ${clean(b.a?.text)} | ${clean(b.b?.title)}: ${clean(b.b?.text)}`;
    case 'timeline': return (b.items || []).map(i => `${clean(i.age)}: ${clean(i.text)}`).join('; ');
    case 'flow': return (b.title ? clean(b.title) + ': ' : '') + flow(b.steps);
    case 'law': return `${clean(b.law)} סעיף ${clean(b.section)}: ${clean(b.text)}`;
    case 'cards': return (b.items || []).map(i => `${clean(i.front)}: ${clean(i.back)}`).join('; ');
    default: return '';
  }
}
// מילים לחיפוש: בלי ניקוד ובלי אותיות שימוש נפוצות בתחילת מילה
const STOP = new Set(['של', 'את', 'על', 'עם', 'מה', 'זה', 'זו', 'או', 'גם', 'כי', 'אם', 'לא', 'יש', 'אין', 'הוא', 'היא', 'הם', 'איך', 'למה', 'מתי', 'האם', 'בין', 'כל', 'אחרי', 'לפני']);
export function terms(s) {
  return [...new Set(String(s).toLowerCase().replace(/[֑-ׇ]/g, '').split(/[^\p{L}\p{N}]+/u)
    .filter(w => w.length > 1 && !STOP.has(w)).map(w => w.length > 3 ? w.replace(/^[והבלמש]/, '') : w))];
}
