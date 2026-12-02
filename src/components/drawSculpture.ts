import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createUmbrella } from './umbrella';

export function drawSculpture(host: HTMLElement, signal: AbortSignal) {
  const renderer = new THREE.WebGLRenderer({antialias:true, alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0xffffff, 1);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-3,3,3,-3,0.1,60);
  camera.position.set(0.8, 1.3, 5);
  scene.add(createUmbrella(), new THREE.HemisphereLight(0xffffff, 0x777777, 1.45));
  const key = new THREE.DirectionalLight(0xffffff, 2);
  key.position.set(-3, 5, 2);
  scene.add(key);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableZoom = false;
  controls.enablePan = false;
  controls.update();
  // Each texel stores the source image averaged over one screen-space cell.
  const source = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
  const grid = new THREE.Vector2();
  const palette = getComputedStyle(host);
  const material = new THREE.ShaderMaterial({
    uniforms: { paperColor: { value: new THREE.Color() }, inkColor: { value: new THREE.Color() }, sourceImage: { value: source.texture }, grid: { value: grid } },
    vertexShader: `
      varying vec2 screenUV;
      void main() {
        screenUV = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 screenUV;
      uniform vec3 paperColor;
      uniform vec3 inkColor;
      uniform sampler2D sourceImage;
      uniform vec2 grid;
      void main() {
        vec2 cell = screenUV * grid;
        vec4 sampleColor = texture2D(sourceImage, (floor(cell) + 0.5) / grid);
        float luminance = dot(sampleColor.rgb, vec3(0.2126, 0.7152, 0.0722));
        float radius = 0.50 * sqrt(clamp((0.96 - luminance) / 0.96, 0.0, 1.0));
        float distanceToCenter = length(fract(cell) - 0.5);
        float softness = max(fwidth(distanceToCenter), 0.001);
        float ink = step(0.001, radius) * (1.0 - smoothstep(radius - softness, radius + softness, distanceToCenter));
        gl_FragColor = vec4(mix(paperColor, inkColor, ink), 1.0);
      }
    `,
  });
  const paper = new THREE.Scene();
  paper.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
  const screenCamera = new THREE.Camera();
  const render = () => {
    material.uniforms.paperColor.value.setStyle(palette.getPropertyValue('--accent-soft').trim()).convertLinearToSRGB();
    material.uniforms.inkColor.value.setStyle(palette.getPropertyValue('--ink').trim()).convertLinearToSRGB();
    renderer.setRenderTarget(source);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(paper, screenCamera);
  };
  const resize = () => {
    const { width, height } = { width: host.clientWidth, height: host.clientHeight };
    if (!width || !height) return;
    const spacing = height / 32;
    grid.set(Math.ceil(width / spacing), Math.ceil(height / spacing));
    source.setSize(grid.x, grid.y);
    camera.right = 2.6 * width / height;
    camera.left = -camera.right;
    camera.top = 2.6;
    camera.bottom = -2.6;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    render();
  };
  host.append(renderer.domElement);
  resize();
  host.classList.add('ready');
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const root = document.documentElement;
  const themes = new MutationObserver(render);
  themes.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  root.addEventListener('transitionend', event => {
    if (event.target === root && event.propertyName === '--ink') render();
  }, { signal });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    themes.disconnect();
    controls.dispose();
    source.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  });
  controls.addEventListener('change', render);
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '傘の立体模型。ドラッグまたは矢印キーで回転');
  const step = Math.PI / 12;
  canvas.addEventListener('keydown', event => {
    const direction = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
    if (!direction) return;
    event.preventDefault();
    const orbit = new THREE.Spherical().setFromVector3(camera.position);
    orbit.theta += direction[0];
    orbit.phi = THREE.MathUtils.clamp(orbit.phi + direction[1], 0.01, Math.PI - 0.01);
    camera.position.setFromSpherical(orbit);
    controls.update();
  });
}
