/* Общие наборы классов Tailwind для экрана ведущего и телефона (стиль Beyim Ustaz). */
(function () {
'use strict';

const btnBase = 'cursor-pointer border-2 font-bold transition duration-150 active:scale-[0.98] disabled:opacity-45 disabled:cursor-not-allowed disabled:shadow-none';
const btnKinds = {
  default: 'border-line bg-white text-brand hover:border-accent hover:bg-tint',
  primary: 'border-transparent bg-grad text-white shadow-btn hover:brightness-110',
  danger: 'border-bad/40 bg-white text-bad hover:bg-[#fff3f4]',
  bar: 'border-line bg-white text-brand hover:border-accent hover:bg-tint',
  barPrimary: 'border-transparent bg-grad text-white shadow-btn hover:brightness-110',
  barDanger: 'border-bad/40 bg-white text-bad hover:bg-[#fff3f4]',
};
const btnSizes = {
  md: 'rounded-xl px-[1.4em] py-[0.7em] text-base',
  sm: 'rounded-xl px-[0.9em] py-[0.5em] text-[0.9rem]',
  block: 'rounded-xl p-4 text-[1.1rem] w-full',
};

// цвета вариантов ответа A…H (полные имена классов, чтобы Tailwind их нашёл)
const optBg = ['bg-teal', 'bg-blue', 'bg-c4', 'bg-orange', 'bg-pink', 'bg-c5', 'bg-c6', 'bg-c7'];

window.UI = {
  btn(kind, size) { return [btnBase, btnKinds[kind || 'default'], btnSizes[size || 'md']].join(' '); },
  optBg,
  field: 'rounded-xl border-2 border-line bg-white text-ink placeholder:text-[#94a0ae] focus:border-accent focus:shadow-[0_0_0_4px_rgba(24,153,157,0.14)] focus:outline-none',
  fieldFull: 'w-full px-[0.9em] py-[0.7em]',
  err: 'min-h-[1.3em] font-bold text-bad',
  h1: 'font-display font-extrabold leading-[1.12] tracking-tight text-balance',
  brand: 'inline-flex items-center gap-3 whitespace-nowrap',
  tickBar: 'relative overflow-hidden bg-[#dbe5ee]',
  letter: 'grid shrink-0 place-items-center font-display font-extrabold',
  logo: 'logo-nis.png',
};
})();
