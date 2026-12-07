// Draw the same solid stacks when WebGL is unavailable. Rotation exposes the back columns.
export function createIsometric(board, onRotation) {
  const context = board.getContext('2d');
  const pointers = new Map();
  let cubes = [], angle = Math.PI / 4, zoom = 1, scheduled = false;
  let dragDistance = 0;
  const pitch = .52, vertical = Math.sqrt(1 - pitch * pitch);

  function draw() {
    scheduled = false;
    if (!cubes.length) return;
    const width = Math.max(1, board.clientWidth), height = Math.max(1, board.clientHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    if (board.width !== Math.round(width * ratio) || board.height !== Math.round(height * ratio)) {
      board.width = Math.round(width * ratio);
      board.height = Math.round(height * ratio);
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, width, height);
    const sine = Math.sin(angle), cos = Math.cos(angle);
    const project = (x,y,z) => [x * cos - z * sine, (x * sine + z * cos) * pitch - y * vertical];
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
    const centers = cubes.map(([x,y,z]) => {
      const [u,v] = project(x,y,z);
      left = Math.min(left, u); right = Math.max(right, u);
      top = Math.min(top, v); bottom = Math.max(bottom, v);
      return {u,v, depth: (x * sine + z * cos) * vertical + y * pitch};
    }).sort((a,b) => a.depth - b.depth);
    const pad = (Math.abs(cos) + Math.abs(sine)) / 2;
    const spanX = right - left + 2 * pad, spanY = bottom - top + 2 * pad * pitch + vertical;
    const scale = Math.min((width - 30) / spanX, (height - 68) / spanY) * zoom;
    const originX = (width - (left + right) * scale) / 2;
    const originY = (height + 33 - (top + bottom) * scale) / 2;
    const xs = sine >= 0 ? .5 : -.5, zs = cos >= 0 ? .5 : -.5;
    const faces = [
      {color:'#4896bb', vertices:[[xs,-.5,-zs],[xs,-.5,zs],[xs,.5,zs],[xs,.5,-zs]]},
      {color:'#69b7d8', vertices:[[-xs,-.5,zs],[xs,-.5,zs],[xs,.5,zs],[-xs,.5,zs]]},
      {color:'#a7e8f7', vertices:[[-xs,.5,-zs],[xs,.5,-zs],[xs,.5,zs],[-xs,.5,zs]]},
    ].map(face => ({color:face.color, points:face.vertices.map(([x,y,z]) => project(x,y,z))}));
    context.strokeStyle = '#204c62'; context.lineJoin = 'round';
    context.lineWidth = Math.max(.7, Math.min(1.5, scale / 24));
    for (const center of centers) {
      for (const face of faces) {
        context.beginPath();
        face.points.forEach(([u,v], index) => {
          const x = originX + (center.u + u) * scale, y = originY + (center.v + v) * scale;
          if (index === 0) context.moveTo(x,y);
          else context.lineTo(x,y);
        });
        context.closePath(); context.fillStyle = face.color; context.fill(); context.stroke();
      }
    }
  }
  function redraw() {
    if (!scheduled) { scheduled = true; requestAnimationFrame(draw); }
  }
  function reset() { angle = Math.PI / 4; zoom = 1; redraw(); }
  function separation() {
    const [a, b] = pointers.values();
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  function scaleBy(factor) { zoom = Math.min(2.5, Math.max(.55, zoom * factor)); }
  board.addEventListener('pointerdown', event => {
    if (!pointers.size) dragDistance = 0;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    board.setPointerCapture(event.pointerId);
  });
  board.addEventListener('pointermove', event => {
    const old = pointers.get(event.pointerId);
    if (!old) return;
    const previous = pointers.size === 2 ? separation() : 0;
    pointers.set(event.pointerId, [event.clientX, event.clientY]);
    if (previous > 0) scaleBy(separation() / previous);
    else if (pointers.size === 1) {
      dragDistance += Math.abs(event.clientX - old[0]);
      angle -= (event.clientX - old[0]) * .012;
    }
    redraw();
  });
  for (const eventName of ['pointerup','pointercancel','lostpointercapture']) {
    board.addEventListener(eventName, e => {
      if (pointers.delete(e.pointerId) && !pointers.size && dragDistance >= 2) onRotation();
    });
  }
  board.addEventListener('wheel', event => {
    event.preventDefault();
    scaleBy(Math.exp(-Math.sign(event.deltaY) * .08));
    redraw();
  }, {passive:false});
  return {
    setPuzzle(puzzle) { cubes = puzzle.cubes; reset(); },
    reset, resize:redraw, turn(direction) { angle += direction * Math.PI / 6; redraw(); },
  };
}
