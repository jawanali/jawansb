/* ===== THE CHANGELOG (/changelog; the version number at the top of every page opens it): what changed in each version, in a
   line each, newest first. What's new since the last version goes under "Next"; when a new version is named, that becomes it. */
const CHANGELOG = [
  {v: 'Next', l: [
    'INP: a voice memo says so when no sound is coming in, and no longer makes up words from silence.',
    'INP: take a tag off a passage by right-clicking it.',
    'INP: Put it back, in the graveyard, returns deleted words to where they were.',
    'EXPRO: today has one list, and New quest has the sorting buttons.',
    'Empty stars are easier to see.',
    'EXPRO calendar: short activities are always big enough to read, and nothing covers anything else.',
    'EXPRO: Done today can show one type at a time, like Today and Coming up.',
    'This changelog.']},
  {v: 'v0.1.1', d: 'December 27, 2026', l: [
    'INP: pick the level of each new line.',
    'INP: a new tag goes inside the page you make it on.']},
  {v: 'v0.1.0', d: 'December 27, 2026', l: [
    'The first beta.',
    'EXPRO: every task belongs to a day, and what is not done moves to the next one.',
    'INP: the Dochub is a list of ideas that open as pages, with tabs and a tree of tags.',
    'INP: tables, drawings and the Map.',
    'Fonts and live voice memo words no longer go through Google.']},
];
function renderLog() {
  $('pgLog').innerHTML = `<h2>Changelog</h2>${CHANGELOG.map(x => `<section><h3>${x.v}${x.d ? `<small>${x.d}</small>` : ''}</h3><ul>${x.l.map(t => `<li>${t}</li>`).join('')}</ul></section>`).join('')}`;
}
