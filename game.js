import {puzzleStarted, puzzleSolved} from './game-usage.js';
import {makePuzzle} from './puzzle.js?v=3';
import {createIsometric} from './isometric.js';

let board = document.getElementById('board');
const choices = document.getElementById('answer-choices');
const feedback = document.getElementById('feedback');
const buttons = [...document.querySelectorAll('[data-level]')];
let level = 4, puzzle = makePuzzle(level), view;

let solved = false;

function checkAnswer(button, value) {
  if (solved || button.getAttribute('aria-disabled') === 'true') return;
  if (value === puzzle.total) {
    solved = true;
    button.dataset.result = 'right';
    for (const choice of choices.children) choice.setAttribute('aria-disabled', 'true');
    feedback.dataset.result = 'right';
    feedback.textContent = '✓ Correct! There are ' + value + ' cubes.';
    puzzleSolved(puzzle.size);
  } else {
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
document.getElementById('reset-cam-btn').addEventListener('click', () => view?.reset());

async function start() {
  try {
    // Draw immediately with the isometric renderer on devices without hardware 3D.
    const attributes = {alpha:true, antialias:true, depth:true, powerPreference:'low-power'};
    const gl = board.getContext('webgl2', attributes) || board.getContext('webgl', attributes);
    if (!gl) throw new Error('WebGL unavailable');
    const {createScene} = await import('./scene.js');
    view = createScene(board, gl);
  } catch {
    // A canvas which already acquired WebGL cannot change to a 2D context.
    const replacement = board.cloneNode(false);
    board.replaceWith(replacement);
    board = replacement;
    view = createIsometric(board);
  }
  presentPuzzle();
  board.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      view.turn(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(() => view.resize()).observe(board.parentElement);
  } else {
    window.addEventListener('resize', () => view.resize());
  }
}
start();
