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
    position: absolute; inset: 0; z-index: 100; font-family: system-ui, sans-serif; color: #fff;
    background: radial-gradient(ellipse at 50% 20%, rgba(30,22,14,0.97), rgba(5,4,3,0.98));
    display: none;
    overflow-y: auto; padding: 28px 20px;
    backdrop-filter: blur(8px);
  `;

  const panel = document.createElement('div');
  panel.style.cssText = 'max-width: 920px; margin: 0 auto;';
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
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <h2 style="margin:0; font-size:28px; letter-spacing:1px;
          background:linear-gradient(180deg,#ffe9a0,#ffd700 50%,#b8860b);
          -webkit-background-clip:text; background-clip:text; color:transparent;">
          🎱 Store
        </h2>
        <div style="font-size:22px; font-weight:700; color:#ffd700; text-shadow:0 0 12px rgba(255,215,0,0.3);">
          ${p.wallet} <span style="font-size:13px; font-weight:400; opacity:0.7;">coins</span>
        </div>
      </div>
      <div style="font-size:13px; opacity:0.6; margin-bottom:18px;">Shopping for <b style="color:#fff;">${p.name}</b></div>
      <div id="store-msg" style="min-height:22px; margin-bottom:14px; font-size:14px; font-weight:600;"></div>
      <h3 style="color:#b8963e; font-size:13px; text-transform:uppercase; letter-spacing:2px; margin:0 0 12px; border-bottom:1px solid rgba(184,150,62,0.2); padding-bottom:8px;">Table Cloth</h3>
      <div id="cloth-grid" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:14px; margin-bottom:28px;"></div>
      <h3 style="color:#b8963e; font-size:13px; text-transform:uppercase; letter-spacing:2px; margin:0 0 12px; border-bottom:1px solid rgba(184,150,62,0.2); padding-bottom:8px;">Cue Sticks</h3>
      <div id="cue-grid" style="display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:14px;"></div>
      <div style="margin-top:28px; text-align:center;">
        <button id="store-close" style="
          background:linear-gradient(160deg,#2e7a42,#1e5a2e);color:#fff;
          border:1px solid rgba(90,200,120,0.4);border-radius:10px;
          padding:12px 36px;font-size:15px;font-weight:700;cursor:pointer;
          box-shadow:0 2px 12px rgba(46,122,66,0.4);
        ">Back to Game</button>
      </div>
    `;

    const clothGrid = panel.querySelector('#cloth-grid') as HTMLElement;
    for (const cloth of CLOTH_DESIGNS) {
      const owned = p.ownedCloths.includes(cloth.id);
      const active = p.activeCloth === cloth.id;
      const card = document.createElement('div');
      card.style.cssText = `
        background: linear-gradient(160deg, rgba(255,255,255,0.07), rgba(255,255,255,0.02));
        border-radius: 14px; padding: 14px;
        border: 2px solid ${active ? '#ffd700' : 'rgba(255,255,255,0.08)'};
        box-shadow: ${active ? '0 0 16px rgba(255,215,0,0.2)' : '0 2px 8px rgba(0,0,0,0.3)'};
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      `;
      card.innerHTML = `
        <div style="height:56px; border-radius:8px; margin-bottom:10px; position:relative; overflow:hidden;
          background:radial-gradient(ellipse at 50% 30%, ${cloth.accentColor}, ${cloth.color} 80%);
          border:1px solid rgba(0,0,0,0.4);
          box-shadow:inset 0 2px 8px rgba(0,0,0,0.3);">
          <div style="position:absolute; inset:0; background:radial-gradient(ellipse at 50% 120%, rgba(0,0,0,0.3), transparent 60%);"></div>
        </div>
        <div style="font-weight:600; font-size:14px;">${cloth.name}</div>
        <div style="font-size:12px; opacity:0.65; margin:4px 0 10px;">${owned ? (active ? '<span style="color:#ffd700;">Equipped</span>' : '<span style="color:#8f8;">Owned</span>') : `<span style="color:#ffd700;">${cloth.price}</span> coins`}</div>
      `;
      const btn = document.createElement('button');
      btn.style.cssText = `width:100%; border:none; border-radius:8px; padding:8px; font-weight:600; cursor:pointer; font-size:12px;
        background: ${active ? 'rgba(255,255,255,0.1)' : owned ? 'linear-gradient(160deg,#2e7a42,#1e5a2e)' : p.wallet >= cloth.price ? 'linear-gradient(160deg,#8a6a1a,#6a4e0e)' : 'rgba(255,255,255,0.06)'};
        color:#fff; border:1px solid ${active ? 'rgba(255,255,255,0.15)' : owned ? 'rgba(90,200,120,0.3)' : p.wallet >= cloth.price ? 'rgba(255,215,0,0.3)' : 'rgba(255,255,255,0.08)'};`;
      btn.textContent = active ? 'Equipped' : owned ? 'Equip' : `Buy (${cloth.price})`;
      btn.disabled = active || (!owned && p.wallet < cloth.price);
      if (btn.disabled) btn.style.opacity = '0.45';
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
        background: linear-gradient(160deg, rgba(255,255,255,0.07), rgba(255,255,255,0.02));
        border-radius: 14px; padding: 14px;
        border: 2px solid ${active ? '#ffd700' : 'rgba(255,255,255,0.08)'};
        box-shadow: ${active ? '0 0 16px rgba(255,215,0,0.2)' : '0 2px 8px rgba(0,0,0,0.3)'};
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
      `;
      card.innerHTML = `
        <div style="height:56px; border-radius:8px; margin-bottom:10px; display:flex; align-items:center; padding:0 10px; background:rgba(0,0,0,0.35); border:1px solid rgba(0,0,0,0.4);">
          <div style="width:8%; height:8px; background:${cue.tipColor}; border-radius:2px;"></div>
          <div style="flex:1; height:5px; background:linear-gradient(180deg, ${cue.shaftColor}, rgba(0,0,0,0.3) 90%); border-radius:2px;"></div>
          <div style="width:6%; height:9px; background:#c8c8d0; border-radius:1px;"></div>
          <div style="width:38%; height:11px; background:linear-gradient(180deg, ${cue.buttColor}, rgba(0,0,0,0.4) 90%); border-radius:2px;"></div>
          <div style="width:5%; height:13px; background:#1a1a1a; border-radius:3px;"></div>
        </div>
        <div style="font-weight:600; font-size:14px;">${cue.name}</div>
        <div style="font-size:12px; opacity:0.65; margin:4px 0 10px;">${owned ? (active ? '<span style="color:#ffd700;">Equipped</span>' : '<span style="color:#8f8;">Owned</span>') : `<span style="color:#ffd700;">${cue.price}</span> coins`}</div>
      `;
      const btn = document.createElement('button');
      btn.style.cssText = `width:100%; border:none; border-radius:8px; padding:8px; font-weight:600; cursor:pointer; font-size:12px;
        background: ${active ? 'rgba(255,255,255,0.1)' : owned ? 'linear-gradient(160deg,#2e7a42,#1e5a2e)' : p.wallet >= cue.price ? 'linear-gradient(160deg,#8a6a1a,#6a4e0e)' : 'rgba(255,255,255,0.06)'};
        color:#fff; border:1px solid ${active ? 'rgba(255,255,255,0.15)' : owned ? 'rgba(90,200,120,0.3)' : p.wallet >= cue.price ? 'rgba(255,215,0,0.3)' : 'rgba(255,255,255,0.08)'};`;
      btn.textContent = active ? 'Equipped' : owned ? 'Equip' : `Buy (${cue.price})`;
      btn.disabled = active || (!owned && p.wallet < cue.price);
      if (btn.disabled) btn.style.opacity = '0.45';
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
