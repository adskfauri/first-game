// 주문 카드·메뉴·로고용 그림을 3D 모델에서 찍어 낸다. WebGL이 없으면 2D 그림을 쓴다.
import { DirectionalLight, HemisphereLight, Mesh, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import { food3d, hasFood } from './foods.ts';
import { clay } from './geo.ts';
import { sprite } from './sprites.ts';

const PX = 160;
let gl: WebGLRenderer | null = null, off = false, timer = 0;
const scene = new Scene(), cam = new OrthographicCamera(-0.4, 0.4, 0.4, -0.4, 0.1, 10), mesh = new Mesh(undefined, clay());
const sun = new DirectionalLight('#ffeccb', 1.95); sun.position.set(-3, 6, 4);
scene.add(new HemisphereLight('#ffffff', '#e8c9a6', 1.8), sun, mesh);

const cache = new Map<string, HTMLCanvasElement>();
export const disable3dIcons = () => { off = true; };

export function icon(key: string): HTMLCanvasElement {
  let c = cache.get(key);
  if (c) return c;
  c = shoot(key) ?? sprite(key, PX);
  cache.set(key, c);
  return c;
}
function shoot(key: string): HTMLCanvasElement | null {
  if (off || !(hasFood(key) || key.includes(':'))) return null;
  try {
    if (!gl) { gl = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); gl.setPixelRatio(1); gl.setSize(PX, PX, false); gl.setClearColor(0, 0); }
    if (gl.getContext().isContextLost()) { release(); return null; }
    // 다 찍고 나면 WebGL 컨텍스트를 돌려준다(휴대폰은 개수 제한이 있다)
    clearTimeout(timer); timer = window.setTimeout(release, 4000);
    mesh.geometry = food3d(key);
    const el = key.startsWith('icon:') ? 1.15 : 0.9, c0 = mesh.geometry.boundingSphere!.center, up = Math.cos(el), dn = Math.sin(el);
    cam.position.set(c0.x, c0.y + dn * 4, c0.z + up * 4); cam.lookAt(c0);
    // 화면에 보이는 크기를 재서 꽉 차게 찍는다
    const p = mesh.geometry.attributes.position!; let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) - c0.x, y = (p.getY(i) - c0.y) * up - (p.getZ(i) - c0.z) * dn; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const r = Math.max(x1 - x0, y1 - y0) * 0.52, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    cam.left = mx - r; cam.right = mx + r; cam.bottom = my - r; cam.top = my + r; cam.updateProjectionMatrix();
    gl.render(scene, cam);
    const c = document.createElement('canvas'); c.width = c.height = PX;
    c.getContext('2d')!.drawImage(gl.domElement, 0, 0);
    return c;
  } catch { off = true; return null; }
}
function release() { if (gl) { const g = gl; gl = null; g.dispose(); g.forceContextLoss(); } }

/** 아주 작게 쓰는 도구 배지는 굵은 외곽선이 있는 2D 그림이 더 잘 보인다 */
export const badge = (key: string) => sprite(key, 120);

const urls = new Map<string, string>();
export function iconUrl(key: string): string {
  let u = urls.get(key);
  if (!u) { u = (key.startsWith('icon:') ? badge(key) : icon(key)).toDataURL(); urls.set(key, u); }
  return u;
}
