import {puzzleStarted, puzzleSolved, trafficType} from './game-usage.js?v=4';
import {startCubeMetrics} from './cube-metrics.js';
import {makePuzzle} from './puzzle.js?v=3';
import {createIsometric} from './isometric.js?v=4';
import {createScore, POINTS_PER_SOLVE} from './points.js';

const metrics = startCubeMetrics(trafficType);
let board = document.getElementById('board');
const choices = document.getElementById('answer-choices');
const feedback = document.getElementById('feedback');
const scoreTotal = document.getElementById('score-total');
const score = createScore();
score.subscribe(total => { scoreTotal.textContent = total.toLocaleString('en-US'); });
const buttons = [...document.querySelectorAll('[data-level]')];
let level = 4, puzzle = makePuzzle(level), view;

let solved = false;

function celebrate(cubes) {
  const message = document.createElement('span');
  message.className = 'win-copy';
  const title = document.createElement('strong');
  title.textContent = 'You nailed it!';
  const detail = document.createElement('span');
  detail.textContent = 'Exactly ' + cubes + ' cubes.';
  message.append(title, detail);

  const award = document.createElement('strong');
  award.className = 'win-award';
  award.textContent = '+' + POINTS_PER_SOLVE + ' points';
  const confetti = document.createElement('span');
  confetti.className = 'win-confetti';
  confetti.setAttribute('aria-hidden', 'true');
  for (let piece = 0; piece < 12; piece++) {
    confetti.append(document.createElement('i'));
  }
  feedback.dataset.result = 'right';
  feedback.replaceChildren(message, award, confetti);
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
