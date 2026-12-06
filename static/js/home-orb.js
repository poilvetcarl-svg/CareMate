// CareMate homepage: the "living orb" hero (Three.js shader on an icosphere).
// If WebGL or the module fails to load, the CSS gradient orb underneath stays visible.
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const hero = document.querySelector('.lo-hero');
const canvas = document.getElementById('loOrb');
if (hero && canvas) start();

function start() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = () => innerWidth < 900;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  } catch (e) {
    return; // no WebGL: keep the CSS orb
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, small() ? 1.5 : 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 6;
  const uniforms = { uTime: { value: 0 }, uMouse: { value: new THREE.Vector2() } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      uniform float uTime; uniform vec2 uMouse; varying vec3 vN; varying vec3 vP; varying float vD;
      void main(){
        vec3 p = position;
        float d = sin(p.x*2.1+uTime*.9)*sin(p.y*2.6+uTime*.7)*sin(p.z*1.9+uTime*.8);
        d += .5*sin(p.y*4.3-uTime*1.1+uMouse.x*2.)*sin(p.x*3.7+uMouse.y*2.);
        p += normal * d * .18; vD = d;
        vN = normalize(normalMatrix*normal); vP = (modelViewMatrix*vec4(p,1.)).xyz;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec3 vN; varying vec3 vP; varying float vD;
      void main(){
        vec3 teal=vec3(.10,.61,.58), peach=vec3(.95,.63,.48), lav=vec3(.73,.71,.94), pearl=vec3(.97,.96,.94);
        float f = pow(1.-abs(dot(normalize(-vP), vN)), 2.2);
        vec3 c = mix(lav, teal, smoothstep(-.6,.6,vN.y));
        c = mix(c, peach, smoothstep(.1,.9,vN.x*.5+vD));
        c = mix(c, pearl, f*.75);
        gl_FragColor = vec4(c, 1.);
      }`
  });
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, small() ? 28 : 64), mat);
  scene.add(orb);

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = w >= 900;
    orb.position.set(wide ? 1.35 : 0, wide ? 0.25 : 0, 0);
    orb.scale.setScalar(wide ? 1 : 0.9);
  }
  addEventListener('resize', resize);
  resize();

  const target = new THREE.Vector2();
  addEventListener('pointermove', e => target.set(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5), { passive: true });

  const clock = new THREE.Clock();
  let running = false;
  function frame() {
    uniforms.uTime.value = clock.getElapsedTime();
    uniforms.uMouse.value.lerp(target, 0.04);
    orb.rotation.y += 0.0025;
    orb.rotation.x = uniforms.uMouse.value.y * 0.4;
    renderer.render(scene, camera);
  }
  function loop() {
    if (!running) return;
    frame();
    requestAnimationFrame(loop);
  }

  frame(); // first frame right away, so the orb shows even if animation is paused
  hero.classList.add('gl-on');
  if (reduce) return; // reduced motion: one still frame, no animation

  // Only animate while the hero is on screen
  new IntersectionObserver(([e]) => {
    const was = running;
    running = e.isIntersecting;
    if (running && !was) { clock.getDelta(); requestAnimationFrame(loop); }
  }).observe(hero);
}
