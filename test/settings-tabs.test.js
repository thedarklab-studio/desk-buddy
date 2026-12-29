import test from 'node:test';
import assert from 'node:assert/strict';
import { drawSettingsPage } from '../src/settings-page.js';
import { changesWhenAScriptGetsAPress, whichTabToOpen } from '../src/settings-page-in-the-browser.js';

const SETTINGS = {
  facePack: 'default',
  button: { shortPress: 'focus-timer', doublePress: 'nothing', hold: 'nothing', holdAfterSeconds: 1 },
  events: { done: { face: 'done', label: 'Done' } },
  scripts: { 'focus-timer': { on: true, focusMinutes: 30 }, 'tea-timer': { on: true }, weather: { on: true } },
  otherPrograms: { 'some-tool': { on: true } },
};
const CHOICES = { whatEachScriptDoesWithTheButton: { 'focus-timer': 'uses the button', 'tea-timer': 'uses the button', weather: 'does not use the button' } };
const pageWith = (changed = {}) => drawSettingsPage({ ...SETTINGS, ...changed }, { choices: CHOICES });
const tabsIn = (html) => [...html.split('<script>')[0].matchAll(/data-tab="([^"]+)"[^>]*>([^<]+)</g)].map(([, , name]) => name);
const panel = (html, id) => html.match(new RegExp(`data-panel="${id}".*?(?=<div role="tabpanel"|</section>)`, 's'))?.[0] ?? '';
const startsWith = (html, script) => html.match(new RegExp(`data-starts="${script}".*?</div>`, 's'))?.[0] ?? '';
const pickedIn = (row) => row.match(/ selected>([^<]*)</)?.[1];

test('the settings are in four tabs, and what he does is open first', () => {
  const html = pageWith();
  assert.deepEqual(tabsIn(html), ['What he does', 'Button', 'Faces', 'Programs']);
  assert.match(html, /data-tab="what-he-does"[^>]*aria-selected="true"/);
  assert.equal(html.split('<script>')[0].match(/aria-selected="true"/g).length, 1);
  assert.doesNotMatch(html.match(/<div role="tabpanel"[^>]*data-panel="what-he-does"[^>]*>/)[0], / hidden/);
  for (const id of ['button', 'faces', 'programs']) assert.match(html, new RegExp(`<div role="tabpanel"[^>]*data-panel="${id}"[^>]* hidden>`));
});

test('every setting is in the tab where it belongs', () => {
  const html = pageWith();
  assert.match(panel(html, 'what-he-does'), /Focus minutes/);
  assert.match(panel(html, 'button'), /Seconds before a press is a hold/);
  assert.match(panel(html, 'faces'), /Face pack.*<summary>Done/s);
  assert.match(panel(html, 'programs'), /Some tool/);
});

test('a tab with nothing in it is left out, and settings of somebody\'s own get a tab', () => {
  assert.deepEqual(tabsIn(drawSettingsPage({ facePack: 'default' })), ['Faces']);
  assert.deepEqual(tabsIn(drawSettingsPage({ facePack: 'default', lamp: { minutes: 5 } })), ['Faces', 'More']);
  assert.deepEqual(tabsIn(drawSettingsPage({})), []);
});

test('problems are above the tabs, so they show in every tab', () => {
  const html = drawSettingsPage(SETTINGS, { problems: [{ about: 'The script "weather"', text: 'could not start' }] });
  assert.ok(html.indexOf('id="problems"') < html.indexOf('id="tabs"'));
});

test('a card says which press starts it, and what a press starts now', () => {
  const html = pageWith();
  assert.equal(pickedIn(startsWith(html, 'focus-timer')), 'Short press');
  assert.equal(pickedIn(startsWith(html, 'tea-timer')), 'No press');
  assert.match(startsWith(html, 'tea-timer'), />Short press \(now: Focus timer\)</);
  assert.match(startsWith(html, 'tea-timer'), />Double press</);
});

test('a card has no press when the script does not use the button, or there is no button', () => {
  assert.equal(startsWith(pageWith(), 'weather'), '');
  assert.equal(startsWith(pageWith({ button: undefined }), 'focus-timer'), '');
  assert.doesNotMatch(startsWith(pageWith({ button: { shortPress: 'nothing' } }), 'focus-timer'), /value="hold"/, 'only the presses settings.json has');
});

test('a script with several presses shows them all', () => {
  const html = pageWith({ button: { ...SETTINGS.button, hold: 'focus-timer' } });
  assert.equal(pickedIn(startsWith(html, 'focus-timer')), 'Short press and Press and hold');
});

const BUTTON = { shortPress: 'focus-timer', doublePress: 'nothing', hold: 'nothing' };
const titleOf = (name) => ({ 'focus-timer': 'Focus timer', 'tea-timer': 'Tea timer' })[name];

test('picking a press on a card gives it to that script and says which script lost it', () => {
  assert.deepEqual(changesWhenAScriptGetsAPress('tea-timer', 'shortPress', BUTTON, titleOf), {
    changes: [{ path: ['button', 'shortPress'], value: 'tea-timer' }],
    note: 'No press starts "Focus timer" now.',
  });
  assert.deepEqual(changesWhenAScriptGetsAPress('tea-timer', 'hold', BUTTON, titleOf), { changes: [{ path: ['button', 'hold'], value: 'tea-timer' }], note: '' });
});

test('a script moves to the new press, and lets go of the old one', () => {
  assert.deepEqual(changesWhenAScriptGetsAPress('focus-timer', 'hold', BUTTON, titleOf), {
    changes: [{ path: ['button', 'shortPress'], value: 'nothing' }, { path: ['button', 'hold'], value: 'focus-timer' }],
    note: '',
  });
  assert.deepEqual(changesWhenAScriptGetsAPress('focus-timer', 'nothing', BUTTON, titleOf), { changes: [{ path: ['button', 'shortPress'], value: 'nothing' }], note: '' });
});

test('a script that keeps another press is not said to be without one', () => {
  assert.equal(changesWhenAScriptGetsAPress('tea-timer', 'shortPress', { ...BUTTON, hold: 'focus-timer' }, titleOf).note, '');
});

test('a tab that is not there opens the first one', () => {
  assert.equal(whichTabToOpen('faces', ['what-he-does', 'faces']), 'faces');
  assert.equal(whichTabToOpen('nonsense', ['what-he-does', 'faces']), 'what-he-does');
  assert.equal(whichTabToOpen('', ['faces']), 'faces');
});
