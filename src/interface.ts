function element<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}

export function createInterface() {
  const loading = element('loading');
  const message = element('message');
  const speaker = element('speaker');
  const line = element('line');
  const prompt = element('prompt');
  const region = element('region');
  const sound = element<HTMLButtonElement>('sound');
  const frame = element('frame');
  const fullscreen = element<HTMLButtonElement>('fullscreen');
  let audio: AudioContext | undefined;

  fullscreen.hidden = !document.fullscreenEnabled || !frame.requestFullscreen;
  fullscreen.addEventListener('click', () => {
    const request = document.fullscreenElement ? document.exitFullscreen() : frame.requestFullscreen();
    void request.catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    fullscreen.setAttribute('aria-label', document.fullscreenElement ? 'خروج از تمام‌صفحه' : 'تمام‌صفحه');
  });

  let soundEnabled = false;
  sound.hidden = !window.AudioContext;
  sound.addEventListener('click', async () => {
    if (soundEnabled) {
      soundEnabled = false;
    } else {
      try {
        audio ??= new AudioContext();
        await audio.resume();
        soundEnabled = true;
      } catch {
        soundEnabled = false;
      }
    }
    sound.setAttribute('aria-pressed', String(soundEnabled));
  });

  return {
    ready() { loading.hidden = true; },
    region(title: string) { region.textContent = title; },
    error() { loading.textContent = 'تصاویر صحنه بارگذاری نشدند. صفحه را دوباره باز کنید.'; },
    prompt(text: string) {
      prompt.hidden = !text;
      if (prompt.textContent !== text) prompt.textContent = text;
    },
    say(name: string, text: string) {
      speaker.textContent = name;
      line.textContent = text;
      message.hidden = false;
    },
    dismiss() { message.hidden = true; },
    ring() {
      const context = audio;
      if (!soundEnabled || context?.state !== 'running') return;
      const start = context.currentTime;
      const partials = [[246.94, .13, 2.4], [493.88, .05, 1.6], [661.11, .035, 1.2], [963.4, .025, .7]];
      for (const [frequency, volume, decay] of partials) {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(.0001, start);
        gain.gain.exponentialRampToValueAtTime(volume, start + .018);
        gain.gain.exponentialRampToValueAtTime(.0001, start + decay);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(start);
        oscillator.stop(start + decay);
      }
    },
  };
}
