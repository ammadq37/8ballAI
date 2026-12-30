/**
 * Bottom control bar: power slider, shoot button, mute toggle.
 * Keeps aim (canvas drag) fully separate from power (this slider / mouse wheel).
 */
export function createControlPanel(
  container: HTMLElement,
  callbacks: {
    onShoot: () => void;
    onPower: (value: number) => void;
    onToggleMute: () => void;
  },
): {
  setPower: (value: number) => void;
  setShootEnabled: (enabled: boolean) => void;
  setMuted: (muted: boolean) => void;
} {
  const bar = document.createElement('div');
  bar.style.cssText = `
    display: flex; gap: 16px; align-items: center; justify-content: center; flex-wrap: wrap;
    padding: 14px 20px; margin-top: 14px;
    background: linear-gradient(160deg, rgba(30,24,18,0.95), rgba(12,10,8,0.95));
    border: 1px solid rgba(184,150,62,0.25);
    border-radius: 14px;
    font-family: system-ui, sans-serif; color: #fff; max-width: 100%;
    box-shadow: 0 4px 24px rgba(0,0,0,0.5);
    backdrop-filter: blur(6px);
  `;

  const powerLabel = document.createElement('span');
  powerLabel.textContent = 'Power';
  powerLabel.style.cssText = 'font-size: 13px; font-weight: 600; opacity: 0.85; letter-spacing: 0.5px;';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.value = '50';
  slider.style.cssText = 'width: 200px; accent-color: #2e7a42; cursor: pointer;';

  const powerValue = document.createElement('span');
  powerValue.textContent = '50%';
  powerValue.style.cssText = 'font-size: 14px; min-width: 44px; color: #ffd700; font-weight: 700; text-shadow: 0 0 8px rgba(255,215,0,0.3);';

  // Power meter bar (visual feedback next to slider)
  const meterWrap = document.createElement('div');
  meterWrap.style.cssText = 'width: 80px; height: 8px; background: rgba(255,255,255,0.1); border-radius: 4px; overflow: hidden;';
  const meterFill = document.createElement('div');
  meterFill.style.cssText = 'height: 100%; width: 50%; border-radius: 4px; background: #44ff88; transition: width 0.1s ease, background 0.2s ease;';
  meterWrap.appendChild(meterFill);

  function updateMeter(pct: number): void {
    meterFill.style.width = `${pct}%`;
    meterFill.style.background = pct > 80 ? '#ff4444' : pct > 50 ? '#ffaa22' : '#44ff88';
    powerValue.style.color = pct > 80 ? '#ff6666' : pct > 50 ? '#ffcc44' : '#ffd700';
  }

  slider.oninput = () => {
    const pct = Number(slider.value);
    powerValue.textContent = `${pct}%`;
    updateMeter(pct);
    callbacks.onPower(pct / 100);
  };

  const shootBtn = document.createElement('button');
  shootBtn.textContent = 'Shoot';
  shootBtn.style.cssText = `
    background: linear-gradient(160deg,#2e7a42,#1e5a2e); color: #fff;
    border: 1px solid rgba(90,200,120,0.4); border-radius: 10px;
    padding: 12px 36px; font-size: 16px; font-weight: 700; cursor: pointer;
    letter-spacing: 1px; text-transform: uppercase;
    box-shadow: 0 2px 12px rgba(46,122,66,0.4), inset 0 1px 0 rgba(255,255,255,0.15);
  `;
  shootBtn.onmouseenter = () => {
    if (!shootBtn.disabled) {
      shootBtn.style.background = 'linear-gradient(160deg,#3a9a52,#2e7a42)';
      shootBtn.style.boxShadow = '0 2px 20px rgba(46,122,66,0.6), inset 0 1px 0 rgba(255,255,255,0.2)';
    }
  };
  shootBtn.onmouseleave = () => {
    shootBtn.style.background = 'linear-gradient(160deg,#2e7a42,#1e5a2e)';
    shootBtn.style.boxShadow = '0 2px 12px rgba(46,122,66,0.4), inset 0 1px 0 rgba(255,255,255,0.15)';
  };
  shootBtn.onclick = () => callbacks.onShoot();

  const muteBtn = document.createElement('button');
  muteBtn.textContent = '🔊';
  muteBtn.title = 'Toggle sound';
  muteBtn.style.cssText = `
    background: rgba(255,255,255,0.06); color: #fff;
    border: 1px solid rgba(255,255,255,0.12); border-radius: 10px;
    padding: 10px 14px; font-size: 17px; cursor: pointer;
  `;
  muteBtn.onmouseenter = () => (muteBtn.style.background = 'rgba(255,255,255,0.12)');
  muteBtn.onmouseleave = () => (muteBtn.style.background = 'rgba(255,255,255,0.06)');
  muteBtn.onclick = () => callbacks.onToggleMute();

  bar.append(powerLabel, slider, powerValue, meterWrap, shootBtn, muteBtn);
  container.appendChild(bar);

  return {
    setPower: (value: number) => {
      const pct = Math.round(value * 100);
      slider.value = String(pct);
      powerValue.textContent = `${pct}%`;
      updateMeter(pct);
    },
    setShootEnabled: (enabled: boolean) => {
      shootBtn.disabled = !enabled;
      shootBtn.style.opacity = enabled ? '1' : '0.35';
      shootBtn.style.cursor = enabled ? 'pointer' : 'default';
      shootBtn.style.boxShadow = enabled
        ? '0 2px 12px rgba(46,122,66,0.4), inset 0 1px 0 rgba(255,255,255,0.15)'
        : 'none';
    },
    setMuted: (muted: boolean) => {
      muteBtn.textContent = muted ? '🔇' : '🔊';
    },
  };
}
