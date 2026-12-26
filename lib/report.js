'use strict';
// Таблицы для выгрузки результатов в Excel.
// data = { questions: [{type, text, options, correct(индекс или -1), accept[]}], players: [{name, score, timeMs, answers: [null | {choice, text, correct, points, ms}]}] }
const { buildXlsx } = require('./xlsx');
const { normText } = require('./quiz');

const L = {
  ru: {
    rating: 'Рейтинг', answers: 'Ответы участников', questions: 'Вопросы',
    place: 'Место', name: 'Участник', score: 'Баллы', right: 'Верных ответов', given: 'Ответов дано', time: 'Время верных ответов, с',
    n: '№', q: 'Вопрос', type: 'Тип', answer: 'Ответ', ok: 'Верно', pts: 'Баллы', sec: 'Время ответа, с',
    yes: 'Да', no: 'Нет', none: 'нет ответа', correctAns: 'Верный ответ', answered: 'Ответили', rightN: 'Верно', pct: '% верных', avgT: 'Среднее время верных, с', sum: 'Итог',
    avg: 'среднее', total: 'Всего участников',
    t: { choice: 'Выбор ответа', text: 'Ввод ответа', poll: 'Опрос', scale: 'Шкала', cloud: 'Облако слов', open: 'Открытый вопрос' },
  },
  kk: {
    rating: 'Рейтинг', answers: 'Қатысушылар жауаптары', questions: 'Сұрақтар',
    place: 'Орын', name: 'Қатысушы', score: 'Балл', right: 'Дұрыс жауап', given: 'Берілген жауап', time: 'Дұрыс жауап уақыты, с',
    n: '№', q: 'Сұрақ', type: 'Түрі', answer: 'Жауап', ok: 'Дұрыс', pts: 'Балл', sec: 'Жауап уақыты, с',
    yes: 'Иә', no: 'Жоқ', none: 'жауап жоқ', correctAns: 'Дұрыс жауап', answered: 'Жауап берді', rightN: 'Дұрыс', pct: 'Дұрыс, %', avgT: 'Дұрыстардың орташа уақыты, с', sum: 'Қорытынды',
    avg: 'орташа', total: 'Барлық қатысушы',
    t: { choice: 'Жауап таңдау', text: 'Жауапты енгізу', poll: 'Сауалнама', scale: 'Шкала', cloud: 'Сөздер бұлты', open: 'Ашық сұрақ' },
  },
};

const sec = (ms) => (ms == null ? '' : Math.round(ms / 100) / 10);
const OPT = 'ABCDEFGH';

function answerText(q, a) {
  if (!a) return '';
  if (a.choice != null) return q.type === 'scale' ? String(a.choice + 1) : `${OPT[a.choice]}) ${q.options[a.choice] || ''}`;
  return a.text || '';
}

function correctText(q) {
  if (q.type === 'choice') return q.correct >= 0 ? `${OPT[q.correct]}) ${q.options[q.correct]}` : '';
  if (q.type === 'text') return (q.accept || []).join(' / ');
  return '';
}

function questionSummary(q, answers, l) {
  const got = answers.filter(Boolean);
  if (q.type === 'choice' || q.type === 'poll') {
    return q.options.map((o, i) => `${OPT[i]}: ${got.filter((a) => a.choice === i).length}`).join('; ');
  }
  if (q.type === 'scale') {
    if (!got.length) return '';
    const avg = got.reduce((s, a) => s + a.choice + 1, 0) / got.length;
    return `${l.avg}: ${(Math.round(avg * 10) / 10).toString().replace('.', ',')}`;
  }
  if (q.type === 'cloud' || q.type === 'text') {
    const c = new Map();
    got.forEach((a) => (q.type === 'cloud' ? String(a.text || '').split(', ') : [normText(a.text)]).forEach((w) => { if (w) c.set(w, (c.get(w) || 0) + 1); }));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([w, n]) => `${w} (${n})`).join('; ');
  }
  return '';
}

function buildReport(data, lang) {
  const l = L[lang] || L.ru;
  const qs = data.questions;
  const players = data.players.slice().sort((a, b) => b.score - a.score || a.timeMs - b.timeMs || a.name.localeCompare(b.name));
  const scoredIdx = qs.map((q, i) => (q.type === 'choice' || q.type === 'text' ? i : -1)).filter((i) => i >= 0);

  const rating = [[l.place, l.name, l.score, l.right, l.given, l.time]];
  players.forEach((p, i) => {
    const given = p.answers.filter(Boolean).length;
    const right = scoredIdx.filter((qi) => p.answers[qi] && p.answers[qi].correct === true).length;
    rating.push([i + 1, p.name, p.score, right, given, sec(p.timeMs)]);
  });

  const ans = [[l.name, l.n, l.q, l.type, l.answer, l.ok, l.pts, l.sec]];
  players.forEach((p) => {
    qs.forEach((q, qi) => {
      const a = p.answers[qi] || null;
      const st = a && a.correct === true ? 2 : a && a.correct === false ? 3 : 0;
      ans.push([p.name, qi + 1, q.text, l.t[q.type], a ? answerText(q, a) : l.none,
        { v: a && a.correct === true ? l.yes : a && a.correct === false ? l.no : '', s: st },
        a ? a.points : '', a ? sec(a.ms) : '']);
    });
  });

  const que = [[l.n, l.q, l.type, l.correctAns, l.answered, l.rightN, l.pct, l.avgT, l.sum]];
  qs.forEach((q, qi) => {
    const got = players.map((p) => p.answers[qi]).filter(Boolean);
    const scored = q.type === 'choice' || q.type === 'text';
    const right = got.filter((a) => a.correct === true);
    que.push([qi + 1, q.text, l.t[q.type], correctText(q), got.length, scored ? right.length : '',
      scored && got.length ? Math.round(right.length / got.length * 100) : '',
      scored && right.length ? sec(right.reduce((s, a) => s + a.ms, 0) / right.length) : '',
      questionSummary(q, got, l)]);
  });

  return buildXlsx([
    { name: l.rating, widths: [8, 34, 10, 14, 13, 22], rows: rating },
    { name: l.answers, widths: [30, 5, 48, 16, 40, 9, 9, 14], rows: ans },
    { name: l.questions, widths: [5, 52, 16, 30, 11, 9, 11, 22, 52], rows: que },
  ]);
}

module.exports = { buildReport };
