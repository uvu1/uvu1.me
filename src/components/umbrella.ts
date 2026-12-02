import * as THREE from 'three';

export function createUmbrella() {
  const umbrella = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x393939 });
  const fabric = new THREE.MeshStandardMaterial({
    color: 0x999999, roughness: 0.9, side: THREE.DoubleSide,
  });
  const panelCount = 8;
  const angle = 2 * Math.PI / panelCount;

  function surface(panel: number, along: number, across: number) {
    const a = panel * angle;
    const radius = 1.93 * along;
    const arch = Math.sin(Math.PI * across);
    const x = THREE.MathUtils.lerp(Math.cos(a), Math.cos(a + angle), across);
    const z = THREE.MathUtils.lerp(Math.sin(a), Math.sin(a + angle), across);
    const y = 1.49 - 0.89 * along ** 1.65 + 0.13 * arch * along ** 2;
    return new THREE.Vector3(radius * x, y, radius * z);
  }

  function tube(points: THREE.Vector3[], radius: number) {
    const path = new THREE.CatmullRomCurve3(points);
    umbrella.add(new THREE.Mesh(new THREE.TubeGeometry(path, 24, radius, 8, false), frame));
  }

  for (let panel = 0; panel < panelCount; panel++) {
    const geometry = new THREE.PlaneGeometry(1, 1, 12, 12);
    const positions = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    for (let i = 0; i < positions.count; i++) {
      const point = surface(panel, uv.getY(i), uv.getX(i));
      positions.setXYZ(i, point.x, point.y, point.z);
    }
    geometry.computeVertexNormals();
    umbrella.add(new THREE.Mesh(geometry, fabric));

    const rib = Array.from({ length: 9 }, (_, i) => surface(panel, i / 8, 0));
    rib.forEach(point => { point.y -= 0.025; });
    tube(rib, 0.028);
    tube([new THREE.Vector3(0, 0.29, 0), rib[4]], 0.026);
  }

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 3.14, 12), frame);
  shaft.position.y = 0.04;
  umbrella.add(shaft);
  const handle = Array.from({ length: 13 }, (_, i) => {
    const theta = Math.PI * i / 12;
    return new THREE.Vector3(0.23 * (Math.cos(theta) - 1), -1.53 - 0.23 * Math.sin(theta), 0);
  });
  handle.unshift(new THREE.Vector3(0, -1.23, 0));
  handle.push(new THREE.Vector3(-0.46, -1.43, 0));
  tube(handle, 0.081);
  umbrella.rotation.z = 0.34;
  return umbrella;
}
