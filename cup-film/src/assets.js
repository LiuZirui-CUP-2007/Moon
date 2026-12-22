import * as THREE from 'three';
import seal from '../assets/seal.json';
import field from '../assets/field.png';
import order from '../assets/order.png';
const img = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
export async function tex(src, o = {}) { const t = new THREE.Texture(await img(src)); Object.assign(t, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }, o); t.needsUpdate = true; return t; }
export async function loadAssets() { return { seal, field: await tex(field), order: await tex(order, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }) }; }
