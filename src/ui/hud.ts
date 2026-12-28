import type { GameState } from '../game/state';
import { remainingBalls } from '../game/rules';

export function createHud(container: HTMLElement): {
  update: (state: GameState) => void;
  setMessage: (msg: string) => void;
  onNewGame: (cb: () => void) => void;
  onOpenStore: (cb: () => void) => void;
  onMenu: (cb: () => void) => void;
  root: HTMLElement;
} {
  const root = document.createElement('div');
  root.style.cssText = `
    position: absolute; top: 0; left: 0; right: 0;
    display: flex; justify-content: space-between; align-items: flex-start;
    padding: 12px; pointer-events: none; font-family: system-ui, sans-serif;
    color: #fff; z-index: 10;
  `;

  // Left panel: players
  const playersPanel = document.createElement('div');
  playersPanel.style.cssText = `
    background: rgba(0,0,0,0.7); border-radius: 10px; padding: 10px 14px;
    pointer-events: auto; min-width: 180px;
  `;

  // Right panel: buttons + message
  const rightPanel = document.createElement('div');
  rightPanel.style.cssText = `
    display: flex; flex-direction: column; gap: 8px; align-items: flex-end;
    pointer-events: auto;
  `;

  const msgBox = document.createElement('div');
  msgBox.style.cssText = `
    background: rgba(0,0,0,0.7); border-radius: 10px; padding: 8px 14px;
    max-width: 320px; font-size: 14px; text-align: right;
  `;

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display: flex; gap: 8px;';

  function makeBtn(label: string, cb: () => void): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    b.style.cssText = `
      background: #2a6a3a; color: #fff; border: none; border-radius: 6px;
      padding: 6px 12px; cursor: pointer; font-size: 13px; font-weight: 600;
    `;
    b.onmouseenter = () => (b.style.background = '#3a8a4a');
    b.onmouseleave = () => (b.style.background = '#2a6a3a');
    b.onclick = cb;
    return b;
  }

  let newGameCb: () => void = () => {};
  let storeCb: () => void = () => {};
  let menuCb: () => void = () => {};

  const newGameBtn = makeBtn('New Game', () => newGameCb());
  const storeBtn = makeBtn('Store', () => storeCb());
  const menuBtn = makeBtn('Menu', () => menuCb());
  btnRow.append(newGameBtn, storeBtn, menuBtn);

  rightPanel.append(msgBox, btnRow);
  root.append(playersPanel, rightPanel);
  container.appendChild(root);

  function playerRow(p: GameState['players'][0], active: boolean): HTMLElement {
    const row = document.createElement('div');
    row.style.cssText = `
      display: flex; justify-content: space-between; gap: 12px; align-items: center;
      padding: 4px 6px; border-radius: 6px; margin-bottom: 4px;
      background: ${active ? 'rgba(42,106,58,0.6)' : 'transparent'};
    `;
    const groupLabel = p.group === 'open' ? '—' : p.group === 'solids' ? 'Solids' : 'Stripes';
    row.innerHTML = `
      <div>
        <div style="font-weight:700; font-size:14px;">${p.name}${active ? ' ●' : ''}</div>
        <div style="font-size:11px; opacity:0.8;">${groupLabel}</div>
      </div>
      <div style="font-weight:700; color:#ffd700; font-size:14px;">${p.wallet} <span style="font-size:10px;">coins</span></div>
    `;
    return row;
  }

  function update(state: GameState): void {
    playersPanel.innerHTML = '';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:11px; opacity:0.6; margin-bottom:6px; text-transform:uppercase; letter-spacing:1px;';
    title.textContent = state.tableOpen ? 'Table Open' : 'Groups Assigned';
    playersPanel.appendChild(title);
    playersPanel.appendChild(playerRow(state.players[0], state.currentPlayer === 0 && state.phase !== 'gameover'));
    playersPanel.appendChild(playerRow(state.players[1], state.currentPlayer === 1 && state.phase !== 'gameover'));

    // Remaining balls indicator for current player
    const cp = state.players[state.currentPlayer];
    if (!state.tableOpen && cp.group !== 'open' && state.phase !== 'gameover') {
      const remaining = remainingBalls(state.pocketedEver, cp.group);
      const rem = document.createElement('div');
      rem.style.cssText = 'font-size:11px; opacity:0.7; margin-top:6px;';
      rem.textContent = `${cp.name}: ${remaining.length} ball(s) left before 8`;
      playersPanel.appendChild(rem);
    }
  }

  return {
    update,
    setMessage: (msg: string) => {
      msgBox.textContent = msg;
    },
    onNewGame: (cb) => (newGameCb = cb),
    onOpenStore: (cb) => (storeCb = cb),
    onMenu: (cb) => (menuCb = cb),
    root,
  };
}
