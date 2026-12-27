{
const $ = id => document.getElementById(id);
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
const alea = (a, b) => a + Math.random() * (b - a);
const borne = (v, a, b) => Math.max(a, Math.min(b, v));
const lisse = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const C = h => new THREE.Color(h).convertSRGBToLinear();

/* ---------- Réglages ---------- */
const TUILE = 8, VUE = 17, DEMI = 5, RAYON = .8;
const DEBUT = 540, FIN = 1080, MIN_PAR_S = 6;       // la journée dure 90 s
const GRAVITE = 36, SAUT = 13.5;
const COUT_CHOC = 20, COUT_CHUTE = 30;              // minutes perdues
const PIECES = [['demande', 'Demande'], ['tarifs', 'Tarifs'], ['texte', 'Texte']];

/* ---------- Son ---------- */
let ac = null, sortie, sonOn = true; const tampons = {};
const NIVEAUX = {etincelle:.35, piece:.6, casse:.9, saut:.35, elan:.7, choc:1, envoi:.9, modeia:.6, fin:.7, clic:.7};
function octets(b64) { const s = atob(b64), o = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i); return o.buffer; }
function initSon() {
  if (ac) { ac.resume(); return; }
  try {
    ac = new (window.AudioContext || window.webkitAudioContext)();
    sortie = ac.createDynamicsCompressor(); sortie.threshold.value = -8; sortie.knee.value = 6; sortie.ratio.value = 12; sortie.attack.value = .003;  // évite la saturation
    sortie.connect(ac.destination);
    for (const [n, b64] of Object.entries(window.SONS || {})) {
      ac.decodeAudioData(octets(b64), b => {
        const d = b.getChannelData(0); let max = .001, i = 0;
        for (let j = 0; j < d.length; j++) max = Math.max(max, Math.abs(d[j]));
        while (i < d.length && Math.abs(d[i]) < max * .12) i++;
        tampons[n] = {b, max, debut: Math.max(0, i / b.sampleRate - .01)};  // niveau égalisé, silence de tête sauté
      }, () => {});
    }
  } catch (e) { ac = null; }
}
function son(n, vitesse = 1) {
  if (!ac || !sonOn || !tampons[n]) return;
  const s = ac.createBufferSource(), g = ac.createGain();
  const t = tampons[n]; s.buffer = t.b; s.playbackRate.value = vitesse; g.gain.value = NIVEAUX[n] * .7 / t.max;
  s.connect(g).connect(sortie); s.start(0, t.debut);
}

/* Musique du film : guitare pendant les premières secondes, puis le beat (9,6 s) ; boucle calée sur les mesures de 2,4 s. */
const MUS = {tampon: null, source: null, gain: null, filtre: null, veut: false};
function lancerMusique() {
  MUS.veut = true; if (!ac) return;
  if (!MUS.tampon) {
    if (window.MUSIQUE && !MUS.decode) { MUS.decode = true; ac.decodeAudioData(octets(window.MUSIQUE), b => { MUS.tampon = b; window.MUSIQUE = null; if (MUS.veut) lancerMusique(); }, () => {}); }
    return;
  }
  if (MUS.source) MUS.source.stop();
  if (!MUS.gain) { MUS.gain = ac.createGain(); MUS.gain.gain.value = 0; MUS.filtre = ac.createBiquadFilter(); MUS.filtre.type = 'lowpass'; MUS.filtre.Q.value = .5; MUS.filtre.connect(MUS.gain).connect(sortie); }
  const s = MUS.source = ac.createBufferSource(); s.buffer = MUS.tampon; s.loop = true; s.loopStart = 9.6; s.loopEnd = 96; s.connect(MUS.filtre); s.start();
  ambianceMusique();
}
function ambianceMusique() {  // plus feutrée après un choc et sur l'écran de fin
  if (!MUS.gain) return;
  const fin = phase === 'fin', t = ac.currentTime;
  MUS.gain.gain.setTargetAtTime(!sonOn ? 0 : fin ? .5 : 1, t, .12);
  MUS.filtre.frequency.setTargetAtTime(fin ? 900 : etat.inv > .7 ? 450 : 20000, t, .08);
}
addEventListener('musique', () => { if (MUS.veut) lancerMusique(); });

/* ---------- Scène ---------- */
const canvas = $('vue');
const rendu = new THREE.WebGLRenderer({canvas, antialias: true, powerPreference: 'high-performance'});
rendu.outputEncoding = THREE.sRGBEncoding;
rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFSoftShadowMap;
let ratio = Math.min(devicePixelRatio || 1, 1.75);
const scene = new THREE.Scene(); scene.fog = new THREE.Fog(0xffffff, 45, 128);
const cam = new THREE.PerspectiveCamera(60, 1, .1, 400);
const hemi = new THREE.HemisphereLight(0xffffff, C('#8fb0ff'), .75); scene.add(hemi);
const soleil = new THREE.DirectionalLight(0xffffff, .85);
soleil.castShadow = true; soleil.shadow.mapSize.set(1024, 1024); soleil.shadow.bias = -.0006; soleil.shadow.normalBias = .03;
Object.assign(soleil.shadow.camera, {left: -16, right: 16, top: 34, bottom: -14, near: 1, far: 90});
scene.add(soleil, soleil.target);

/* Le monde se courbe à l'horizon : même déformation dans tous les matériaux. */
const uB = {value: new THREE.Vector2(0, .0017)};
const COURBE = 'float bz=max(0.,-mvPosition.z-10.);mvPosition.xy+=vec2(uB.x,-uB.y)*bz*bz;gl_Position=projectionMatrix*mvPosition;';
function courber(m) {
  m.onBeforeCompile = s => {
    s.uniforms.uB = uB;
    s.vertexShader = 'uniform vec2 uB;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n' + COURBE);
  };
  return m;
}
const mat = (h, o = {}) => courber(new THREE.MeshStandardMaterial({color: C(h), roughness: .7, ...o}));
const plat = (h, o = {}) => courber(new THREE.MeshBasicMaterial({color: C(h), ...o}));
const M = {
  papier: mat('#FFFBF3'), papier2: mat('#E9E6E4'), bleu: mat('#1B4DFF', {roughness: .35}), ciel: mat('#A9C8FF'),
  nuit: mat('#13204d', {roughness: .5}), corail: mat('#FF6B4A', {roughness: .4}), acier: mat('#5f80d6', {roughness: .45}),
  faisceau: plat('#1B4DFF', {transparent: true, opacity: .13, fog: false, depthWrite: false, side: THREE.DoubleSide}),
  brille: plat('#4F7BFF'), halo: plat('#3E6DFF', {transparent: true, opacity: .32, fog: false, depthWrite: false, side: THREE.DoubleSide}),
  tour: mat('#8FB2FF'), tour2: mat('#6C95F7'), nuage: mat('#ffffff', {roughness: 1, emissive: C('#7f9fe0'), emissiveIntensity: .35})
};

/* ---------- Dessins sur canvas ---------- */
function dessin(l, h, f) {
  const c = document.createElement('canvas'); c.width = l; c.height = h; f(c.getContext('2d'), l, h);
  const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 8; t.image0 = c; return t;
}
const TX = {
  sol: dessin(1024, 820, (g, l, h) => {
    g.fillStyle = '#FFFBF3'; g.fillRect(0, 0, l, h);
    g.strokeStyle = '#b4cbf8'; g.lineWidth = 6;
    for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(0, (i + .5) * h / 8); g.lineTo(l, (i + .5) * h / 8); g.stroke(); }
    g.fillStyle = '#1B4DFF'; g.fillRect(0, 0, 30, h); g.fillRect(l - 30, 0, 30, h);
    g.fillStyle = '#A9C8FF'; g.fillRect(48, 0, 10, h); g.fillRect(l - 58, 0, 10, h);
  }),
  balle: dessin(1024, 512, (g, l, h) => {
    const d = g.createLinearGradient(0, 0, 0, h); d.addColorStop(0, '#3f6bff'); d.addColorStop(1, '#123bd8');
    g.fillStyle = d; g.fillRect(0, 0, l, h);
    g.fillStyle = '#A9C8FF';
    for (let k = 0; k < 4; k++) { g.beginPath(); for (let y = 0; y <= h; y += 8) g.lineTo(k * l / 4 + Math.sin(y / h * Math.PI) * 120, y); for (let y = h; y >= 0; y -= 8) g.lineTo(k * l / 4 + 60 + Math.sin(y / h * Math.PI) * 120, y); g.fill(); }
    g.fillStyle = '#FFFBF3'; g.fillRect(0, h / 2 - 11, l, 22);
  }),
  demande: dessin(256, 256, g => {
    g.fillStyle = '#FFFBF3'; g.fillRect(12, 48, 232, 160); g.lineJoin = 'round'; g.lineWidth = 14; g.strokeStyle = '#1B4DFF';
    g.strokeRect(19, 55, 218, 146); g.beginPath(); g.moveTo(22, 60); g.lineTo(128, 142); g.lineTo(234, 60); g.stroke();
  }),
  tarifs: dessin(256, 256, g => {
    g.fillStyle = '#1B4DFF'; g.beginPath(); g.arc(128, 128, 114, 0, 7); g.fill();
    g.strokeStyle = '#A9C8FF'; g.lineWidth = 9; g.beginPath(); g.arc(128, 128, 94, 0, 7); g.stroke();
    g.fillStyle = '#FFFBF3'; g.font = '700 140px "Plus Jakarta Sans",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('€', 126, 136);
  }),
  texte: dessin(256, 256, g => {
    g.fillStyle = '#FFFBF3'; g.fillRect(44, 12, 168, 232); g.strokeStyle = '#1B4DFF'; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeRect(51, 19, 154, 218);
    g.fillStyle = '#1B4DFF'; g.fillRect(78, 52, 70, 18); g.fillStyle = '#A9C8FF'; for (let i = 0; i < 4; i++) g.fillRect(78, 92 + i * 32, i === 3 ? 56 : 100, 13);
  }),
  valider: dessin(512, 160, (g, l, h) => {
    g.fillStyle = '#1B4DFF'; g.fillRect(0, 0, l, h); g.fillStyle = '#FFFBF3'; g.font = '700 88px "Plus Jakarta Sans",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Valider', l / 2, h / 2 + 5);
  }),
  cadran: dessin(256, 256, g => {
    g.fillStyle = '#FFFBF3'; g.fillRect(0, 0, 256, 256); g.translate(128, 128); g.strokeStyle = g.fillStyle = '#050A1C'; g.lineCap = 'round';
    for (let i = 0; i < 12; i++) { g.save(); g.rotate(i * Math.PI / 6); g.fillRect(-5, -108, 10, i % 3 ? 14 : 28); g.restore(); }
    g.lineWidth = 15; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 58); g.stroke(); g.lineWidth = 10; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -82); g.stroke();
  }),
  fenetre: dessin(512, 360, (g, l, h) => {
    g.fillStyle = '#FFFBF3'; g.fillRect(0, 0, l, h); g.fillStyle = '#1B4DFF'; g.fillRect(0, 0, l, 58);
    g.fillStyle = '#A9C8FF'; for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(34 + i * 34, 29, 10, 0, 7); g.fill(); }
    g.fillStyle = '#050A1C'; g.fillRect(40, 94, 210, 26); g.fillStyle = '#cfdefb'; for (let i = 0; i < 4; i++) g.fillRect(40, 146 + i * 34, 432 - (i % 2) * 90, 15);
    g.fillStyle = '#1B4DFF'; g.fillRect(330, 296, 142, 40);
  }),
  fleche: dessin(128, 256, g => {
    g.fillStyle = '#1B4DFF'; g.fillRect(0, 0, 128, 256); g.strokeStyle = '#FFFBF3'; g.lineWidth = 18; g.lineCap = g.lineJoin = 'round';
    for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(30, 78 + i * 70); g.lineTo(64, 40 + i * 70); g.lineTo(98, 78 + i * 70); g.stroke(); }
  })
};
const texMat = (t, o = {}) => courber(new THREE.MeshStandardMaterial({map: t, roughness: .75, ...o}));
M.sol = [M.bleu, M.bleu, texMat(TX.sol), M.ciel, M.bleu, M.bleu];
for (const [k] of PIECES) M[k] = courber(new THREE.MeshBasicMaterial({map: TX[k], transparent: true, alphaTest: .4, side: THREE.DoubleSide}));
M.valider = courber(new THREE.MeshBasicMaterial({map: TX.valider})); M.cadran = texMat(TX.cadran); M.fenetre = texMat(TX.fenetre); M.fleche = courber(new THREE.MeshBasicMaterial({map: TX.fleche}));

const G = {
  boite: new THREE.BoxGeometry(1, 1, 1), sol: new THREE.BoxGeometry(DEMI * 2, 1, TUILE - .12), plan: new THREE.PlaneGeometry(1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 28), cone: new THREE.ConeGeometry(1, 1, 28), sph: new THREE.SphereGeometry(1, 20, 14),
  octa: new THREE.OctahedronGeometry(.3), anneau: new THREE.TorusGeometry(2.3, .22, 12, 48), anse: new THREE.TorusGeometry(1, .24, 10, 24),
  rond: new THREE.RingGeometry(.75, 1, 32), disque: new THREE.CircleGeometry(2.2, 40), pointe: new THREE.ConeGeometry(1, 1, 6)
};
function maille(g, m, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, ombre = true) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.set(sx, sy, sz); o.castShadow = ombre; o.receiveShadow = ombre; return o;
}
const groupe = (...e) => { const g = new THREE.Group(); g.add(...e); return g; };

/* Avion en papier */
const gAvion = new THREE.BufferGeometry();
gAvion.setAttribute('position', new THREE.Float32BufferAttribute([0,0,-1.6, -1.1,.25,1, -.12,.05,1, 0,0,-1.6, .12,.05,1, 1.1,.25,1, 0,0,-1.6, -.12,.05,1, 0,-.5,1, 0,0,-1.6, 0,-.5,1, .12,.05,1], 3));
gAvion.computeVertexNormals();
M.avion = mat('#FFFBF3', {side: THREE.DoubleSide, flatShading: true, emissive: C('#A9C8FF'), emissiveIntensity: .25});

/* ---------- Ciel ---------- */
const uC = {haut: {value: new THREE.Color()}, bas: {value: new THREE.Color()}, astre: {value: new THREE.Color()}, pos: {value: new THREE.Vector3(0, .3, -1)}, etoiles: {value: 0}};
const ciel = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: uC,
  vertexShader: 'varying vec3 v;void main(){v=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 v;uniform vec3 haut,bas,astre,pos;uniform float etoiles;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}
  void main(){vec3 d=normalize(v);vec3 c=mix(bas,haut,smoothstep(-.12,.62,d.y));float a=dot(d,normalize(pos));
  c=mix(c,astre,smoothstep(.9962,.9968,a));c+=astre*.28*pow(max(a,0.),28.);
  vec2 q=vec2(atan(d.x,-d.z)*46.,d.y*60.);vec2 f=fract(q)-.5;c+=etoiles*step(.93,h(floor(q)))*smoothstep(.13,.02,length(f))*smoothstep(.05,.3,d.y);
  gl_FragColor=vec4(c,1.);
  #include <encodings_fragment>
  }`
}));
ciel.frustumCulled = false; scene.add(ciel);
// moment, haut, bas, astre, lumière, intensité, étoiles, hauteur de l'astre
const HEURES = [
  [0, '#4F86FF', '#FFE6CF', '#FFFBF3', '#fff3e8', .56, 0, .16],
  [.4, '#1B4DFF', '#BCD4FF', '#FFFBF3', '#ffffff', .62, 0, .5],
  [.75, '#2438B8', '#FFA778', '#FFE3C4', '#ffc9a0', .66, 0, .2],
  [1, '#050A1C', '#2B4BC4', '#DCE8FF', '#a9c0ff', .5, 1, .3]
].map(k => k.map((v, i) => i > 0 && i < 5 ? C(v) : v));
const fondu = new THREE.Color();
function peindreCiel(p) {
  let i = 0; while (i < HEURES.length - 2 && p > HEURES[i + 1][0]) i++;
  const a = HEURES[i], b = HEURES[i + 1], k = borne((p - a[0]) / (b[0] - a[0]), 0, 1);
  uC.haut.value.lerpColors(a[1], b[1], k); uC.bas.value.lerpColors(a[2], b[2], k); uC.astre.value.lerpColors(a[3], b[3], k);
  soleil.color.lerpColors(a[4], b[4], k); soleil.intensity = a[5] + (b[5] - a[5]) * k; hemi.intensity = .56 - .14 * borne((p - .7) / .3, 0, 1);
  uC.etoiles.value = a[6] + (b[6] - a[6]) * k; uC.pos.value.set(.32, a[7] + (b[7] - a[7]) * k, -1);
  scene.fog.color.copy(fondu.copy(uC.bas.value).lerp(uC.haut.value, .12));
}

/* ---------- Sphère ---------- */
const corps = maille(new THREE.SphereGeometry(RAYON, 48, 32), texMat(TX.balle, {roughness: .22, metalness: .1, emissive: C('#1B4DFF'), emissiveIntensity: .22}));
const reflet = new THREE.Mesh(new THREE.SphereGeometry(RAYON * 1.07, 32, 24), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {uB, f: {value: .8}},
  vertexShader: 'uniform vec2 uB;varying float r;void main(){vec4 mvPosition=modelViewMatrix*vec4(position,1.);vec3 n=normalize(normalMatrix*normal);r=pow(1.-max(dot(n,normalize(-mvPosition.xyz)),0.),2.6);' + COURBE + '}',
  fragmentShader: 'varying float r;uniform float f;void main(){gl_FragColor=vec4(vec3(.55,.75,1.)*r*f,1.);}'
}));
const orbite = maille(new THREE.TorusGeometry(1.15, .045, 8, 48), M.brille, 0, 0, 0, 1, 1, 1, false);
const balle = groupe(corps, reflet, orbite); scene.add(balle);

/* Particules : feuilles, éclats, traînée */
const muet = new THREE.Object3D();
function essaim(geo, m, n) {
  const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; const l = [];
  for (let i = 0; i < n; i++) l.push({v: 0, p: new THREE.Vector3(), d: new THREE.Vector3(), r: new THREE.Vector3(), t: 1});
  scene.add(im); let c = 0;
  return {
    jet(x, y, z, qte, force, t) { for (let i = 0; i < qte; i++) { const e = l[c++ % n]; e.v = alea(.7, 1.3); e.t = t * alea(.6, 1.2); e.p.set(x + alea(-1, 1), y + alea(-.6, .9), z + alea(-.6, .6)); e.d.set(alea(-1, 1) * force, alea(.2, 1) * force, alea(-1.5, .1) * force - etat.v * .85); e.r.set(alea(-9, 9), alea(-9, 9), alea(0, 6)); } },
    maj(dt, g) { l.forEach((e, i) => { if (e.v > 0) { e.v -= dt; e.d.y -= g * dt; e.d.multiplyScalar(1 - dt * .9); e.p.addScaledVector(e.d, dt); } muet.position.copy(e.p); muet.rotation.set(e.r.x * e.v, e.r.y * e.v, e.r.z); muet.scale.setScalar(e.v > 0 ? e.t * Math.min(1, e.v * 2.5) : 0); muet.updateMatrix(); im.setMatrixAt(i, muet.matrix); }); im.instanceMatrix.needsUpdate = true; }
  };
}
const feuilles = essaim(new THREE.PlaneGeometry(.75, 1), mat('#FFFBF3', {side: THREE.DoubleSide, emissive: C('#A9C8FF'), emissiveIntensity: .2}), 170);
const eclats = essaim(new THREE.OctahedronGeometry(.17), plat('#5D86FF'), 150);
const NT = 22, trainee = new THREE.InstancedMesh(G.sph, plat('#6E95FF', {transparent: true, opacity: .2, depthWrite: false}), NT);
trainee.frustumCulled = false; scene.add(trainee); const passe = Array.from({length: NT}, () => new THREE.Vector3(0, -50, 0));

/* ---------- Objets de la route ---------- */
// hx, h, hz : demi-largeur, hauteur, demi-profondeur de collision
const OBJETS = {
  pile() {
    const g = new THREE.Group(); let y = 0;
    for (let i = 0; i < 7; i++) { const e = alea(.18, .3), m = maille(G.boite, i % 3 === 2 ? M.ciel : i % 2 ? M.papier2 : M.papier, alea(-.1, .1), y + e / 2, alea(-.1, .1), 2.1, e, 1.5); m.rotation.y = alea(-.13, .13); g.add(m); y += e; }
    return {g, hx: 1.05, h: y, hz: .75, dur: true};
  },
  casier() {
    const g = groupe(maille(G.boite, M.nuit, 0, 1.6, 0, 2.1, 3.2, 1.7));
    for (let i = 0; i < 3; i++) g.add(maille(G.boite, M.acier, 0, .6 + i, .87, 1.8, .84, .08), maille(G.boite, M.papier, 0, .72 + i, .95, .6, .1, .1));
    return {g, hx: 1.05, h: 3.2, hz: .85, dur: true};
  },
  barre() {
    const g = groupe(maille(G.boite, M.corail, 0, .62, 0, 9.4, .5, .4));
    for (const x of [-4.5, -1.5, 1.5, 4.5]) g.add(maille(G.boite, M.nuit, x, .45, 0, .34, .9, .7));
    for (let i = 0; i < 6; i++) g.add(maille(G.boite, M.papier, -3.75 + i * 1.5, .62, .02, .5, .52, .42));
    return {g, hx: 4.7, h: .9, hz: .3, dur: true};
  },
  reveil() {
    const face = maille(G.cyl, [M.corail, M.cadran, M.cadran], 0, 0, 0, 1.25, .7, 1.25); face.rotation.set(Math.PI / 2, 0, 0); face.rotation.order = 'YXZ';
    const c1 = maille(G.sph, M.nuit, -.75, 1.25, 0, .42, .3, .42), c2 = maille(G.sph, M.nuit, .75, 1.25, 0, .42, .3, .42);
    const r = groupe(face, c1, c2, maille(G.boite, M.nuit, -.7, -1.2, 0, .2, .5, .2), maille(G.boite, M.nuit, .7, -1.2, 0, .2, .5, .2)); r.position.y = 1.4;
    return {g: groupe(r), hx: 1.15, h: 2.7, hz: .45, dur: true, va: alea(0, 6), r};
  },
  etincelle() { return {g: groupe(maille(G.octa, M.brille, 0, 0, 0, 1, 1.35, 1, false), maille(G.octa, M.halo, 0, 0, 0, 1.7, 2.1, 1.7, false)), prise: true}; },
  piece() {
    const manque = PIECES.map(p => p[0]).filter(k => !etat.a[k]); const l = manque.length ? manque : PIECES.map(p => p[0]);
    const k = l[etat.tour++ % l.length], im = maille(G.plan, M[k], 0, 0, 0, 2, 2, 2, false);
    const sol = maille(G.rond, M.halo, 0, -1.2, 0, 1.3, 1.3, 1.3, false); sol.rotation.x = -Math.PI / 2;
    const fa = maille(G.cyl, M.faisceau, 0, 1.2, 0, .9, 4.6, .9, false); return {g: groupe(im, sol, fa), prise: true, k, im};
  },
  tremplin() { const p = maille(G.boite, M.bleu, 0, .16, 0, 3, .3, 1.7), t = maille(G.boite, M.papier, 0, .36, 0, 2.5, .12, 1.25), a = maille(G.rond, M.brille, 0, .43, 0, .5, .5, .5, false); a.rotation.x = -Math.PI / 2; return {g: groupe(p, t, a), ressort: t}; },
  turbo() { const p = maille(G.plan, M.fleche, 0, .03, 0, 2.2, 4.4, 1, false); p.rotation.x = -Math.PI / 2; return {g: groupe(p), turbo: true}; },
  portail() {
    const s = maille(G.boite, [M.bleu, M.bleu, M.bleu, M.bleu, M.valider, M.valider], 0, 5.3, 0, 3.4, 1.06, .3), v = maille(G.disque, M.halo, 0, 2.35, 0, 1, 1, 1, false);
    return {g: groupe(maille(G.anneau, M.bleu, 0, 2.35, 0), v, maille(G.boite, M.papier, -2.5, .25, 0, .9, .5, .9), maille(G.boite, M.papier, 2.5, .25, 0, .9, .5, .9), s), portail: true, v};
  }
};

/* Décor suspendu de part et d'autre de la route */
const DECOR = [
  () => groupe(maille(G.cyl, M.bleu, 0, 0, 0, 1.1, 13, 1.1, false), maille(G.cone, M.papier, 0, 7.6, 0, 1.1, 2.3, 1.1, false), maille(G.cone, M.nuit, 0, 8.45, 0, .4, .75, .4, false), maille(G.cyl, M.acier, 0, -6.9, 0, 1.14, .9, 1.14, false), maille(G.cyl, M.corail, 0, -7.8, 0, 1.08, 1.1, 1.08, false)),
  () => { const a = maille(G.anse, M.papier, 2.3, 0, 0, 1.25, 1.25, 1.25, false); return groupe(maille(G.cyl, M.papier, 0, 0, 0, 2.3, 4.2, 2.3, false), maille(G.cyl, M.bleu, 0, .2, 0, 2.33, 1, 2.33, false), maille(G.cyl, M.nuit, 0, 2.08, 0, 2.05, .1, 2.05, false), a); },
  () => groupe(maille(G.boite, [M.bleu, M.bleu, M.bleu, M.bleu, M.fenetre, M.fenetre], 0, 0, 0, 8.6, 6, .4, false)),
  () => { const g = new THREE.Group(); for (let i = 0; i < 9; i++) { const m = maille(G.boite, [M.papier, M.ciel, M.papier2][i % 3], alea(-.3, .3), i * .85 - 5, alea(-.3, .3), 5.2, .8, 4, false); m.rotation.y = alea(-.25, .25); g.add(m); } return g; },
  () => { const m = new THREE.Mesh(gAvion, M.avion); m.scale.setScalar(2.2); return groupe(m); },
  () => { const f = maille(G.cyl, [M.corail, M.cadran, M.cadran], 0, 0, 0, 3, 1.2, 3, false); f.rotation.x = Math.PI / 2; return groupe(f, maille(G.sph, M.nuit, -1.9, 3, 0, 1, .7, 1, false), maille(G.sph, M.nuit, 1.9, 3, 0, 1, .7, 1, false)); }
];
const nuage = () => groupe(maille(G.sph, M.nuage, 0, 0, 0, 3.2, 1.5, 2, false), maille(G.sph, M.nuage, 2.8, -.3, 0, 2.2, 1.1, 1.6, false), maille(G.sph, M.nuage, -2.9, -.35, .2, 2, 1, 1.5, false), maille(G.sph, M.nuage, .8, 1, 0, 1.9, 1.3, 1.6, false));

/* ---------- Motifs : un tableau de tuiles, null = trou ---------- */
const LIGNES = [-3, 0, 3], une = () => LIGNES[Math.floor(Math.random() * 3)];
const file = (x, n = 4, y = 1) => Array.from({length: n}, (_, i) => ['etincelle', x, 1 + i * 6.4 / n, y]);
const arc = x => [0, 1, 2, 3].map(i => ['etincelle', x, 1 + i * 2, 2.6 + Math.sin((i + .5) / 4 * Math.PI) * 1.6]);
const MOTIFS = [
  () => { const x = une(); return [LIGNES.filter(l => l !== x).map(l => ['pile', l, 4]), file(x)]; },
  () => { const a = une(), b = LIGNES.filter(l => l !== a)[Math.floor(alea(0, 2))]; return [[['casier', a, 4], ['piece', b, 4]], file(b, 3)]; },
  () => [[['barre', 0, 5]], file(une())],
  () => { const x = une(); return [[['tremplin', x, 6]], null, [...file(x, 3), ['piece', une(), 6]]].map((t, i) => i === 1 ? {trou: true, o: arc(x)} : t); },
  () => [{trou: true, o: arc(0)}, [['pile', une(), 6]]],
  () => [[['reveil', 0, 4]], [['piece', une(), 4]]],
  () => { const x = une(); return [[['turbo', x, 4]], [...file(x, 3)], LIGNES.map(l => ['pile', l, 4])]; },
  () => [[['casier', -3, 4], ['casier', 3, 4], ['piece', 0, 4]], file(0, 3)],
  () => { const x = une(), y = LIGNES.filter(l => l !== x)[0]; return [[['casier', x, 2], ['pile', y, 6]], [['piece', x, 4]]]; }
];
const DURS = [
  () => [[['reveil', 0, 2]], [['reveil', 0, 5]], [['piece', une(), 4]]],
  () => [[['barre', 0, 5]], file(0, 3), [['barre', 0, 2]], [['piece', une(), 4]]],
  () => [{trou: true, o: arc(-3)}, file(0), {trou: true, o: arc(3)}, [['piece', une(), 5]]],
  () => { const x = une(); return [LIGNES.filter(l => l !== x).map(l => ['casier', l, 4]), [['barre', 0, 6]], [['piece', une(), 5]]]; }
];

/* ---------- État ---------- */
let phase = 'menu', etat, tuiles = [], file_ = [], suivante = 0, avions = [], decorD = 0;
let record = 0; try { record = +localStorage.getItem('avant18h.record') || 0; } catch (e) {}
function nouvelEtat() {
  return {d: 0, x: 0, y: RAYON, vx: 0, vy: 0, v: 15, t: 0, min: DEBUT, a: {}, tour: 0, devis: 0, serie: 0, pts: 0, perdu: 0, casses: 0, meilleure: 0,
    elan: 1, tElan: 0, tIA: 0, tTurbo: 0, inv: 0, sauts: 0, sol: true, coyote: 0, tampon: 0, ecrase: 0, gamme: 0, tGamme: 0, secousse: 0, portailVu: false, tuto: 0};
}
function depart(tuto) {
  tuiles.forEach(t => scene.remove(t.g)); avions.forEach(a => scene.remove(a.m)); avions = []; tuiles = []; suivante = 0; decorD = 0;
  etat = nouvelEtat();
  file_ = [[], [], []];
  if (tuto) file_.push(file(-3, 3), [['piece', -3, 4]], [], file(3, 3), [['piece', 3, 4]], [], [['barre', 0, 4]], [], [['piece', 0, 4]], [], []);
  while (suivante * TUILE < VUE * TUILE) poser();
  passe.forEach(p => p.set(0, RAYON, 0));
}
function poser() {
  if (!file_.length) {
    const tous = etat.a.demande && etat.a.tarifs && etat.a.texte;
    if (tous && !etat.portailVu) { etat.portailVu = true; file_.push([['portail', alea(-2.4, 2.4), 4]], []); }
    else { const dur = etat.t > 28 && Math.random() < borne((etat.t - 20) / 110, 0, .5), l = dur ? DURS : MOTIFS; file_.push(...l[Math.floor(Math.random() * l.length)]()); if (etat.t < 55) file_.push([]); }
  }
  const s = file_.shift(), trou = !!s.trou, liste = trou ? s.o : s, i = suivante++, g = new THREE.Group();
  g.position.z = -(i + .5) * TUILE;
  if (!trou) { const f = maille(G.sol, M.sol, 0, -.5, 0); g.add(f); }
  const objets = liste.map(([type, x, dz, y]) => { const o = OBJETS[type](); o.type = type; o.x = x; o.d = i * TUILE + dz; o.y = y !== undefined ? y : type === 'piece' ? 1.35 : 0; o.g.position.set(x, o.y, TUILE / 2 - dz); g.add(o.g); return o; });
  if (i % 2 === 0) for (const c of [-1, 1]) {
    if (Math.random() < .5) { const d = DECOR[Math.floor(Math.random() * DECOR.length)](); d.position.set(c * alea(14, 25), alea(-4, 6), alea(-3, 3)); d.rotation.set(alea(-.2, .2), -c * alea(.2, .6), alea(-.25, .25)); d.userData.bob = alea(0, 6); d.userData.y = d.position.y; g.add(d); (g.userData.decor = g.userData.decor || []).push(d); }
    const h = alea(16, 34); g.add(maille(G.boite, Math.random() < .5 ? M.tour : M.tour2, c * alea(28, 60), -30 + h / 2, 0, alea(6, 11), h, 9, false));
    if (Math.random() < .55) { const n = nuage(); n.position.set(c * alea(10, 40), alea(-11, -5), 0); n.scale.setScalar(alea(.8, 1.7)); g.add(n); }
  }
  scene.add(g); tuiles.push({i, g, trou, objets, monte: etat.d === 0 ? 1 : 0});
}

/* ---------- Affichage ---------- */
$('pieces').innerHTML = PIECES.map(([k, n]) => `<div id="p-${k}"><img alt="" src="${TX[k].image0.toDataURL()}">${n}</div>`).join('');
const barres = [...document.querySelectorAll('#elan i')], jourI = document.querySelector('#jour i');
const heureTxt = m => { m = Math.min(FIN, Math.floor(m)); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
const duree = m => m >= 60 ? Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0') : m + ' min';
let dernier = {};
const ecrire = (id, v) => { if (dernier[id] !== v) { dernier[id] = v; $(id).textContent = v; } };
function rejouer(el, cl) { el.classList.remove(cl); void el.offsetWidth; el.classList.add(cl); }
function annoncer(t) { if (phase !== 'jeu') return; $('annonce').textContent = t; rejouer($('annonce'), 'go'); }
function consigne(t) { if (dernier.co === t) return; dernier.co = t; $('consigne').hidden = !t; if (t) $('consigne').textContent = t; }
function majHud() {
  ecrire('hTxt', heureTxt(etat.min)); ecrire('nDevis', String(etat.devis)); ecrire('lDevis', etat.devis > 1 ? 'devis envoyés' : 'devis envoyé'); ecrire('nPts', etat.pts.toLocaleString('fr-FR') + ' pts');
  jourI.style.transform = `scaleX(${borne((etat.min - DEBUT) / (FIN - DEBUT), 0, 1)})`;
  barres.forEach((b, i) => b.style.transform = `scaleX(${borne(etat.elan * 3 - i, 0, 1)})`);
  for (const [k] of PIECES) $('p-' + k).classList.toggle('ok', !!etat.a[k]);
  $('ia').classList.toggle('on', etat.tIA > 0);
  if (dernier.feutre !== etat.inv > .7) { dernier.feutre = etat.inv > .7; ambianceMusique(); }
  const tactile = matchMedia('(pointer:coarse)').matches, n = PIECES.filter(p => etat.a[p[0]]).length;
  let c = '';
  if (etat.tIA > 0) c = 'Mode IA : foncez, plus rien ne vous arrête';
  else if (n === 3) c = etat.devis ? '' : 'Devis complet : visez le portail « Valider »';
  else if (!etat.devis && etat.d < 38) c = tactile ? 'Glissez le doigt pour vous diriger' : 'Dirigez-vous avec les flèches';
  else if (!etat.devis && etat.d > 58 && etat.d < 80) c = tactile ? 'Touchez « Sauter »' : 'Espace pour sauter';
  else if (!etat.devis && etat.d >= 38 && etat.d <= 58) c = 'Ramassez les trois pièces du devis';
  else if (etat.devis === 1 && etat.t < 26 && etat.elan > .34) c = tactile ? 'Touchez « Élan » pour pulvériser un obstacle' : 'Maj pour pulvériser un obstacle';
  consigne(c);
}

/* ---------- Actions ---------- */
const touches = {}; let glisse = null;
function sauter() { etat.tampon = .14; }
function elancer() {
  if (etat.tElan > 0 || etat.elan < .33) return;
  etat.elan = Math.max(0, etat.elan - 1 / 3); etat.tElan = .5; if (phase === 'jeu') son('elan'); etat.vy = Math.max(etat.vy, 0);
}
function perdre(m, t) {
  etat.min += m; etat.perdu += m; etat.serie = 0; etat.inv = 1.4; etat.secousse = .5;
  if (phase === 'jeu') { son('choc'); annoncer(t); rejouer($('heure'), 'perdu'); }
}
function casser(o, z) {
  o.fini = true; o.g.visible = false; feuilles.jet(o.x, o.h / 2, z, o.type === 'pile' ? 34 : 16, 9, 1); eclats.jet(o.x, o.h / 2, z, 14, 9, 1.2);
}
function envoyer(o) {
  o.fini = true; etat.devis++; etat.serie++; etat.meilleure = Math.max(etat.meilleure, etat.serie); etat.pts += 500 * etat.serie; etat.a = {}; etat.portailVu = false; etat.elan = 1;
  eclats.jet(o.x, 3, -o.d - 9, 46, 11, .9); o.ouvre = 1; o.v.visible = false;
  const m = new THREE.Mesh(gAvion, M.avion); m.position.set(etat.x, 2.5, -o.d - 2); scene.add(m); avions.push({m, t: 0, c: Math.random() < .5 ? -1 : 1});
  if (phase !== 'jeu') return;
  son('envoi');
  if (etat.serie % 3 === 0) { etat.tIA = 6; son('modeia', 1.3); annoncer('Mode IA'); }
  else annoncer(etat.serie > 1 ? 'Devis envoyé ×' + etat.serie : 'Devis envoyé');
}

/* Pilote automatique de l'écran d'accueil */
function pilote() {
  let best = -1e9, bx = 0;
  for (let x = -4; x <= 4; x += .5) {
    let s = -Math.abs(x - etat.x) * .25;
    for (const t of tuiles) for (const o of t.objets) { if (o.fini) continue; const dd = o.d - etat.d; if (dd < -.5 || dd > 20) continue; const e = Math.abs(o.x - x), p = 1 - dd / 24;
      if (o.dur && o.type !== 'barre' && e < o.hx + 1) s -= 30 * p; if (o.prise && e < 1) s += (o.k ? 14 : 2) * p; if (o.portail) s -= e * 8 * p; }
    if (s > best) { best = s; bx = x; }
  }
  if (etat.sol) for (const t of tuiles) { const dd = t.i * TUILE - etat.d; if (t.trou && dd > 0 && dd < 2.2) sauter(); for (const o of t.objets) if (o.type === 'barre' || (o.dur && Math.abs(o.x - etat.x) < o.hx + .7)) { const e = o.d - etat.d; if (e > 0 && e < 5) o.h > 2 ? elancer() : sauter(); } }
  return borne((bx - etat.x) * 1.4, -1, 1);
}

/* ---------- Simulation ---------- */
function simuler(dt) {
  const e = etat, auto = phase === 'menu' || api.auto;
  e.t += dt;
  if (phase === 'jeu') { e.min += dt * MIN_PAR_S; if (e.min >= FIN) return terminer(); }
  for (const k of ['tElan', 'tIA', 'tTurbo', 'inv', 'coyote', 'tampon', 'tGamme']) e[k] = Math.max(0, e[k] - dt);
  if (!e.tGamme) e.gamme = 0;
  const base = phase === 'menu' ? 15 : 17 + Math.min(11, e.t * .13);
  e.v = lisse(e.v, base + (e.tElan ? 20 : 0) + (e.tTurbo ? 9 : 0) + (e.tIA ? 9 : 0), 9, dt);
  e.d += e.v * dt;

  let dir = auto ? pilote() : (touches.d ? 1 : 0) - (touches.g ? 1 : 0);
  if (glisse && !auto) dir = borne((glisse.x0 + (glisse.x - glisse.px) * glisse.k - e.x) * 1.5, -1.5, 1.5);
  e.vx = lisse(e.vx, dir * (12 + e.v * .12), 11, dt); e.x += e.vx * dt;
  if (Math.abs(e.x) > DEMI - RAYON) { e.x = Math.sign(e.x) * (DEMI - RAYON); e.vx *= -.25; }

  const gr = e.tIA ? 1.4 : 1, tu = tuiles.find(t => t.i === Math.floor(e.d / TUILE)), solide = tu && !tu.trou, bas = RAYON * gr;
  if (e.sol && !solide) { e.sol = false; e.coyote = .1; }
  if (e.tampon && (e.sol || e.coyote || e.sauts < 2)) {
    e.sauts = e.sol || e.coyote ? 1 : 2; e.vy = e.sauts === 2 ? SAUT * .88 : SAUT; e.sol = false; e.coyote = e.tampon = 0; e.ecrase = -.28; if (phase === 'jeu') son('saut', e.sauts === 2 ? 1.25 : 1);
  }
  if (!e.sol) {
    e.vy -= GRAVITE * (e.tElan ? .25 : 1) * dt; const av = e.y; e.y += e.vy * dt;
    if (solide && e.y <= bas && e.vy < 0 && av > bas - .9) { e.y = bas; e.ecrase = borne(-e.vy / 45, 0, .4); e.vy = 0; e.sol = true; e.sauts = 0; }
    if (e.y < -11) { perdre(COUT_CHUTE, '30 min perdues'); e.y = 7; e.vy = 0; e.sauts = 0; }
  } else e.y = lisse(e.y, bas, 14, dt);

  const fort = e.tElan > 0 || e.tIA > 0;
  for (const t of tuiles) for (const o of t.objets) {
    if (o.va !== undefined) { o.va += dt * 2.1; o.x = Math.sin(o.va) * 3.3; o.g.position.x = o.x; o.r.rotation.z = -Math.cos(o.va) * .3; }
    if (o.fini) continue;
    const dd = o.d - e.d; if (dd > 14 || dd < -3) continue;
    const dx = o.x - e.x, ax = Math.abs(dx);
    if (o.prise) {
      const aim = e.tIA ? 9 : 2.4, dist = Math.hypot(dx, dd, o.y - e.y);
      if (dist < aim && dd > -2) { const k = 1 - Math.exp(-(e.tIA ? 9 : 7) * dt); o.x -= dx * k; o.y += (e.y - o.y) * k; o.g.position.x = o.x; o.g.position.y = o.y; }
      if (Math.abs(dd) < 1.2 && ax < 1.45 && Math.abs(o.y - e.y) < 1.7) {
        o.fini = true; o.g.visible = false;
        if (o.k) { const neuf = !e.a[o.k]; e.a[o.k] = true; e.pts += 100; eclats.jet(o.x, o.y, -o.d, 22, 8, 1.1); if (phase === 'jeu') { son('piece'); if (neuf) annoncer(PIECES.find(p => p[0] === o.k)[1]); } }
        else { e.pts += 10; e.elan = Math.min(1, e.elan + .07); e.gamme = Math.min(12, e.gamme + 1); e.tGamme = .7; eclats.jet(o.x, o.y, -o.d, 4, 5, .7); if (phase === 'jeu') son('etincelle', Math.pow(2, e.gamme / 12)); }
      }
    } else if (o.dur) {
      if (ax < o.hx + .55 * gr && Math.abs(dd) < o.hz + .6 && e.y - bas < o.h - .15 && e.y > -.5) {
        if (fort) { casser(o, -o.d); e.casses++; e.pts += 50; e.secousse = Math.max(e.secousse, .22); if (phase === 'jeu') son('casse', alea(1.1, 1.4)); }
        else if (!e.inv) { casser(o, -o.d); perdre(COUT_CHOC, '20 min perdues'); e.v *= .45; if (phase === 'jeu') son('casse', 1.2); }
      }
    } else if (o.ressort) { if (ax < 1.9 && Math.abs(dd) < 1.2 && e.y < bas + .5) { o.fini = true; e.vy = 17.5; e.sol = false; e.sauts = 1; e.ecrase = -.35; o.ressort.position.y = .75; if (phase === 'jeu') son('saut', .8); } }
    else if (o.turbo) { if (ax < 1.7 && Math.abs(dd) < 2.2 && e.y < bas + .5) { o.fini = true; e.tTurbo = 1; e.elan = Math.min(1, e.elan + 1 / 3); if (phase === 'jeu') son('elan', 1.2); } }
    else if (o.portail && dd <= 0) { if (ax < 2.3 && e.y < 5 && e.y > -.5) envoyer(o); else { o.fini = true; e.portailVu = false; annoncer('Portail manqué'); } }
  }

  while (tuiles.length && (tuiles[0].i + 2.5) * TUILE < e.d) scene.remove(tuiles.shift().g);
  while (suivante * TUILE < e.d + VUE * TUILE) poser();
}

/* ---------- Image ---------- */
let temps = 0; const cible = new THREE.Vector3(), axeX = new THREE.Vector3(1, 0, 0), axeZ = new THREE.Vector3(0, 0, 1); let camX = 0, camY = 4, fov = 60, orb = 1;
function dessiner(dt) {
  const e = etat, z = -e.d; temps += dt;
  for (const t of tuiles) {
    if (t.monte < 1) t.monte = Math.min(1, t.monte + dt * 1.3);
    const k = 1 - t.monte; t.g.position.y = -26 * k * k * k;
    for (const o of t.objets) { if (o.ouvre && o.ouvre < 2.4) { o.ouvre += dt * 5; o.g.scale.setScalar(o.ouvre); } if (o.fini) continue; if (o.im) { o.im.rotation.y = Math.sin(temps * 2.4 + o.d) * .55; o.im.position.y = Math.sin(temps * 3 + o.d) * .15; } else if (o.type === 'etincelle') o.g.rotation.y = temps * 3 + o.d; else if (o.v) o.v.scale.setScalar(.94 + Math.sin(temps * 6) * .06); }
    for (const d of t.g.userData.decor || []) { d.position.y = d.userData.y + Math.sin(temps * .8 + d.userData.bob) * .8; d.rotation.y += dt * .12; }
  }
  const actif = phase !== 'pause';
  balle.position.set(e.x, e.y, z);
  if (actif) { corps.rotateOnWorldAxis(axeX, -e.v * dt / RAYON); corps.rotateOnWorldAxis(axeZ, -e.vx * dt / RAYON); e.ecrase = lisse(e.ecrase, 0, 9, dt); }
  const gr = lisse(balle.userData.g || 1, e.tIA ? 1.4 : 1, 8, dt); balle.userData.g = gr;
  balle.scale.set(gr * (1 + e.ecrase * .5), gr * (1 - e.ecrase), gr * (1 + e.ecrase * .5));
  balle.visible = !(e.inv > 0 && Math.floor(temps * 14) % 2);
  orbite.rotation.set(Math.PI / 2 + Math.sin(temps * 2) * .35, Math.cos(temps * 1.7) * .4, 0); orbite.scale.setScalar(e.tElan || e.tIA ? 1.25 : 1); reflet.material.uniforms.f.value = e.tElan || e.tIA ? 1.6 : .8;
  if (actif) { passe.pop(); passe.unshift(new THREE.Vector3(e.x, e.y, z)); }
  passe.forEach((p, i) => { muet.position.copy(p); muet.rotation.set(0, 0, 0); muet.scale.setScalar(i ? gr * RAYON * (1 - i / NT) * (e.tElan || e.tIA || e.tTurbo ? .95 : .6) : 0); muet.updateMatrix(); trainee.setMatrixAt(i, muet.matrix); }); trainee.instanceMatrix.needsUpdate = true;
  feuilles.maj(actif ? dt : 0, 11); eclats.maj(actif ? dt : 0, 16);
  avions = avions.filter(a => { a.t += dt; a.m.position.z -= (e.v + 16) * dt; a.m.position.y += (3 + a.t * 7) * dt; a.m.position.x += a.c * a.t * 7 * dt; a.m.rotation.set(.35, -a.c * .3, -a.c * .5); a.m.scale.setScalar(Math.min(1.5, .3 + a.t * 4)); if (a.t > 3.5) { scene.remove(a.m); return false; } return true; });

  uB.value.x = Math.sin(e.d * .0045) * .0013;
  peindreCiel(phase === 'menu' ? .02 : (e.min - DEBUT) / (FIN - DEBUT));
  soleil.position.set(10, 22, z + 11); soleil.target.position.set(0, 0, z - 9);

  const menu = phase === 'menu' || phase === 'fin', portrait = cam.aspect < .9, haut = borne((1.15 - cam.aspect) / .6, 0, 1); orb = lisse(orb, menu ? 1 : 0, 2.6, dt);
  camX = lisse(camX, e.x * .62, 7, dt); camY = lisse(camY, Math.max(0, e.y - RAYON) * .4, 6, dt);
  e.secousse = Math.max(0, e.secousse - dt); const s = calme ? 0 : e.secousse * .9;
  const rec = (9 + haut * 2.6) - (e.tElan && !calme ? 1.2 : 0);
  cam.position.set(camX + alea(-s, s) + orb * (portrait ? 3 : 4.5), 4.5 + camY + alea(-s, s) + orb * (portrait ? 3 : .6), z + rec);
  cible.set(camX * 1.05 - orb * (portrait ? 0 : 5), 1.1 + camY * .8 - orb * (portrait ? 5.5 : 0), z - 9); cam.lookAt(cible); if (!calme) cam.rotateZ(-e.vx * .0035);
  fov = lisse(fov, (58 + haut * 12) + (calme ? 0 : (e.v - 17) * .75), 6, dt); cam.fov = fov; cam.updateProjectionMatrix();
  ciel.position.copy(cam.position);
  rendu.render(scene, cam);
}

/* ---------- Phases ---------- */
function changer(p) {
  phase = p; document.body.classList.toggle('menu', p === 'menu' || p === 'fin');
  $('accueil').hidden = p !== 'menu'; $('pause').hidden = p !== 'pause'; $('fin').hidden = p !== 'fin';
}
function jouer() { initSon(); son('clic'); for (const k in touches) touches[k] = false; glisse = null; depart(true); changer('jeu'); lancerMusique(); canvas.focus({preventScroll: true}); majHud(); }
function pauser() { if (phase === 'jeu' && !api.auto) { changer('pause'); if (ac) ac.suspend(); $('bReprendre').focus(); } }
function reprendre() { if (phase === 'pause') { changer('jeu'); if (ac) ac.resume(); son('clic'); canvas.focus({preventScroll: true}); } }
function terminer() {
  const e = etat, bat = e.pts > record; if (bat) { record = e.pts; try { localStorage.setItem('avant18h.record', record); } catch (x) {} }
  son('fin');
  $('fTitre').textContent = e.devis ? `18 h, ${e.devis} devis envoyé${e.devis > 1 ? 's' : ''}` : '18 h, rien n\'est parti';
  $('fTexte').textContent = !e.devis ? 'Il faut les trois pièces, puis passer dans le portail « Valider ». La prochaine journée sera la bonne.' : bat ? 'Nouveau record !' : `Record à battre : ${record.toLocaleString('fr-FR')} points.`;
  $('bilan').innerHTML = [[e.pts.toLocaleString('fr-FR'), 'points'], [duree(e.perdu), 'de temps perdu'], [e.casses, e.casses > 1 ? 'obstacles pulvérisés' : 'obstacle pulvérisé']].map(([a, b]) => `<div><b>${a}</b>${b}</div>`).join('');
  changer('fin'); ambianceMusique(); setTimeout(() => $('bRejouer').focus(), 700);
}

/* ---------- Commandes ---------- */
const CODES = {ArrowLeft: 'g', KeyA: 'g', ArrowRight: 'd', KeyD: 'd'};
addEventListener('keydown', ev => {
  if (phase === 'pause' && (ev.code === 'Escape' || ev.code === 'KeyP')) return reprendre();
  if (phase !== 'jeu') return;
  if (CODES[ev.code]) { touches[CODES[ev.code]] = true; ev.preventDefault(); }
  if (['Space', 'ArrowUp', 'KeyW'].includes(ev.code)) { ev.preventDefault(); if (!ev.repeat) sauter(); }
  if (/^Shift|ArrowDown|KeyS/.test(ev.code)) { ev.preventDefault(); if (!ev.repeat) elancer(); }
  if (ev.code === 'Escape' || ev.code === 'KeyP') pauser();
});
addEventListener('keyup', ev => { if (CODES[ev.code]) touches[CODES[ev.code]] = false; if (ev.code === 'Space' && phase === 'jeu') ev.preventDefault(); });
canvas.addEventListener('pointerdown', ev => { if (phase !== 'jeu') return; glisse = {id: ev.pointerId, px: ev.clientX, x: ev.clientX, x0: etat.x, k: 13 / Math.min(innerWidth, 620)}; try { canvas.setPointerCapture(ev.pointerId); } catch (e) {} });
canvas.addEventListener('pointermove', ev => { if (!glisse || glisse.id !== ev.pointerId) return; glisse.x = ev.clientX; const t = glisse.x0 + (glisse.x - glisse.px) * glisse.k; if (Math.abs(t) > 4.2) { glisse.x0 = Math.sign(t) * 4.2; glisse.px = glisse.x; } });
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, ev => { if (glisse && glisse.id === ev.pointerId) glisse = null; });
$('bSaut').addEventListener('pointerdown', ev => { ev.preventDefault(); sauter(); });
$('bElan').addEventListener('pointerdown', ev => { ev.preventDefault(); elancer(); });
$('bJouer').onclick = $('bRejouer').onclick = jouer; $('bReprendre').onclick = reprendre; $('bPause').onclick = pauser;
$('bSon').onclick = () => { sonOn = !sonOn; $('bSon').textContent = sonOn ? 'Son activé' : 'Son coupé'; $('bSon').setAttribute('aria-pressed', sonOn); ambianceMusique(); canvas.focus({preventScroll: true}); };
document.addEventListener('visibilitychange', () => { if (document.hidden) { pauser(); if (ac) ac.suspend(); } else if (ac && phase !== 'pause') ac.resume(); });
addEventListener('blur', () => { touches.g = touches.d = false; pauser(); });

function taille() { rendu.setPixelRatio(ratio); const l = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; rendu.setSize(l, h, false); cam.aspect = l / h; cam.updateProjectionMatrix(); }
addEventListener('resize', taille); new ResizeObserver(taille).observe(canvas); taille();  // rotation, barre d'adresse mobile

/* ---------- Boucle ---------- */
function avancer(dt) { if (phase === 'jeu' || phase === 'menu') simuler(dt); if (phase === 'jeu') majHud(); }
let avant = 0, lent = 0;
function boucle(t) {
  requestAnimationFrame(boucle); const brut = (t - avant) / 1000; avant = t; const dt = Math.min(.033, Math.max(.001, brut));
  if (api.stop) return;
  avancer(dt); dessiner(dt);
  if (phase === 'jeu' && brut < .2) { lent = lisse(lent, brut, 1, dt); if (lent > .026 && ratio > .8) { ratio = Math.max(.8, ratio * .8); lent = .016; taille(); } }  // allège l'image si l'appareil peine
}
const api = window.jeu = {auto: false, stop: false, get etat() { return etat; }, get phase() { return phase; }, pas(n, dt = 1 / 60) { for (let i = 0; i < n; i++) avancer(dt); dessiner(dt); }};  // pour les tests
depart(false); $('bJouer').disabled = false; $('bJouer').textContent = 'Commencer la journée';
requestAnimationFrame(boucle);
}
