import { BUTTON_DOES_NOTHING, BUTTON_PRESSES } from './button.js';
import { escapeForPage, titleOfAScript } from './settings-page.js';

const PRESS_IN_WORDS = { shortPress: 'Short press', doublePress: 'Double press', hold: 'Press and hold' };

/**
 * The row on a script's card that says which press starts it. Picking a press
 * there changes the button, so nobody has to go to another tab for it. A
 * script that does not use the button has no such row.
 */
export function drawWhatStartsAScript(name, button, { whatEachScriptDoesWithTheButton: doesWithTheButton = {}, scriptWords }) {
  const presses = BUTTON_PRESSES.filter((press) => Object.hasOwn(button ?? {}, press));
  const itsPresses = presses.filter((press) => button[press] === name);
  if (presses.length === 0 || (itsPresses.length === 0 && doesWithTheButton?.[name] !== 'uses the button')) return '';
  const startsSomethingElse = (press) => button[press] !== name && button[press] !== BUTTON_DOES_NOTHING;
  const pressInWords = (press) => PRESS_IN_WORDS[press] + (startsSomethingElse(press) ? ` (now: ${titleOfAScript(button[press], scriptWords)})` : '');
  const several = itsPresses.length > 1 ? [`<option value="" selected>${itsPresses.map((press) => PRESS_IN_WORDS[press]).join(' and ')}</option>`] : [];
  const drawPress = (press) => `<option value="${press}"${itsPresses.length === 1 && itsPresses[0] === press ? ' selected' : ''}>${escapeForPage(pressInWords(press))}</option>`;
  const options = [...several, ...presses.map(drawPress), `<option value="${BUTTON_DOES_NOTHING}"${itsPresses.length === 0 ? ' selected' : ''}>No press</option>`];
  return `<div class="setting" data-starts="${escapeForPage(name)}"><span>Starts with<small>The press of the button that starts it.</small></span><select aria-label="Starts with">${options.join('')}</select></div>`;
}
