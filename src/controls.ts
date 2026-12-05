type Action = 'left' | 'right' | 'jump' | 'interact';

const keys: Record<Action, readonly string[]> = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  jump: ['ArrowUp', 'KeyZ', 'Space'],
  interact: ['KeyE', 'Enter'],
};

export function createControls() {
  const keyboard = new Set<string>();
  const pointers = new Map<number, Action>();
  const presses = new Set<Action>();
  const buttons = [...document.querySelectorAll<HTMLButtonElement>('[data-control]')];

  function reset() {
    keyboard.clear();
    pointers.clear();
    presses.clear();
    for (const button of buttons) delete button.dataset.held;
  }

  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return;
    if (event.target instanceof HTMLButtonElement && ['Space', 'Enter'].includes(event.code)) return;
    const action = (Object.keys(keys) as Action[]).find((key) => keys[key].includes(event.code));
    if (!action) return;
    event.preventDefault();
    if (!event.repeat && (action === 'jump' || action === 'interact')) presses.add(action);
    keyboard.add(event.code);
  });
  window.addEventListener('keyup', (event) => keyboard.delete(event.code));
  window.addEventListener('blur', reset);
  document.addEventListener('visibilitychange', reset);
  for (const button of buttons) {
    const action = button.dataset.control as Action;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      button.dataset.held = '';
      pointers.set(event.pointerId, action);
      if (action === 'jump' || action === 'interact') presses.add(action);
    });
    const release = (event: PointerEvent) => {
      pointers.delete(event.pointerId);
      if (![...pointers.values()].includes(action)) delete button.dataset.held;
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  }

  return () => {
    const pad = navigator.getGamepads?.().find((device) => device?.connected);
    const held = (action: Action) => keys[action].some((code) => keyboard.has(code))
      || [...pointers.values()].includes(action);
    const padButton = (index: number) => !!pad?.buttons[index]?.pressed;
    const axis = pad?.axes[0] ?? 0;
    return {
      left: held('left') || axis < -.27 || padButton(14),
      right: held('right') || axis > .27 || padButton(15),
      jump: held('jump') || padButton(0),
      interact: held('interact') || padButton(2),
      jumpPressed: presses.delete('jump'),
      interactPressed: presses.delete('interact'),
    };
  };
}
