// What runs in the browser on the settings page. The functions here are
// written into the page as they are, so the tests can run the same ones.

/**
 * What to save when a place of an event (a face, an icon in the top row,
 * big text) is switched on or off. A place switched back on gets what it
 * had before it was switched off; only one that never had anything gets
 * the first in the list.
 *   valuesNow     { face, topRow } as the page shows them now
 *   firstChoices  { face, topRow } the first in each list
 *   remembered    { face, topRow } what this event had before, while the page is open
 * Gives { changes: [{ option, value }], remembered }.
 */
export function changesWhenAPlaceIsSwitched(place, isOn, { valuesNow, firstChoices, remembered }) {
  const rememberWhatIsThere = (...places) => ({ ...remembered, ...Object.fromEntries(places.filter((name) => valuesNow[name]).map((name) => [name, valuesNow[name]])) });
  if (place === 'bigText' && isOn) {
    return { changes: [{ option: 'face', value: '' }, { option: 'topRow', value: '' }, { option: 'bigText', value: true }], remembered: rememberWhatIsThere('face', 'topRow') };
  }
  if (place === 'bigText') return { changes: [{ option: 'bigText', value: false }], remembered };
  if (!isOn) return { changes: [{ option: place, value: '' }], remembered: rememberWhatIsThere(place) };
  return { changes: [{ option: place, value: remembered[place] || firstChoices[place] || '' }, { option: 'bigText', value: false }], remembered };
}

/**
 * What to save when a box changes. An event cannot be urgent and also wait
 * until nothing else is going on, so switching one on switches the other off,
 * and the note says so.
 *   valueOf(path)  the value a box on the page has now
 * Gives { changes: [{ path, value }], note }.
 */
export function changesWhenABoxChanges(path, value, valueOf) {
  const OPPOSITE = {
    urgent: ['onlyWhenNothingElse', '"Only when nothing else" is off now: an urgent event shows over everything.'],
    onlyWhenNothingElse: ['urgent', '"Urgent" is off now: an event that waits until nothing else is going on cannot be urgent.'],
  };
  const [section, event, option] = path;
  const opposite = section === 'events' && value === true ? OPPOSITE[option] : null;
  if (!opposite || valueOf(['events', event, opposite[0]]) !== true) return { changes: [{ path, value }], note: '' };
  return { changes: [{ path, value }, { path: ['events', event, opposite[0]], value: false }], note: opposite[1] };
}

/**
 * What to save when a press is picked on a script's card. The press starts
 * this script from now on, and its other presses start nothing. The note says
 * so when that takes the press away from another script.
 *   press           shortPress, doublePress, hold or nothing
 *   button          { shortPress, ... } what each press starts now
 *   titleOf(name)   what a script is called on the page
 * Gives { changes: [{ path, value }], note }.
 */
export function changesWhenAScriptGetsAPress(script, press, button, titleOf) {
  const NOTHING = 'nothing';
  const before = button[press];
  const toStartNothing = Object.keys(button).filter((other) => other !== press && button[other] === script);
  const changes = toStartNothing.map((other) => ({ path: ['button', other], value: NOTHING }));
  if (press === NOTHING) return { changes, note: '' };
  const isTakenAway = before !== NOTHING && before !== script && !Object.keys(button).some((other) => other !== press && button[other] === before);
  const note = isTakenAway ? 'No press starts "' + titleOf(before) + '" now.' : '';
  return { changes: [...changes, { path: ['button', press], value: script }], note };
}

/** The tab to open: the one asked for, or the first when there is no such tab. */
export const whichTabToOpen = (wanted, tabs) => (tabs.includes(wanted) ? wanted : tabs[0]);

/** The value of a box as it is saved. An empty number box, or one that is not a number, gives null, which is refused: it is never taken as 0. */
export function valueOfABox(kind, { value, checked }) {
  if (kind === 'yes-no') return checked;
  if (kind !== 'number') return value;
  return value.trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}

export const SCRIPT_FOR_THE_PAGE = `
  ${changesWhenAPlaceIsSwitched}
  ${valueOfABox}
  ${changesWhenABoxChanges}
  ${changesWhenAScriptGetsAPress}
  const whichTabToOpen = ${whichTabToOpen};
  const settings = document.getElementById('settings');
  const newVersionPlace = document.getElementById('new-version-place');
  let newVersionNotice = newVersionPlace.innerHTML;
  let rememberedForEachEvent = {};
  let noteGoesAway = null;
  const say = (text, kind) => {
    const note = document.getElementById('settings-saved');
    note.textContent = text;
    note.className = kind;
    clearTimeout(noteGoesAway);
    noteGoesAway = setTimeout(() => { note.className = ''; }, kind === 'saved' ? 2000 : 9000);
  };
  const pathOf = (setting) => JSON.parse(setting.dataset.path);

  let openTab = globalThis.location?.hash.slice(1); // so a reload keeps the tab, and a link can open one
  function showTheTab(wanted) {
    const names = [...settings.querySelectorAll('[data-tab]')];
    openTab = whichTabToOpen(wanted, names.map((name) => name.dataset.tab));
    for (const name of names) name.setAttribute('aria-selected', name.dataset.tab === openTab);
    for (const panel of settings.querySelectorAll('[data-panel]')) panel.hidden = panel.dataset.panel !== openTab;
  }

  async function showTheSettingsAsTheyAreNow() {
    const tabWithFocus = document.activeElement?.dataset?.tab;
    const open = [...settings.querySelectorAll('details[open]')].map((details) => details.dataset.name);
    const page = await (await fetch('/')).text();
    const fresh = new DOMParser().parseFromString(page, 'text/html');
    settings.innerHTML = fresh.getElementById('settings').innerHTML;
    for (const details of settings.querySelectorAll('details')) details.open = open.includes(details.dataset.name);
    listenToTheBoxes();
    showTheTab(openTab);
    if (tabWithFocus) settings.querySelector('[data-tab="' + tabWithFocus + '"]')?.focus({ preventScroll: true });
    const freshNotice = fresh.getElementById('new-version-place').innerHTML;
    if (freshNotice !== newVersionNotice) newVersionPlace.innerHTML = freshNotice;
    newVersionNotice = freshNotice;
  }

  const valueOnThePage = (path) => {
    const box = settings.querySelector('.setting[data-path="' + CSS.escape(JSON.stringify(path)) + '"] :is(input, select)');
    return box ? valueOfABox(box.closest('.setting').dataset.kind, box) : undefined;
  };

  async function save(changes, note = '') {
    const reply = await fetch('/settings', { method: 'POST', body: JSON.stringify({ changes }) });
    const result = await reply.json();
    say(result.ok ? ['Saved.', note].filter(Boolean).join(' ') : result.message, result.ok ? 'saved' : 'refused');
    await showTheSettingsAsTheyAreNow();
    if (result.ok) setTimeout(showTheSettingsAsTheyAreNow, 1500);
  }

  function showOnlyThePartsThatApply(event) {
    const placeIsOn = (place) => event.querySelector('[data-place="' + place + '"]').checked;
    for (const part of event.querySelectorAll('[data-where-part]')) part.hidden = !placeIsOn(part.dataset.wherePart);
    const onlyInTheTopRow = !placeIsOn('face') && !placeIsOn('bigText');
    for (const part of event.querySelectorAll('[data-only-with-a-face]')) part.hidden = onlyInTheTopRow;
    for (const part of event.querySelectorAll('[data-not-with-big-text]')) part.hidden = placeIsOn('bigText');
  }

  function saveAPlace(event, place, isOn) {
    const name = event.dataset.name;
    const list = (option) => event.querySelector('[data-where-part="' + option + '"] select');
    const valueOf = (option) => (list(option) ? list(option).value : '');
    const firstOf = (option) => (list(option) ? [...list(option).options].map((choice) => choice.value).find((value) => value) || '' : '');
    const { changes, remembered } = changesWhenAPlaceIsSwitched(place, isOn, {
      valuesNow: { face: valueOf('face'), topRow: valueOf('topRow') },
      firstChoices: { face: firstOf('face'), topRow: firstOf('topRow') },
      remembered: rememberedForEachEvent[name] || {},
    });
    rememberedForEachEvent = { ...rememberedForEachEvent, [name]: remembered };
    save(changes.map(({ option, value }) => ({ path: ['events', name, option], value })));
  }

  function saveThePressOfAScript(script, press) {
    const presses = ['shortPress', 'doublePress', 'hold'].map((name) => [name, valueOnThePage(['button', name])]).filter(([, value]) => value !== undefined);
    const titleOf = (name) => settings.querySelector('[data-starts="' + CSS.escape(name) + '"]')?.closest('.card').querySelector('h3').textContent ?? name;
    const { changes, note } = changesWhenAScriptGetsAPress(script, press, Object.fromEntries(presses), titleOf);
    if (changes.length) save(changes, note);
  }

  function listenToTheBoxes() {
    for (const row of settings.querySelectorAll('[data-starts]')) {
      const list = row.querySelector('select');
      list.onchange = () => { if (list.value) saveThePressOfAScript(row.dataset.starts, list.value); };
    }
    for (const setting of settings.querySelectorAll('.setting[data-path]')) {
      const input = setting.querySelector('input, select');
      if (input.dataset.place) continue;
      input.onchange = () => {
        const { changes, note } = changesWhenABoxChanges(pathOf(setting), valueOfABox(setting.dataset.kind, input), valueOnThePage);
        save(changes, note);
      };
    }
    for (const event of settings.querySelectorAll('details[data-name]')) {
      if (!event.querySelector('[data-place]')) continue;
      showOnlyThePartsThatApply(event);
      for (const toggle of event.querySelectorAll('[data-place]')) {
        toggle.onchange = () => {
          showOnlyThePartsThatApply(event);
          saveAPlace(event, toggle.dataset.place, toggle.checked);
        };
      }
    }
  }
  settings.onclick = ({ target }) => {
    if (!target.dataset.tab) return;
    showTheTab(target.dataset.tab);
    history.replaceState(null, '', '#' + openTab);
  };
  globalThis.onhashchange = () => showTheTab(location.hash.slice(1));
  listenToTheBoxes();
  showTheTab(openTab);
  const isChangingSomething = () => settings.contains(document.activeElement) && !document.activeElement.dataset.tab;
  setInterval(() => { if (!isChangingSomething()) showTheSettingsAsTheyAreNow(); }, 5000);`;
