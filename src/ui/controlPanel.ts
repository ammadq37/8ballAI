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
    display: flex; gap: 14px; align-items: center; justify-content: center; flex-wrap: wrap;
    padding: 12px 16px; background: #161616; border-radius: 10px; margin-top: 12px;
    font-family: system-ui, sans-serif; color: #fff; max-width: 100%;
  `;

  const powerLabel = document.createElement('span');
  powerLabel.textContent = 'Power';
  powerLabel.style.cssText = 'font-size: 13px; font-weight: 600; opacity: 0.9;';

  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '100';
  slider.value = '50';
  slider.style.cssText = 'width: 180px; accent-color: #2a6a3a; cursor: pointer;';

  const powerValue = document.createElement('span');
  powerValue.textContent = '50%';
  powerValue.style.cssText = 'font-size: 13px; min-width: 38px; color: #ffd700; font-weight: 700;';

  slider.oninput = () => {
    powerValue.textContent = `${slider.value}%`;
    callbacks.onPower(Number(slider.value) / 100);
  };

  const shootBtn = document.createElement('button');
  shootBtn.textContent = 'Shoot';
  shootBtn.style.cssText = `
    background: #2a6a3a; color: #fff; border: none; border-radius: 8px;
    padding: 10px 28px; font-size: 15px; font-weight: 700; cursor: pointer;
  `;
  shootBtn.onmouseenter = () => {
    if (!shootBtn.disabled) shootBtn.style.background = '#3a8a4a';
  };
  shootBtn.onmouseleave = () => {
    shootBtn.style.background = '#2a6a3a';
  };
  shootBtn.onclick = () => callbacks.onShoot();

  const muteBtn = document.createElement('button');
  muteBtn.textContent = '🔊';
  muteBtn.title = 'Toggle sound';
  muteBtn.style.cssText = `
    background: #2a2a2a; color: #fff; border: none; border-radius: 8px;
    padding: 8px 12px; font-size: 16px; cursor: pointer;
  `;
  muteBtn.onclick = () => callbacks.onToggleMute();

  bar.append(powerLabel, slider, powerValue, shootBtn, muteBtn);
  container.appendChild(bar);

  return {
    setPower: (value: number) => {
      const pct = Math.round(value * 100);
      slider.value = String(pct);
      powerValue.textContent = `${pct}%`;
    },
    setShootEnabled: (enabled: boolean) => {
      shootBtn.disabled = !enabled;
      shootBtn.style.opacity = enabled ? '1' : '0.4';
      shootBtn.style.cursor = enabled ? 'pointer' : 'default';
    },
    setMuted: (muted: boolean) => {
      muteBtn.textContent = muted ? '🔇' : '🔊';
    },
  };
}
