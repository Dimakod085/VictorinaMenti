'use strict';
// Общая логика вопросов и баллов: используется и локальным сервером, и функциями Vercel.

const MAX_POINTS = 10;
const MIN_POINTS = 1;

/* ---------- вопросы ---------- */

const SAMPLE = {
  autoEnd: true,
  questions: [
    { text: 'Что означает аббревиатура STEM?', options: ['Спорт, торговля, экономика, медиа', 'Наука, технологии, инженерия, математика', 'Системы, связь, электроника, механика', 'Статистика, тесты, эксперименты, моделирование'], correct: 1, seconds: 20 },
    { text: 'Какая архитектура нейросетей лежит в основе современных больших языковых моделей?', options: ['Свёрточные сети', 'Трансформеры', 'Деревья решений', 'Метод опорных векторов'], correct: 1, seconds: 20 },
    { text: 'Как называется процесс, в котором нейросеть подбирает свои параметры на примерах?', options: ['Обучение', 'Компиляция', 'Шифрование', 'Дефрагментация'], correct: 0, seconds: 15 },
  ],
};

const TYPES = ['choice', 'text', 'poll', 'scale', 'cloud', 'open'];
const SCORED = { choice: true, text: true };
const hasOptions = (type) => type === 'choice' || type === 'poll';

const str = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').slice(0, n);

const LOGO_RE = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const LOGO_POS = ['tl', 'tc', 'tr', 'bl', 'bc', 'br'];
const LOGO_MAX = 600000;

function cleanSettings(s) {
  s = s || {};
  const logo = typeof s.logo === 'string' && s.logo.length <= LOGO_MAX && LOGO_RE.test(s.logo) ? s.logo : '';
  let size = Math.round(Number(s.logoSize));
  if (!Number.isFinite(size)) size = 10;
  return { logo, logoPos: LOGO_POS.includes(s.logoPos) ? s.logoPos : 'tr', logoSize: Math.min(30, Math.max(3, size)) };
}

const logoHash = (dataUrl) => require('crypto').createHash('md5').update(dataUrl).digest('hex').slice(0, 10);

// данные логотипа для участников (без самой картинки)
function logoMeta(settings, hash) {
  if (!settings || !settings.logo) return null;
  return { v: hash || logoHash(settings.logo), pos: settings.logoPos, size: settings.logoSize };
}

function logoBytes(dataUrl) {
  const m = /^data:(image\/[a-z]+);base64,(.*)$/.exec(dataUrl || '');
  return m ? { type: m[1], buf: Buffer.from(m[2], 'base64') } : null;
}

function cleanQuiz(j) {
  const src = Array.isArray(j && j.questions) ? j.questions : [];
  const questions = src.slice(0, 100).map((q) => {
    const type = TYPES.includes(q && q.type) ? q.type : 'choice';
    let options = [];
    if (hasOptions(type)) {
      options = (Array.isArray(q && q.options) ? q.options : []).slice(0, 8).map((o) => str(o, 400));
      while (options.length < 2) options.push('');
    }
    let correct = Number.isInteger(q && q.correct) ? q.correct : -1;
    if (type !== 'choice' || correct < -1 || correct >= options.length) correct = -1;
    let seconds = Math.round(Number(q && q.seconds));
    if (!Number.isFinite(seconds)) seconds = 20;
    seconds = Math.min(180, Math.max(5, seconds));
    const out = { type, text: str(q && q.text, 1000), options, correct, seconds };
    if (type === 'text') {
      out.accept = (Array.isArray(q && q.accept) ? q.accept : []).slice(0, 10).map((a) => str(a, 100));
    }
    if (type === 'scale') {
      let max = Math.round(Number(q && q.max));
      if (!Number.isFinite(max)) max = 5;
      out.max = Math.min(10, Math.max(3, max));
      out.lo = str(q && q.lo, 40);
      out.hi = str(q && q.hi, 40);
    }
    return out;
  });
  return { questions, autoEnd: !(j && j.autoEnd === false), settings: cleanSettings(j && j.settings) };
}

function validateQuiz(z) {
  if (!z.questions.length) return { error: 'Добавьте хотя бы один вопрос', code: 'v_none' };
  for (let i = 0; i < z.questions.length; i++) {
    const q = z.questions[i];
    const n = i + 1;
    if (!q.text.trim()) return { error: `Вопрос ${n}: нет текста вопроса`, code: 'v_notext', n };
    if (hasOptions(q.type) && q.options.filter((o) => o.trim()).length < 2) return { error: `Вопрос ${n}: нужно минимум 2 варианта ответа`, code: 'v_few', n };
    if (q.type === 'choice' && (q.correct < 0 || !q.options[q.correct].trim())) return { error: `Вопрос ${n}: не отмечен верный ответ`, code: 'v_nocorrect', n };
    if (q.type === 'text' && !q.accept.some((a) => a.trim())) return { error: `Вопрос ${n}: укажите верный ответ`, code: 'v_noaccept', n };
  }
  return null;
}

// убирает пустые варианты и пересчитывает номер верного
function compactQuestion(q) {
  const out = { type: q.type, text: q.text.trim(), options: [], correct: -1, accept: [], seconds: q.seconds };
  if (hasOptions(q.type)) {
    const map = [];
    q.options.forEach((o, i) => {
      if (o.trim()) { map[i] = out.options.length; out.options.push(o.trim()); }
    });
    if (q.type === 'choice') out.correct = map[q.correct];
  } else if (q.type === 'scale') {
    out.max = q.max;
    out.lo = q.lo.trim();
    out.hi = q.hi.trim();
    for (let i = 1; i <= q.max; i++) out.options.push(String(i));
  } else if (q.type === 'text') {
    out.accept = q.accept.map((a) => a.trim()).filter(Boolean);
  }
  return out;
}

// то, что видят участники во время вопроса (без верных ответов)
function publicQuestion(q) {
  const o = { type: q.type, text: q.text, options: q.options, seconds: q.seconds };
  if (q.type === 'scale') { o.max = q.max; o.lo = q.lo; o.hi = q.hi; }
  return o;
}

/* ---------- ответы ---------- */

// нормализация для сравнения: регистр, ё/е, пробелы и знаки препинания не важны
function normText(s) {
  return String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s.,!?;:"'«»()\[\]{}\-–—_]+/g, ' ').trim();
}

function cleanText(s, n) {
  return String(s || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}

function cleanWords(s) {
  const out = [];
  for (const part of String(s || '').split(/[\n,;]+/)) {
    const w = cleanText(part, 30).toLowerCase();
    if (w && !out.includes(w)) out.push(w);
    if (out.length >= 3) break;
  }
  return out;
}

// разбор ответа участника: {choice} | {text} | {words} или null, если ответ некорректный
function parseAnswer(q, body) {
  if (q.type === 'choice' || q.type === 'poll' || q.type === 'scale') {
    const c = body.choice;
    return Number.isInteger(c) && c >= 0 && c < q.options.length ? { choice: c } : null;
  }
  if (q.type === 'text') {
    const t = cleanText(body.text, 100);
    return t ? { text: t } : null;
  }
  if (q.type === 'cloud') {
    const w = cleanWords(body.text);
    return w.length ? { words: w } : null;
  }
  const t = cleanText(body.text, 200);
  return t ? { text: t } : null;
}

function isCorrectText(q, s) {
  const k = normText(s);
  return !!k && q.accept.some((a) => normText(a) === k);
}

// оценка: correct = true/false для квизов, null для опросов; points только за верный
function grade(q, ans, ms, limitMs) {
  if (q.type === 'choice') {
    const ok = ans.choice === q.correct;
    return { correct: ok, points: ok ? calcPoints(ms, limitMs) : 0 };
  }
  if (q.type === 'text') {
    const ok = isCorrectText(q, ans.text);
    return { correct: ok, points: ok ? calcPoints(ms, limitMs) : 0 };
  }
  return { correct: null, points: 0 };
}

// какие поля счётчика увеличить при ответе: [[поле, +n], ...]; ключи как в хэше Redis
function countFields(q, ans, ok) {
  const f = [['a', 1]];
  if (ans.choice != null) f.push(['o' + ans.choice, 1]);
  if (ok) f.push(['c', 1]);
  if (q.type === 'text') f.push(['x:' + normText(ans.text), 1]);
  if (ans.words) ans.words.forEach((w) => f.push(['w:' + w, 1]));
  return f;
}

// итоги вопроса из счётчиков c ({поле: число}) и списка открытых ответов
function buildResult(q, c, texts) {
  const n = (k) => Number(c[k]) || 0;
  const r = {};
  if (q.type === 'choice' || q.type === 'poll' || q.type === 'scale') r.counts = q.options.map((_, i) => n('o' + i));
  if (q.type === 'choice' || q.type === 'text') r.correctCount = n('c');
  if (q.type === 'scale') {
    const tot = r.counts.reduce((a, b) => a + b, 0);
    r.avg = tot ? Math.round(r.counts.reduce((a, v, i) => a + v * (i + 1), 0) / tot * 10) / 10 : null;
  }
  if (q.type === 'text') {
    r.top = Object.keys(c).filter((k) => k.startsWith('x:')).map((k) => ({ t: k.slice(2), n: n(k), ok: isCorrectText(q, k.slice(2)) }))
      .sort((a, b) => b.n - a.n || a.t.localeCompare(b.t)).slice(0, 12);
  }
  if (q.type === 'cloud') {
    r.words = Object.keys(c).filter((k) => k.startsWith('w:')).map((k) => ({ w: k.slice(2), n: n(k) }))
      .sort((a, b) => b.n - a.n || a.w.localeCompare(b.w)).slice(0, 60);
  }
  if (q.type === 'open') r.texts = (texts || []).slice(-60).reverse();
  return r;
}

function calcPoints(ms, limitMs) {
  const ratio = Math.min(1, Math.max(0, ms / limitMs));
  return Math.round(MAX_POINTS - (MAX_POINTS - MIN_POINTS) * ratio);
}

function cleanName(s) {
  return String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40);
}


module.exports = {
  MAX_POINTS, MIN_POINTS, SAMPLE, TYPES, SCORED, cleanSettings, logoHash, logoMeta, logoBytes, cleanQuiz, validateQuiz, compactQuestion, publicQuestion,
  parseAnswer, grade, countFields, buildResult, isCorrectText, normText, calcPoints, cleanName,
};
