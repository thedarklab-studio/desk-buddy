/** The tabs of the settings page: a row of names, and under it the one that is open. A tab with nothing in it is left out. */
export function drawTheTabs(tabs) {
  const used = tabs.filter(({ content }) => content);
  if (used.length === 0) return '';
  const drawName = ({ id, name }, place) => `<button type="button" role="tab" id="tab-${id}" data-tab="${id}" aria-controls="panel-${id}" aria-selected="${place === 0}">${name}</button>`;
  const drawPanel = ({ id, content }, place) => `<div role="tabpanel" id="panel-${id}" data-panel="${id}" aria-labelledby="tab-${id}"${place === 0 ? '' : ' hidden'}>\n${content}\n</div>`;
  return `<div id="tabs" role="tablist" aria-label="Settings">${used.map(drawName).join('')}</div>\n${used.map(drawPanel).join('\n')}`;
}
