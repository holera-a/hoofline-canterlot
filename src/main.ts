/**
 * COMPOSITION ROOT - the only file that knows every layer. It creates the
 * concrete adapters (three.js, WebAudio, DOM, localStorage) and plugs them into
 * the application layer through the ports (dependency injection by hand).
 */
import '@fontsource/limelight';
import '@fontsource/caveat/600.css';
import '@fontsource/caveat/cyrillic-600.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/700.css';
import '@fontsource/special-elite';
// Cyrillic fallbacks for the Ukrainian translation (Limelight and Special Elite have no Cyrillic letters)
import '@fontsource/yeseva-one/cyrillic-400.css';
import '@fontsource/pt-mono/cyrillic-400.css';
// pixel fonts for the Hotline-Miami style dialogue (both have Cyrillic, including ґ є і ї)
import '@fontsource/tiny5/400.css';
import '@fontsource/press-start-2p';
import './presentation/styles.css';
import './presentation/casino.css';
import './presentation/story.css';

import { EventBus } from './application/EventBus';
import { GameApp } from './application/GameApp';
import { Locale } from './application/Locale';
import type { Lang } from './domain/i18n/format';
import { RunSession } from './application/RunSession';
import { TimeScale } from './application/TimeScale';
import { WebAudioEngine } from './infrastructure/audio/WebAudioEngine';
import { BrowserInput } from './infrastructure/input/BrowserInput';
import { LocalStorageSaveRepository } from './infrastructure/storage/LocalStorageSaveRepository';
import { ThreeScene } from './infrastructure/three/ThreeScene';
import { Ui } from './presentation/Ui';

const params = new URLSearchParams(location.search);
const demo = params.has('demo');
const seedParam = Number(params.get('seed'));
const levelParam = Number(params.get('level'));

const container = document.getElementById('game')!;
const bus = new EventBus();
const save = new LocalStorageSaveRepository();
const session = new RunSession(bus, save, demo);
const audio = new WebAudioEngine(bus);
// Language: the saved choice, else ?lang=, else the browser language (Ukrainian or English).
const langParam = params.get('lang');
const browserLang: Lang = navigator.language.toLowerCase().startsWith('uk') ? 'uk' : 'en';
const locale = new Locale(langParam === 'uk' || langParam === 'en' ? langParam : session.save.lang ?? browserLang);
locale.onChange((lang) => {
  session.rememberLanguage(lang);
  document.documentElement.lang = lang;
});
document.documentElement.lang = locale.lang;
const scene = new ThreeScene(container, bus);
const input = new BrowserInput(container);
const timeScale = new TimeScale(bus);
const ui = new Ui(container, bus, session, scene, audio, {
  seed: Number.isInteger(seedParam) && seedParam > 0 ? seedParam : undefined,
  startLevel: Number.isInteger(levelParam) && levelParam >= 1 && levelParam <= 5 ? levelParam : 1,
}, locale);
const app = new GameApp({ bus, session, input, scene, audio, timeScale, views: [scene, ui] });

// Browsers only allow sound after a user gesture.
const unlock = (): void => audio.unlock();
window.addEventListener('pointerdown', unlock);
window.addEventListener('keydown', unlock);

// Settings (saved): volumes, camera shake, slow motion and story scenes go to the adapters.
const applySettings = (): void => {
  const s = session.save.settings;
  audio.setVolumes(s.master, s.music, s.sfx);
  audio.setLicensed(s.licensed);
  scene.shakeScale = s.shake;
  timeScale.coolKillsEnabled = s.slowmo;
  session.storyEnabled = s.story && !params.has('nostory');
};
bus.on('settingsChanged', applySettings);
applySettings();
session.startAttract(); // the title screen shows the autopilot bot playing
const loop = (now: number): void => {
  app.frame(now);
  requestAnimationFrame(loop);
};
requestAnimationFrame(loop);

// Debug handle for tests and the oral defence.
(window as unknown as { game: object }).game = { session, bus, locale };
