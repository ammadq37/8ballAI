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
    padding: 14px; pointer-events: none; font-family: system-ui, sans-serif;
    color: #fff; z-index: 10;
  `;

  // Left panel: players
  const playersPanel = document.createElement('div');
  playersPanel.style.cssText = `
    background: linear-gradient(160deg, rgba(30,24,18,0.92), rgba(12,10,8,0.92));
    border: 1px solid rgba(184,150,62,0.25);
    border-radius: 12px; padding: 12px 16px;
    pointer-events: auto; min-width: 200px;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    backdrop-filter: blur(6px);
  `;

  // Right panel: buttons + message
  const rightPanel = document.createElement('div');
  rightPanel.style.cssText = `
    display: flex; flex-direction: column; gap: 10px; align-items: flex-end;
    pointer-events: auto;
  `;

  const msgBox = document.createElement('div');
  msgBox.style.cssText = `
    background: linear-gradient(160deg, rgba(30,24,18,0.92), rgba(12,10,8,0.92));
    border: 1px solid rgba(184,150,62,0.25);
    border-radius: 12px; padding: 10px 16px;
    max-width: 340px; font-size: 14px; text-align: right;
    box-shadow: 0 4px 20px rgba(0,0,0,0.5);
    backdrop-filter: blur(6px);
    min-height: 20px;
  `;

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display: flex; gap: 8px;';

  function makeBtn(label: string, cb: () => void, variant: 'primary' | 'gold' | 'dark' = 'primary'): HTMLButtonElement {
    const b = document.createElement('button');
    b.textContent = label;
    const styles = {
      primary: { bg: 'linear-gradient(160deg,#2e7a42,#1e5a2e)', hover: 'linear-gradient(160deg,#3a9a52,#2e7a42)', border: 'rgba(90,200,120,0.3)' },
      gold: { bg: 'linear-gradient(160deg,#8a6a1a,#6a4e0e)', hover: 'linear-gradient(160deg,#aa8a2a,#8a6a1a)', border: 'rgba(255,215,0,0.3)' },
      dark: { bg: 'linear-gradient(160deg,#2a2a2e,#1a1a1e)', hover: 'linear-gradient(160deg,#3a3a40,#2a2a2e)', border: 'rgba(255,255,255,0.15)' },
    }[variant];
    b.style.cssText = `
      background: ${styles.bg}; color: #fff; border: 1px solid ${styles.border};
      border-radius: 8px; padding: 8px 14px; cursor: pointer;
      font-size: 13px; font-weight: 600;
      box-shadow: 0 2px 8px rgba(0,0,0,0.4);
    `;
    b.onmouseenter = () => (b.style.background = styles.hover);
    b.onmouseleave = () => (b.style.background = styles.bg);
    b.onclick = cb;
    return b;
  }

  let newGameCb: () => void = () => {};
  let storeCb: () => void = () => {};
  let menuCb: () => void = () => {};

  const newGameBtn = makeBtn('New Game', () => newGameCb(), 'primary');
  const storeBtn = makeBtn('Store', () => storeCb(), 'gold');
  const menuBtn = makeBtn('Menu', () => menuCb(), 'dark');
  btnRow.append(newGameBtn, storeBtn, menuBtn);

  rightPanel.append(msgBox, btnRow);
  root.append(playersPanel, rightPanel);
  container.appendChild(root);

  function playerRow(p: GameState['players'][0], active: boolean): HTMLElement {
    const row = document.createElement('div');
    row.style.cssText = `
      display: flex; justify-content: space-between; gap: 12px; align-items: center;
      padding: 6px 10px; border-radius: 8px; margin-bottom: 6px;
      background: ${active ? 'linear-gradient(90deg, rgba(46,122,66,0.5), rgba(46,122,66,0.15))' : 'transparent'};
      border: 1px solid ${active ? 'rgba(90,200,120,0.35)' : 'transparent'};
      transition: background 0.2s ease;
    `;
    const groupLabel = p.group === 'open' ? '—' : p.group === 'solids' ? 'Solids' : 'Stripes';
    // Mini ball icons showing group
    const ballIcon = p.group === 'solids' ? '●' : p.group === 'stripes' ? '◐' : '○';
    row.innerHTML = `
      <div>
        <div style="font-weight:700; font-size:14px; display:flex; align-items:center; gap:6px;">
          ${p.name}${active ? '<span style="color:#5ac878; font-size:10px;">●</span>' : ''}
        </div>
        <div style="font-size:11px; opacity:0.75; display:flex; align-items:center; gap:4px;">
          <span style="color:${p.group === 'solids' ? '#f2c218' : p.group === 'stripes' ? '#e8e8e8' : '#888'};">${ballIcon}</span>${groupLabel}
        </div>
      </div>
      <div style="font-weight:700; color:#ffd700; font-size:15px; text-shadow:0 0 8px rgba(255,215,0,0.3);">${p.wallet}<span style="font-size:10px; font-weight:400; opacity:0.7;"> c</span></div>
    `;
    return row;
  }

  function update(state: GameState): void {
    playersPanel.innerHTML = '';
    const title = document.createElement('div');
    title.style.cssText = 'font-size:10px; opacity:0.55; margin-bottom:8px; text-transform:uppercase; letter-spacing:2px; color:#b8963e;';
    title.textContent = state.tableOpen ? 'Table Open' : 'Groups Assigned';
    playersPanel.appendChild(title);
    playersPanel.appendChild(playerRow(state.players[0], state.currentPlayer === 0 && state.phase !== 'gameover'));
    playersPanel.appendChild(playerRow(state.players[1], state.currentPlayer === 1 && state.phase !== 'gameover'));

    // Remaining balls indicator for current player
    const cp = state.players[state.currentPlayer];
    if (!state.tableOpen && cp.group !== 'open' && state.phase !== 'gameover') {
      const remaining = remainingBalls(state.pocketedEver, cp.group);
      const rem = document.createElement('div');
      rem.style.cssText = 'font-size:11px; opacity:0.7; margin-top:8px; padding-top:8px; border-top:1px solid rgba(255,255,255,0.08);';
      // Show remaining balls as mini icons
      const ballDots = remaining.map((id) => {
        const isStripe = id >= 9;
        return `<span style="display:inline-block; width:10px; height:10px; border-radius:50%; margin-right:3px; vertical-align:middle;
          background:${isStripe ? 'linear-gradient(180deg,#f0f0f0 30%,#888 30%,#888 70%,#f0f0f0 70%)' : '#c8a828'};
          border:1px solid rgba(0,0,0,0.4);" title="Ball ${id}"></span>`;
      }).join('');
      rem.innerHTML = `<span style="opacity:0.8;">${cp.name}:</span> ${ballDots} <span style="opacity:0.6;">then 8</span>`;
      playersPanel.appendChild(rem);
    }
  }

  return {
    update,
    setMessage: (msg: string) => {
      msgBox.textContent = msg;
      msgBox.style.opacity = msg ? '1' : '0.5';
    },
    onNewGame: (cb) => (newGameCb = cb),
    onOpenStore: (cb) => (storeCb = cb),
    onMenu: (cb) => (menuCb = cb),
    root,
  };
}
