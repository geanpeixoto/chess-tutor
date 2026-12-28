import { addLearn } from './learn.js';
import { addPlay } from './play.js';
import { addPractice } from './practice.js';
import { startEngine } from './start-engine.js';
import { flow, home } from './today.js';
import { setTrouble } from './ui.js';
import './styles.css';

const engine = startEngine(() => setTrouble('The coach could not start. Reload the page, or open it in a current version of Chrome, Edge or Firefox.'));
addLearn({ flow });
addPractice({ engine, flow });
addPlay({ engine, flow });
home();
