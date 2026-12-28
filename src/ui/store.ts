import type { GameState, Player } from '../game/state';
import { CLOTH_DESIGNS, CUE_DESIGNS } from '../data/cosmetics';
import { buyCloth, buyCue, equipCloth, equipCue } from '../game/economy';

export function createStore(
  container: HTMLElement,
  getState: () => GameState,
  onClose: () => void,
  onChange: () => void,
): { open: (playerIdx: 0 | 1) => void; close: () => void; isOpen: () => boolean } {
  const overlay = document.createElement('div');
  overlay.style.cssText = `
    position: absolute; inset: 0; background: rgba(0,0,0,0.85);
    display: none; z-index: 100; font-family: system-ui, sans-serif; color: #fff;
    overflow-y: auto; padding: 24px;
  `;

  const panel = document.createElement('div');
  panel.style.cssText = 'max-width: 900px; margin: 0 auto;';
  overlay.appendChild(panel);
  container.appendChild(overlay);

  let currentPlayerIdx: 0 | 1 = 0;
  let open = false;

  function player(): Player {
    return getState().players[currentPlayerIdx];
  }

  function render(): void {
    const p = player();
    panel.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:20px;">
        <h2 style="margin:0;">Store — ${p.name}</h2>
        <div style="font-size:20px; font-weight:700; color:#ffd700;">${p.wallet} coins</div>
      </div>
      <div id="store-msg" style="min-height:20px; margin-bottom:12px; color:#8f8;"></div>
      <h3>Table Cloth</h3>
      <div id="cloth-grid" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:12px; margin-bottom:24px;"></div>
      <h3>Cue Sticks</h3>
      <div id="cue-grid" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(160px,1fr)); gap:12px;"></div>
      <div style="margin-top:24px;">
        <button id="store-close" style="background:#2a6a3a;color:#fff;border:none;border-radius:6px;padding:10px 24px;font-size:15px;font-weight:600;cursor:pointer;">Back to Game</button>
      </div>
    `;

    const clothGrid = panel.querySelector('#cloth-grid') as HTMLElement;
    for (const cloth of CLOTH_DESIGNS) {
      const owned = p.ownedCloths.includes(cloth.id);
      const active = p.activeCloth === cloth.id;
      const card = document.createElement('div');
      card.style.cssText = `
        background: rgba(255,255,255,0.06); border-radius: 10px; padding: 12px;
        border: ${active ? '2px solid #ffd700' : '2px solid transparent'};
      `;
      card.innerHTML = `
        <div style="height:48px; border-radius:6px; background:${cloth.color}; margin-bottom:8px; border:1px solid ${cloth.accentColor};"></div>
        <div style="font-weight:600; font-size:14px;">${cloth.name}</div>
        <div style="font-size:12px; opacity:0.7; margin:4px 0 8px;">${owned ? (active ? 'Equipped' : 'Owned') : `${cloth.price} coins`}</div>
      `;
      const btn = document.createElement('button');
      btn.style.cssText = `width:100%; border:none; border-radius:6px; padding:6px; font-weight:600; cursor:pointer; font-size:12px;
        background: ${active ? '#666' : owned ? '#2a6a3a' : p.wallet >= cloth.price ? '#8a6a1a' : '#444'}; color:#fff;`;
      btn.textContent = active ? 'Equipped' : owned ? 'Equip' : `Buy (${cloth.price})`;
      btn.disabled = active || (!owned && p.wallet < cloth.price);
      btn.onclick = () => {
        const msgEl = panel.querySelector('#store-msg') as HTMLElement;
        if (owned) {
          equipCloth(p, cloth.id);
          msgEl.textContent = `${cloth.name} equipped.`;
          msgEl.style.color = '#8f8';
        } else {
          const res = buyCloth(p, cloth.id);
          msgEl.textContent = res.message;
          msgEl.style.color = res.ok ? '#8f8' : '#f88';
          if (res.ok) equipCloth(p, cloth.id);
        }
        render();
        onChange();
      };
      card.appendChild(btn);
      clothGrid.appendChild(card);
    }

    const cueGrid = panel.querySelector('#cue-grid') as HTMLElement;
    for (const cue of CUE_DESIGNS) {
      const owned = p.ownedCues.includes(cue.id);
      const active = p.activeCue === cue.id;
      const card = document.createElement('div');
      card.style.cssText = `
        background: rgba(255,255,255,0.06); border-radius: 10px; padding: 12px;
        border: ${active ? '2px solid #ffd700' : '2px solid transparent'};
      `;
      card.innerHTML = `
        <div style="height:48px; border-radius:6px; margin-bottom:8px; display:flex; align-items:center; padding:0 8px; background:rgba(0,0,0,0.3);">
          <div style="flex:1; height:6px; background:${cue.shaftColor}; border-radius:3px;"></div>
          <div style="width:40%; height:10px; background:${cue.buttColor}; border-radius:3px;"></div>
          <div style="width:12%; height:12px; background:${cue.tipColor}; border-radius:3px;"></div>
        </div>
        <div style="font-weight:600; font-size:14px;">${cue.name}</div>
        <div style="font-size:12px; opacity:0.7; margin:4px 0 8px;">${owned ? (active ? 'Equipped' : 'Owned') : `${cue.price} coins`}</div>
      `;
      const btn = document.createElement('button');
      btn.style.cssText = `width:100%; border:none; border-radius:6px; padding:6px; font-weight:600; cursor:pointer; font-size:12px;
        background: ${active ? '#666' : owned ? '#2a6a3a' : p.wallet >= cue.price ? '#8a6a1a' : '#444'}; color:#fff;`;
      btn.textContent = active ? 'Equipped' : owned ? 'Equip' : `Buy (${cue.price})`;
      btn.disabled = active || (!owned && p.wallet < cue.price);
      btn.onclick = () => {
        const msgEl = panel.querySelector('#store-msg') as HTMLElement;
        if (owned) {
          equipCue(p, cue.id);
          msgEl.textContent = `${cue.name} equipped.`;
          msgEl.style.color = '#8f8';
        } else {
          const res = buyCue(p, cue.id);
          msgEl.textContent = res.message;
          msgEl.style.color = res.ok ? '#8f8' : '#f88';
          if (res.ok) equipCue(p, cue.id);
        }
        render();
        onChange();
      };
      card.appendChild(btn);
      cueGrid.appendChild(card);
    }

    (panel.querySelector('#store-close') as HTMLElement).onclick = () => close();
  }

  function close(): void {
    open = false;
    overlay.style.display = 'none';
    onClose();
  }

  return {
    open: (playerIdx: 0 | 1) => {
      currentPlayerIdx = playerIdx;
      open = true;
      overlay.style.display = 'block';
      render();
    },
    close,
    isOpen: () => open,
  };
}
