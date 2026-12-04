import * as THREE from 'three';
import { createTile, tileColumns, tileRows, palette, solidColor } from '../components/backdropPattern';
import { disconnectOnAbort } from './pageEffects';

export function mountBackdrop(host: HTMLElement, signal: AbortSignal, motion: MediaQueryList) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return; // The CSS sky gradient also works without WebGL.
  }
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const pattern = new THREE.Group();
  scene.add(pattern);
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, 0.1, 10);
  camera.position.z = 2;
  const materials = new Map([...palette, solidColor].map(color => [color, new THREE.MeshBasicMaterial({ color })]));
  const side = new THREE.MeshBasicMaterial({ color: '#8fb7ce' });
  const tile = createTile(Number(host.dataset.seed)).map(cell => {
    const outline = new THREE.Shape(cell.points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = cell.solid
      ? new THREE.ExtrudeGeometry(outline, { depth: cell.depth, bevelEnabled: false }).translate(0, 0, -cell.depth / 2)
      : new THREE.ShapeGeometry(outline);
    return { ...cell, geometry };
  });
  let elapsed = 0;
  let previousTime = 0;
  let visible = false;
  let columns = 0;
  const rows: THREE.Mesh[][] = [];
  const kicks = new Map<THREE.Object3D, { x: number; y: number; start: number }>();
  host.closest<HTMLElement>('.hero')?.addEventListener('click', event => {
    if (motion.matches || !(event.target instanceof Element) || event.target.closest('a, button, .profile-icon')) return;
    const bounds = host.getBoundingClientRect();
    if (event.clientY < bounds.top || event.clientY > bounds.bottom) return;
    const x = (event.clientX - bounds.left) / bounds.width * camera.right;
    const y = (bounds.bottom - event.clientY) / bounds.height * camera.top;
    for (const shape of pattern.children) {
      const dx = shape.position.x - x;
      const dy = shape.position.y - y;
      const distance = Math.hypot(dx, dy);
      if (distance >= 1.8) continue;
      const angle = distance > .01 ? Math.atan2(dy, dx) : shape.userData.phase;
      const strength = .85 * (1 - distance / 1.8);
      kicks.set(shape, { x: Math.cos(angle) * strength, y: Math.sin(angle) * strength, start: elapsed });
    }
  }, { signal });
  function makeShape(row: number, col: number) {
    const index = row % tileRows * tileColumns + THREE.MathUtils.euclideanModulo(col - 1, tileColumns);
    const cell = tile[index];
    const face = materials.get(cell.color)!;
    const mesh = new THREE.Mesh(cell.geometry, cell.solid ? [face, side] : face);
    mesh.scale.setScalar(cell.scale);
    mesh.userData = cell;
    return mesh;
  }
  function render() {
    pattern.children.forEach((shape, i) => {
      const row = Math.floor(i / columns);
      const direction = row % 2 === 0 ? 1 : -1;
      const travel = elapsed * direction * (.22 + .03 * (row % 3));
      const { phase, x, amplitude, solid } = shape.userData;
      shape.position.x = THREE.MathUtils.euclideanModulo(i % columns + travel, columns) - 1 + x;
      shape.position.y = row + .35 + amplitude * Math.sin(elapsed * .7 + phase);
      const kick = kicks.get(shape);
      if (kick) {
        const age = elapsed - kick.start;
        const bounce = Math.exp(-5 * age) * Math.sin(15 * age);
        shape.position.x += kick.x * bounce;
        shape.position.y += kick.y * bounce;
        if (age >= 1) kicks.delete(shape);
      }
      shape.rotation.z = phase + elapsed * direction * .28;
      if (solid) {
        shape.rotation.x = .45 * Math.sin(elapsed * .35);
        shape.rotation.y = elapsed * .32;
      }
    });
    renderer.render(scene, camera);
  }
  const viewport = new THREE.Vector2();
  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    const pixelRatio = Math.min(devicePixelRatio, 2);
    if (width === viewport.x && height === viewport.y && pixelRatio === renderer.getPixelRatio()) return;
    viewport.set(width, height);
    const spacing = parseFloat(getComputedStyle(host).backgroundSize.split(" ")[0]) / tileColumns;
    camera.right = width / spacing;
    columns = Math.ceil(camera.right) + 2;
    camera.top = height / spacing;
    camera.updateProjectionMatrix();
    renderer.setDrawingBufferSize(width, height, pixelRatio);
    pattern.clear();
    for (let row = 0; row <= Math.ceil(camera.top); row++) {
      const cells = rows[row] ??= [];
      for (let col = 0; col < columns; col++) {
        cells[col] ??= makeShape(row, col);
        pattern.add(cells[col]);
      }
    }
    render();
    host.classList.add('rendered');
  }
  function animate(time: number) {
    if (previousTime) elapsed += (time - previousTime) / 1000;
    previousTime = time;
    render();
  }
  function updatePlayback() {
    previousTime = 0;
    renderer.setAnimationLoop(visible && !document.hidden && !motion.matches ? animate : null);
  }

  resize();
  const size = new ResizeObserver(resize);
  size.observe(host);
  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updatePlayback();
  });
  visibility.observe(host);
  disconnectOnAbort(visibility, signal);
  disconnectOnAbort(size, signal);
  motion.addEventListener('change', updatePlayback, { signal });
  document.addEventListener('visibilitychange', updatePlayback, { signal });
  signal.addEventListener('abort', () => {
    renderer.setAnimationLoop(null);
    tile.forEach(cell => cell.geometry.dispose());
    materials.forEach(material => material.dispose());
    side.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  });
}
