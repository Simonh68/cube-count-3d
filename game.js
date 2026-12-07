import {puzzleStarted, puzzleSolved, trafficType} from './game-usage.js?v=4';
import {startCubeMetrics} from './cube-metrics.js';
import {makePuzzle} from './puzzle.js?v=3';
import {createIsometric} from './isometric.js?v=4';
import {createScore, POINTS_PER_SOLVE} from './points.js';

const metrics = startCubeMetrics(trafficType);
let board = document.getElementById('board');
const choices = document.getElementById('answer-choices');
const feedback = document.getElementById('feedback');
const arena = document.querySelector('.arena');
const shower = arena.querySelector('.gold-shower');
const winPanel = document.getElementById('win-panel');
const nextButton = document.getElementById('next-puzzle');
const winCount = document.getElementById('win-count');
document.getElementById('win-award').textContent = '+' + POINTS_PER_SOLVE + ' points';
const scoreTotal = document.getElementById('score-total');
const score = createScore();
score.subscribe(total => { scoreTotal.textContent = total.toLocaleString('en-US'); });
const buttons = [...document.querySelectorAll('[data-level]')];
let level = 4, puzzle = makePuzzle(level), view;

let solved = false;

function celebrate(cubes) {
  feedback.textContent = '';
  delete feedback.dataset.result;
  winCount.textContent = String(cubes);
  choices.hidden = true;
  winPanel.hidden = false;
  arena.classList.add('is-winner');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const confetti = document.createDocumentFragment();
    for (let index = 0; index < 36; index++) {
      const piece = document.createElement('i');
      piece.style.setProperty('--x', ((index + 0.5) * 100 / 36) + '%');
      piece.style.setProperty('--drift', Math.round(Math.random() * 90 - 45) + 'px');
      piece.style.setProperty('--delay', Math.round(Math.random() * 400) + 'ms');
      piece.style.setProperty('--duration', (1200 + Math.round(Math.random() * 550)) + 'ms');
      piece.style.setProperty('--turn', Math.round(Math.random() * 500 - 250) + 'deg');
      confetti.append(piece);
    }
    shower.replaceChildren(confetti);
  }
  nextButton.focus();
  void score.add();
}

function checkAnswer(button, value) {
  if (solved || button.getAttribute('aria-disabled') === 'true') return;
  if (value === puzzle.total) {
    solved = true;
    button.dataset.result = 'right';
    for (const choice of choices.children) choice.setAttribute('aria-disabled', 'true');
    celebrate(value);
    metrics.answer(true);
    puzzleSolved(puzzle.size);
  } else {
    metrics.answer(false);
    button.dataset.result = 'retry';
    button.setAttribute('aria-disabled', 'true');
    feedback.dataset.result = 'retry';
    feedback.textContent = value + ' is not quite right. Try counting one layer at a time.';
  }
}

function presentPuzzle() {
  if (!view) return;
  view.setPuzzle(puzzle);
  solved = false;
  winPanel.hidden = true;
  choices.hidden = false;
  arena.classList.remove('is-winner');
  shower.replaceChildren();
  feedback.textContent = '';
  delete feedback.dataset.result;
  const answers = puzzle.choices.map(value => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = String(value);
    button.addEventListener('click', () => checkAnswer(button, value));
    return button;
  });
  choices.replaceChildren(...answers);
  metrics.present(puzzle.size);
  puzzleStarted(puzzle.size);
}

function newPuzzle() {
  puzzle = makePuzzle(level);
  presentPuzzle();
}
buttons.forEach(button => button.addEventListener('click', () => {
  level = Number(button.dataset.level);
  buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
  newPuzzle();
}));
document.getElementById('new-btn').addEventListener('click', newPuzzle);
nextButton.addEventListener('click', () => {
  if (!solved) return;
  newPuzzle();
  board.focus();
});
document.getElementById('reset-cam-btn').addEventListener('click', () => {
  if (!view) return;
  view.reset();
  metrics.reset();
});

async function start() {
  try {
    // Draw immediately with the isometric renderer on devices without hardware 3D.
    const attributes = {alpha:true, antialias:true, depth:true, powerPreference:'low-power'};
    const gl = board.getContext('webgl2', attributes) || board.getContext('webgl', attributes);
    if (!gl) throw new Error('WebGL unavailable');
    const {createScene} = await import('./scene.js?v=4');
    view = createScene(board, gl, metrics.rotate);
  } catch {
    // A canvas which already acquired WebGL cannot change to a 2D context.
    const replacement = board.cloneNode(false);
    board.replaceWith(replacement);
    board = replacement;
    view = createIsometric(board, metrics.rotate);
  }
  presentPuzzle();
  board.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      view.turn(event.key === 'ArrowLeft' ? -1 : 1);
      if (!event.repeat) metrics.rotate();
    }
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => view.resize()).observe(board.parentElement);
  } else {
    window.addEventListener('resize', () => view.resize());
  }
}
start();
