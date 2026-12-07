import * as THREE from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';

export function createScene(board, context, onRotation) {
  const renderer = new THREE.WebGLRenderer({canvas: board, context, antialias: true, alpha: true, powerPreference: 'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, .1, 200);
  const controls = new OrbitControls(camera, board);
  controls.enablePan = false;
  controls.maxPolarAngle = Math.PI / 2 - .08;
  const hemi = new THREE.HemisphereLight(0xe7faff, 0x759ab7, 1.75);
  scene.add(hemi);
  const light = new THREE.DirectionalLight(0xfff6e3, 2.25);
  light.position.set(4, 14, 9);
  light.castShadow = true;
  light.shadow.mapSize.set(1024, 1024);
  Object.assign(light.shadow.camera, {near: 1, far: 44, left: -9, right: 9, top: 9, bottom: -9});
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -.0006;
  scene.add(light);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60,60), new THREE.ShadowMaterial({opacity: .27}));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const box = new THREE.BoxGeometry(.982, .982, .982);
  const edges = new THREE.EdgesGeometry(box).getAttribute('position').array;
  const paint = new THREE.MeshStandardMaterial({color: 0x5bb8dd, roughness: .72});
  const outline = new THREE.LineBasicMaterial({color: 0x1a4762});
  const center = new THREE.Vector3(), matrix = new THREE.Matrix4();
  let mesh, lines, radius = 2, frame = 0;

  function paintFrame() {
    if (!frame) frame = requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  }
  controls.addEventListener('change', paintFrame);
  let gesture = null;
  controls.addEventListener('start', () => {
    gesture ??= [controls.getAzimuthalAngle(), controls.getPolarAngle()];
  });
  controls.addEventListener('end', () => {
    if (gesture && (Math.abs(controls.getAzimuthalAngle() - gesture[0]) > .003 ||
                    Math.abs(controls.getPolarAngle() - gesture[1]) > .003)) onRotation();
    gesture = null;
  });

  function reset() {
    const halfHeight = THREE.MathUtils.degToRad(camera.fov / 2);
    const halfWidth = Math.atan(Math.tan(halfHeight) * camera.aspect);
    const dist = radius / Math.sin(Math.min(halfWidth, halfHeight)) * 1.08;
    controls.minDistance = Math.max(2, radius * .95);
    controls.maxDistance = dist * 2.25;
    const direction = new THREE.Vector3(1, .94, 1).normalize();
    camera.position.copy(center).addScaledVector(direction, dist);
    controls.target.copy(center);
    controls.update();
    paintFrame();
  }

  function resize() {
    const width = Math.max(1, board.clientWidth), height = Math.max(1, board.clientHeight);
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    reset();
  }

  function setPuzzle(puzzle) {
    if (mesh) {
      scene.remove(mesh, lines);
      mesh.dispose();
      lines.geometry.dispose();
    }
    const points = new Float32Array(edges.length * puzzle.total);
    const bounds = new THREE.Box3();
    const position = new THREE.Vector3();
    mesh = new THREE.InstancedMesh(box, paint, puzzle.total);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    puzzle.cubes.forEach(([x, y, z], index) => {
      mesh.setMatrixAt(index, matrix.makeTranslation(x, y, z));
      bounds.expandByPoint(position.set(x, y, z));
      const start = index * edges.length;
      for (let k = 0; k < edges.length; k += 3) {
        points[start + k] = edges[k] + x;
        points[start + k + 1] = edges[k + 1] + y;
        points[start + k + 2] = edges[k + 2] + z;
      }
    });
    mesh.instanceMatrix.needsUpdate = true;
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute('position', new THREE.BufferAttribute(points, 3));
    lines = new THREE.LineSegments(lineGeometry, outline);
    scene.add(mesh, lines);
    bounds.expandByScalar(.5);
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    center.copy(sphere.center);
    radius = sphere.radius;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }

  function turn(direction) {
    const offset = camera.position.clone().sub(controls.target);
    offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 6);
    camera.position.copy(controls.target).add(offset);
    controls.update();
    paintFrame();
  }
  return {setPuzzle, reset, resize, turn};
}
