import { addLearn } from './learn.js';
import { addPlay } from './play.js';
import { addPractice } from './practice.js';
import { startEngine } from './start-engine.js';
import { open } from './ui.js';
import './styles.css';

const engine = startEngine(() => [play, practice].forEach((mode) => mode.failed()));
const play = addPlay({ engine });
addLearn({ playOn: play.playOn });
const practice = addPractice({ engine });
open('learn');
play.resume();
