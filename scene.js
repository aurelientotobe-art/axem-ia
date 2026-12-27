/* Décor 3D de la page : modèles sculptés dans Blender (modeles.js), animés en direct avec three.js.
   La caméra suit le défilement et traverse une lettre pour passer d'un chapitre au suivant. */
{
const racine = document.documentElement, cv = document.getElementById('scene');
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches;
const borne = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mel = (a, b, t) => a + (b - a) * t;
const io = x => x < .5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2, eo = x => 1 - (1 - x) ** 3;
const amorti = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
let R = null;
try { R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); } catch (e) { racine.classList.add('sans3d'); }
if (R) {
const NUIT = new THREE.Color('#050A1C'), BLEU = new THREE.Color('#1B4DFF'), fond = NUIT.clone();
let pr = Math.min(devicePixelRatio || 1, 1.75); R.setPixelRatio(pr); R.outputColorSpace = THREE.SRGBColorSpace;
const S = new THREE.Scene(); S.background = fond; S.fog = new THREE.Fog(fond, 20, 47);
const cam = new THREE.PerspectiveCamera(40, 1, .05, 90), ECART = 40;

/* ---------- lumière : les mêmes panneaux que dans la vidéo ---------- */
{
  const e = new THREE.Scene(); e.background = new THREE.Color('#071436');
  const p = (c, f, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(f), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
  p('#ffffff', 9, 4, 4, -6, 8, 7); p('#ffffff', 7, 1, 9, 7, 5, 6); p('#5f8cff', 7, 2.4, 11, -10, 3, -3); p('#a9c8ff', 7, 2.4, 11, 10, 4, -3); p('#2a55e8', 1.5, 20, 6, 0, -9, 0);
  const g = new THREE.PMREMGenerator(R); S.environment = g.fromScene(e, .02).texture; g.dispose();
}
const cle = new THREE.DirectionalLight('#ffffff', 1.5); cle.position.set(-5, 8, 9); S.add(cle, new THREE.AmbientLight('#9db8ff', .5));
const eclat = new THREE.PointLight('#bfd6ff', 0, 30, 1.2); S.add(eclat);

/* ---------- matières ---------- */
const mat = (c, r, e = 0, plus = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, emissive: c, emissiveIntensity: e, envMapIntensity: .8, ...plus });
const M = {
  ivoire: mat('#FFFBF3', .32, .42), tranche: mat('#1B4DFF', .28, .32), italique: mat('#A9C8FF', .3, .4), tranche2: mat('#0C2AA8', .4, .3),
  blanc: mat('#ffffff', .35, .30), coche: mat('#1B4DFF', .6, .55), bleu: mat('#1B4DFF', .2, .3, { clearcoat: 1, clearcoatRoughness: .08 }),
  carte: mat('#7FA6FF', .32, .22, { clearcoat: .5 }), metal: mat('#EAF1FF', .2, .22, { metalness: .3, clearcoat: .6 }), noir: mat('#0A1330', .3, 0, { clearcoat: .6 }),
  neon: new THREE.MeshBasicMaterial({ color: '#CFE0FF', transparent: true })
};
const bord = (c, puissance, base, force) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(c) }, f: { value: force } },
  vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: `uniform vec3 c;uniform float f;varying vec3 n,v;void main(){float r=pow(1.-abs(dot(normalize(n),normalize(v))),${puissance.toFixed(2)});gl_FragColor=vec4(c*(r*f+${base.toFixed(3)}),1.);}` });
const PAL = { carte: ['carte', 'bleu'], cadenas: ['metal'], anse: ['metal'], cadre0: ['neon'], cadre1: ['neon'], cadre2: ['neon'], panneau: ['blanc'], bouton: ['bleu'], curseur: ['noir', 'blanc'], jeton: ['blanc'] };

/* ---------- modèles Blender ---------- */
const octets = b => { const s = atob(b), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
const GEO = {};
const geo = n => GEO[n] ||= MODELES[n].g.map(q => {
  const p = new Int16Array(octets(q.p)), f = new Float32Array(p.length), k = MODELES[n].k / 32767; for (let i = 0; i < p.length; i++) f[i] = p[i] * k;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(f, 3));
  const n4 = new Int8Array(octets(q.n)), n3 = new Float32Array(p.length); for (let i = 0, j = 0; i < n4.length; i += 4) { n3[j++] = n4[i] / 127; n3[j++] = n4[i + 1] / 127; n3[j++] = n4[i + 2] / 127; }
  g.setAttribute('normal', new THREE.BufferAttribute(n3, 3)); const ib = octets(q.i); g.setIndex(new THREE.BufferAttribute(q.w ? new Uint32Array(ib) : new Uint16Array(ib), 1)); g.userData.m = q.m; return g;
});
const modele = (n, noms) => { const o = new THREE.Group(); noms ||= PAL[n] || ['blanc', 'coche']; geo(n).forEach(g => o.add(new THREE.Mesh(g, M[noms[g.userData.m]]))); return o; };
const lettre = (n, bleue) => modele(n, bleue ? ['ivoire', 'tranche2'] : ['ivoire', 'tranche']);
const BOULE = new THREE.SphereGeometry(1, 64, 40);
const boule = (r, m = M.bleu) => { const o = new THREE.Group(), a = new THREE.Mesh(BOULE, m), b = new THREE.Mesh(BOULE, bord('#8FB2FF', 2.6, 0, .9)); b.scale.setScalar(1.004); o.add(a, b); o.scale.setScalar(r); return o; };
const degrade = (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, 'rgba(70,120,255,.75)'); g.addColorStop(.35, 'rgba(40,85,255,.32)'); g.addColorStop(1, 'rgba(20,50,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const halo = (s, z = -4, y = 0, o = .8) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: degrade, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.scale.set(s, s, 1); m.position.set(0, y, z); return m; };
const sol = () => { const m = halo(1, 0, -5.4, .55); m.rotation.x = -Math.PI / 2; m.scale.set(34, 16, 1); return m; };

/* poussières */
{
  const n = 900, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - .5) * 34; p[i * 3 + 1] = (Math.random() - .5) * 20; p[i * 3 + 2] = 14 - Math.random() * 190; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); S.add(new THREE.Points(g, new THREE.PointsMaterial({ color: '#BFD2FF', size: .055, transparent: true, opacity: .8, depthWrite: false })));
}

/* ---------- stations ---------- */
const ST = [0, 1, 2, 3, 4].map(i => { const g = new THREE.Group(); g.position.z = -ECART * i; S.add(g); return { g, lettres: [], trou: new THREE.Vector2(), objet: new THREE.Group(), p: 0 }; });
ST.forEach(s => s.g.add(s.objet));
const LOGO_TROU = [-.025, -.02];
function logo(s, bleue) { s.mot = new THREE.Group(); s.g.add(s.mot); INFOS.logo.forEach(([x, y], i) => { const m = lettre('logo' + i, bleue); s.mot.add(m); s.lettres.push({ m, x, y, z: 0, a: 0, v: 0, d: i * .7 }); }); s.poser = (l, x, y) => { const k = l / .93; s.mot.scale.setScalar(k); s.mot.position.set(x, y, 0); s.k = k; s.trou.set(x + LOGO_TROU[0] * k, y + LOGO_TROU[1] * k); }; }
function mot(s, tx) { const T = INFOS.mots[tx]; s.mot = new THREE.Group(); s.g.add(s.mot); let h = null; T.g.forEach(([n, x, t], i) => { const m = lettre(n); s.mot.add(m); s.lettres.push({ m, x, y: 0, z: 0, a: 0, v: 0, d: i * .55 }); if (n === 'r:o' && !h) h = [x + t[0], t[1]]; }); s.poser = (l, x, y, max) => { const k = Math.min(l / T.w, max); s.mot.scale.setScalar(k); s.mot.position.set(x, y, 0); s.k = k; s.trou.set(x + h[0] * k, y + h[1] * k); }; }

/* 0. accueil : logo et dôme sur lequel roulent les demandes */
{
  const s = ST[0]; logo(s); s.dome = boule(6.2); s.objet.add(s.dome, halo(26, -7, 5)); s.g.add(sol());
  s.pieces = ['mail', 'tarif', 'copie', 'suivi', 'ok', 'mail', 'tarif', 'suivi'].map((n, i) => { const m = modele('piece_' + n); s.objet.add(m); return { m, a: i * Math.PI / 4, h: 0, v: 0 }; }); s.rot = .3; s.vit = .16;
  s.maj = (t, dt) => { s.vit = amorti(s.vit, calme ? 0 : .16, 1.2, dt); s.rot += s.vit * dt; s.dome.rotation.z = -s.rot;
    s.pieces.forEach(q => { q.v -= 22 * dt; q.h += q.v * dt; if (q.h < 0) { q.h = 0; q.v = q.v < -3 ? -q.v * .35 : 0; } const a = ((q.a + s.rot + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, r = 6.2 + .72 + q.h; q.m.position.set(Math.sin(a) * r, Math.cos(a) * r, .5); q.m.rotation.set(0, Math.sin(t * .9 + q.a) * .35, -(s.rot + q.a) * 1.6 % 6.283); q.m.rotation.z = -a + Math.sin(t + q.a) * .12; q.m.scale.setScalar(.72); }); };
}
/* 1. former : sphère de verre remplie des outils enseignés, on peut la secouer */
{
  const s = ST[1]; mot(s, 'Former'); s.objet.add(new THREE.Mesh(BOULE, bord('#7FA6FF', 2.4, .045, .95))); s.objet.children[0].scale.setScalar(2.75); s.objet.add(halo(13, -3.5)); s.g.add(sol());
  const deca = n => { const c = document.createElement('canvas'); c.width = c.height = 192; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const im = new Image(); im.onload = () => { c.getContext('2d').drawImage(im, 0, 0, 192, 192); t.needsUpdate = true; }; im.src = LOGOS[n]; return new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }); };
  const PL = new THREE.PlaneGeometry(1.05, 1.05); s.b = [];
  const noms = ['claude', 'gemini', 'copilot', 'n8n', 'make', 'zapier', 'gmail', 'googlecalendar', 'googledrive', 'googlesheets'], mt = {}; noms.forEach(n => mt[n] = deca(n));
  for (let i = 0; i < 22; i++) { const m = modele('jeton'), n = noms[i % 10], r = i < 3 ? .74 : .46 + (i * 7 % 5) * .045; for (const k of [1, -1]) { const d = new THREE.Mesh(PL, mt[n]); d.position.z = k * .175; if (k < 0) d.rotation.y = Math.PI; m.add(d); } m.scale.setScalar(r); s.objet.add(m); s.b.push({ m, r: r * .93, p: new THREE.Vector3((i % 4 - 1.5) * .7, (i / 4 | 0) * .5 - 1, (i % 3 - 1) * .6), v: new THREE.Vector3(), rz: i, ry: 0 }); }
  s.sec = new THREE.Vector3(); const d = new THREE.Vector3();
  s.maj = (t, dt) => { const n = 3, h = Math.min(dt, .033) / n; for (let k = 0; k < n; k++) {
      for (const b of s.b) { b.v.x += s.sec.x * h; b.v.y += (-13 + s.sec.y) * h; b.v.z += (s.sec.z - b.p.z * .6) * h; b.v.multiplyScalar(1 - .7 * h); b.p.addScaledVector(b.v, h); }
      for (let i = 0; i < s.b.length; i++) for (let j = i + 1; j < s.b.length; j++) { const a = s.b[i], b = s.b[j]; d.subVectors(b.p, a.p); const l = d.length() || .001, q = a.r + b.r - l; if (q > 0) { d.multiplyScalar(1 / l); a.p.addScaledVector(d, -q / 2); b.p.addScaledVector(d, q / 2); const u = (b.v.x - a.v.x) * d.x + (b.v.y - a.v.y) * d.y + (b.v.z - a.v.z) * d.z; if (u < 0) { a.v.addScaledVector(d, u * .6); b.v.addScaledVector(d, -u * .6); } } }
      for (const b of s.b) { const l = b.p.length(), m = 2.66 - b.r; if (l > m) { d.copy(b.p).multiplyScalar(1 / l); b.p.copy(d).multiplyScalar(m); const u = b.v.dot(d); if (u > 0) b.v.addScaledVector(d, -1.35 * u); } } }
    s.sec.multiplyScalar(Math.exp(-7 * dt)); for (const b of s.b) { b.rz -= b.v.x * dt / b.r * .6; b.ry = amorti(b.ry, borne(b.v.x * .12, -.7, .7), 5, dt); b.m.position.copy(b.p); b.m.rotation.set(borne(-b.v.y * .05, -.5, .5), b.ry + b.p.x * .14, Math.sin(b.rz) * .5); } };
}
/* 2. automatiser : le devis se prépare, l'internaute valide */
const PIECES = [];
{
  const s = ST[2]; mot(s, 'Automatiser'); s.g.add(sol()); const p = s.panneau = new THREE.Group(); s.objet.add(p, halo(15, -4)); p.scale.setScalar(.66); p.add(modele('panneau'));
  const c = document.createElement('canvas'); c.width = 1080; c.height = 780; const x = c.getContext('2d'), t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const f = new THREE.Mesh(new THREE.PlaneGeometry(9, 6.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); f.position.z = .315; p.add(f);
  s.bouton = modele('bouton'); s.bouton.position.set(0, -2.28, .42); p.add(s.bouton); const cb = document.createElement('canvas'); cb.width = 960; cb.height = 160; const xb = cb.getContext('2d'), tb = new THREE.CanvasTexture(cb); tb.colorSpace = THREE.SRGBColorSpace; tb.anisotropy = 8; const fb = new THREE.Mesh(new THREE.PlaneGeometry(7.9, 1.3167), new THREE.MeshBasicMaterial({ map: tb, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 })); fb.position.z = .275; s.bouton.add(fb);
  const LG = ['Un mail client arrive', 'L’agent prépare la réponse', 'Le suivi se met à jour'], SO = ['Une demande de devis, ce matin', 'Avec vos tarifs et votre ton', 'Client, date, prochaine étape'];
  s.etat = -1; s.envoye = false; s.dessine = n => { x.clearRect(0, 0, 1080, 780); LG.forEach((l, i) => { const y = 118 + i * 168, fait = i < n; x.globalAlpha = fait ? 1 : .32; x.fillStyle = '#0A1330'; x.font = '800 54px Fraunces,serif'; x.fillText(l, 66, y); x.fillStyle = '#5A6688'; x.font = '500 34px "Instrument Sans",sans-serif'; x.fillText(SO[i], 66, y + 50); x.globalAlpha = 1; x.beginPath(); x.arc(975, y - 2, 42, 0, 7); x.fillStyle = fait ? '#1B4DFF' : '#DDE6FF'; x.fill(); if (fait) { x.strokeStyle = '#fff'; x.lineWidth = 10; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(956, y - 1); x.lineTo(970, y + 13); x.lineTo(996, y - 18); x.stroke(); } if (i < 2) { x.fillStyle = '#DDE6FF'; x.fillRect(66, y + 84, 948, 3); } }); t.needsUpdate = true; };
  s.ecrit = () => { xb.clearRect(0, 0, 960, 160); xb.fillStyle = '#fff'; xb.textAlign = 'center'; xb.textBaseline = 'middle'; xb.font = 'italic 700 88px Fraunces,serif'; xb.fillText(s.envoye ? 'Envoyé ✓' : 'Valider', 480, 82); tb.needsUpdate = true; };
  s.curseur = modele('curseur'); s.curseur.scale.setScalar(1.05); p.add(s.curseur); s.cartes = [0, 1, 2, 3, 4, 5].map(i => { const m = modele('carte'); m.scale.setScalar(.5); s.objet.add(m); return m; }); s.app = 0;
  s.anneau = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 10, 90), new THREE.MeshBasicMaterial({ color: '#CFE0FF', transparent: true, opacity: 0 })); s.objet.add(s.anneau); s.onde = 9;
  s.valide = () => { if (s.envoye) { s.envoye = false; s.ecrit(); s.prevenir?.(false); return; } s.envoye = true; s.app = 1; s.onde = 0; s.ecrit(); eclat.position.set(s.objet.position.x, s.objet.position.y, s.g.position.z + 4); eclat.intensity = 32; for (let i = 0; i < 16; i++) { const q = PIECES[i], a = i / 16 * 6.283; q.vie = 2.2; q.m.visible = true; q.p.set(Math.cos(a) * .6, -.8, .7); q.v.set(Math.cos(a) * (2.5 + i % 3), 5.5 + (i * 5 % 4), 2 + Math.sin(a) * 2.5); } s.prevenir?.(true); };
  for (let i = 0; i < 16; i++) { const m = modele('piece_' + ['mail', 'ok', 'tarif', 'suivi'][i % 4]); m.scale.setScalar(.34); m.visible = false; s.objet.add(m); PIECES.push({ m, p: new THREE.Vector3(), v: new THREE.Vector3(), vie: 0 }); }
  s.maj = (tt, dt) => { const n = borne(Math.floor(s.p * 5 + .6), 0, 3); if (n !== s.etat) { s.etat = n; s.dessine(n); } s.app = amorti(s.app, 0, 9, dt); s.bouton.position.z = .42 - .24 * s.app; p.rotation.set(-.05 + pt.sy * .10, -.16 + pt.sx * .28 + Math.sin(tt * .5) * .03, 0); p.position.y = Math.sin(tt * .8) * .07;
    const a = io(borne((s.p - .45) / .25)); s.curseur.position.set(mel(7, 1.7, a), mel(-6, -2.35, a), 1.1 - .4 * s.app); s.curseur.rotation.set(-.1, -.2, .1); s.curseur.visible = a > .01;
    s.cartes.forEach((m, i) => { const k = i / 6 * 6.283 + tt * .12; m.position.set(Math.cos(k) * 4.4, Math.sin(k) * 2.9 + .2, -2.4 + Math.sin(k * 2) * .6); m.rotation.set(.15 * Math.sin(k), -.35 * Math.cos(k), .12 * Math.sin(k + i)); });
    s.onde += dt; const o = borne(s.onde / .9); s.anneau.scale.setScalar(.5 + 7 * eo(o)); s.anneau.material.opacity = (1 - o) ** 1.5; s.anneau.position.set(0, -1.4, .6); eclat.intensity = amorti(eclat.intensity, 0, 5, dt);
    for (const q of PIECES) if (q.vie > 0) { q.vie -= dt; q.v.y -= 12 * dt; q.p.addScaledVector(q.v, dt); q.m.position.copy(q.p); q.m.rotation.x += dt * 3; q.m.rotation.y += dt * 4; q.m.scale.setScalar(.34 * borne(q.vie * 2)); q.m.visible = q.vie > 0; } };
}
/* 3. accompagner : le cadenas dans son cadre */
{
  const s = ST[3]; mot(s, 'Accompagner'); s.g.add(sol()); const b = boule(1.9); b.position.z = -1.6; s.objet.add(b, halo(14, -4)); s.verrou = new THREE.Group(); s.verrou.add(modele('cadenas')); s.anse = modele('anse'); s.verrou.add(s.anse); s.objet.add(s.verrou); s.verrou.position.y = -.35; s.cadres = [0, 1, 2].map(i => { const m = modele('cadre' + i); m.position.z = -.8 - i * .9; m.scale.setScalar(.8); s.objet.add(m); return m; }); s.ouvert = null; s.h = .55; s.vh = 0; s.tour = 0;
  s.maj = (t, dt) => { const o = s.ouvert ?? s.p < .3, c = o ? .55 : 0; s.vh += ((c - s.h) * 160 - s.vh * 13) * Math.min(dt, .03); s.h += s.vh * Math.min(dt, .03); s.anse.position.y = s.h; s.tour = amorti(s.tour, 0, 3.2, dt); s.verrou.rotation.set(pt.sy * .16, pt.sx * .5 + Math.sin(t * .7) * .12 + s.tour, 0); s.cadres.forEach((m, i) => { const k = o ? 1 : 0; m.rotation.z = amorti(m.rotation.z, k * (i % 2 ? -.35 : .35) + Math.sin(t * .4 + i) * .015, 4, dt); m.rotation.y = pt.sx * .12 * (i + 1); }); };
}
/* 4. final : monde bleu */
{ const s = ST[4]; logo(s, true); s.pieces = ['mail', 'tarif', 'copie', 'suivi', 'ok'].map((n, i) => { const m = modele('piece_' + n); s.objet.add(m); return m; });
  s.maj = t => s.pieces.forEach((m, i) => { const a = i / 5 * 6.283 + t * .22; m.position.set(Math.cos(a) * s.rx, Math.sin(a) * s.ry + s.cy, Math.sin(a) * -1.5 - 3); m.rotation.set(0, Math.sin(t + i) * .5, Math.sin(t * .7 + i) * .25); m.scale.setScalar(s.rp); }); }
ST[3].cadres.forEach(m => m.children.forEach(k => k.material = M.neon)); 

/* ---------- mise en page selon l'écran ---------- */
const EL = ['accueil', 'former', 'automatiser', 'accompagner', 'contact'].map(i => document.getElementById(i)), contenu = document.getElementById('contenu'), PAN = EL.map(e => e.querySelector('.pan'));
let L = innerWidth, H = innerHeight, B = [], bas = 0, haut = 0, large = true;
function mesure() {
  L = racine.clientWidth; H = innerHeight; R.setSize(L, H, false); cam.aspect = L / H; cam.updateProjectionMatrix(); const y = scrollY; B = EL.map(e => { const r = e.getBoundingClientRect(); return { a: r.top + y, h: r.height }; }); { const r = contenu.getBoundingClientRect(); haut = r.top + y; bas = r.bottom + y; }
  const h = 2 * 16 * Math.tan(Math.PI / 9), l = h * cam.aspect; large = cam.aspect > 1.02;
  ST[0].poser(Math.min(l * (large ? .56 : .84), 10.5), 0, large ? 2.15 : 2.75); ST[0].objet.position.set(0, large ? -9.35 : -9.9, -1); 
  for (const i of [1, 2, 3]) { const s = ST[i]; if (large) { s.poser(l * .74, 0, 2.2, 2.3); s.objet.position.set(Math.min(l * .23, 5.4), -2.05, 0); s.objet.scale.setScalar(Math.min(.96, l / 16)); } else {
      /* portrait : le mot sous le menu, l'objet dans la place libre au-dessus du texte */
      const hv = 2 * 14.8 * Math.tan(Math.PI / 9), yp = px => hv * (.5 - px / H), t = PAN[i].firstElementChild, haut = PAN[i].clientHeight - parseFloat(getComputedStyle(PAN[i]).paddingBottom) - t.offsetHeight;
      s.poser(l * .84, 0, 0, 1.95); s.g.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(s.mot), y = yp(92) - b.max.y; s.poser(l * .84, 0, y, 1.95);
      const a = b.min.y + y - .1, c = yp(haut - 8), k = Math.min(.8, l / 7.4, (a - c) / [0, 5.7, 5.3, 5.2][i]); s.objet.scale.setScalar(k); s.objet.position.set(0, (a + c) / 2 + (i === 3 ? .1 : 0), 0); } }
  ST[4].poser(Math.min(l * (large ? .5 : .8), 9), 0, large ? 2.4 : 2.6); ST[4].rx = l * .46; ST[4].ry = large ? 3.9 : 4.1; ST[4].cy = large ? .4 : 2; ST[4].rp = large ? .8 : .5;
}
addEventListener('resize', mesure); new ResizeObserver(mesure).observe(document.body); mesure();

/* ---------- pointeur ---------- */
const pt = { x: 0, y: 0, sx: 0, sy: 0, la: false, bas: false }, ray = new THREE.Raycaster(), v2 = new THREE.Vector2();
let courant = 0, cible = 0, fini = true; const libre = e => !e.target.closest?.('a,button,summary,video,iframe,input,dialog,#contenu');
const touche = o => { ray.setFromCamera(v2.set(pt.x, pt.y), cam); return ray.intersectObject(o, true)[0]; };
addEventListener('pointermove', e => { const x = e.clientX / L * 2 - 1, y = 1 - e.clientY / H * 2, dx = x - pt.x, dy = y - pt.y; pt.x = x; pt.y = y; pt.la = e.pointerType !== 'touch' || pt.bas; if (pt.bas) { if (courant === 0) ST[0].vit = borne(ST[0].vit + dx * 5, -5, 5); if (courant === 1) { ST[1].sec.x = borne(ST[1].sec.x + dx * 320, -90, 90); ST[1].sec.y = borne(ST[1].sec.y + dy * 320, -60, 90); } if (courant === 3) ST[3].tour += dx * 2.2; } else if (courant === 1 && e.pointerType !== 'touch') ST[1].sec.x += dx * 45; }, { passive: true });
addEventListener('pointerdown', e => { pt.x = e.clientX / L * 2 - 1; pt.y = 1 - e.clientY / H * 2; pt.bas = libre(e); pt.t = performance.now(); pt.dx = e.clientX; pt.dy = e.clientY; }, { passive: true });
addEventListener('pointercancel', () => { pt.bas = false; pt.la = false; });
addEventListener('pointerup', e => { const clic = pt.bas && performance.now() - pt.t < 350 && Math.hypot(e.clientX - pt.dx, e.clientY - pt.dy) < 9; pt.bas = false; if (!clic) return; const s = ST[courant];
  s.lettres.forEach(l => { if (touche(l.m)) l.v = 13; });
  if (courant === 0 && touche(s.objet)) s.pieces.forEach((q, i) => q.v = 7 + (i * 3 % 5));
  if (courant === 1 && touche(s.objet)) s.b.forEach(b => { b.v.y += 7 + Math.random() * 5; b.v.x += (Math.random() - .5) * 9; });
  if (courant === 2 && touche(s.bouton)) s.valide();
  if (courant === 3 && touche(s.verrou)) { s.ouvert = !(s.ouvert ?? s.p < .3); s.tour = s.ouvert ? 0 : 6.283; } });

/* ---------- voyage ---------- */
const pos = new THREE.Vector3(0, 0, 16); let q = 0, t0 = performance.now(), temps = 0, lent = 0;
/* renvoie [station, avancée dans la station, avancée du trajet vers la suivante] */
function ou(y) { if (y > bas - H * 1.02) return [4, 0, 0]; for (let i = 3; i >= 0; i--) if (y >= B[i].a - 1) { const tenue = Math.max(0, B[i].h - H), p = tenue ? borne((y - B[i].a) / tenue) : 0; if (i === 3) return [3, p, 0]; const f = borne((y - B[i].a - tenue * .92) / (B[i + 1].a - B[i].a - tenue * .92)); return [i, p, f]; } return [0, 0, 0]; }
function boucle(n) {
  requestAnimationFrame(boucle); const dt = Math.min((n - t0) / 1000, .05); const brut = n - t0; t0 = n; const y = scrollY;
  if (document.hidden || (y > haut + 2 && y + H < bas - 2)) { fini = true; return; }
  temps += dt; const [i, p, f] = ou(y); cible = i + f; if (fini || calme || Math.abs(cible - q) > 1.6) q = calme ? Math.round(cible) : cible; fini = false; q = amorti(q, cible, 7, dt); if (calme) q = Math.round(q);
  const a = Math.min(4, Math.floor(q + 1e-4)), u = q - a, s = ST[a]; courant = Math.round(q); ST.forEach((s, k) => { s.p = k < i ? 1 : k === i ? p : 0; if (PAN[k]) { const o = k === i ? 1 - borne(f * 3.2) : k === i + 1 ? borne((f - .6) / .3) : 1, v = calme ? 1 : Math.round(o * 50) / 50; if (v !== s.o) { s.o = v; PAN[k].style.opacity = v; } } s.g.visible = k === a || (k === a + 1 && u > .2); });
  pt.sx = amorti(pt.sx, pt.la ? pt.x : 0, 4, dt); pt.sy = amorti(pt.sy, pt.la ? -pt.y : 0, 4, dt);
  const z0 = s.g.position.z, e = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2, z = z0 + 16 - 1.2 * s.p * (1 - e) - ECART * e, dz = z - z0, g = dz > 0 ? eo(borne(1 - dz / 15)) : borne(1 + dz / 13) ** 2; const serre = u > 0 ? g : 0;
  pos.set(s.trou.x * serre, s.trou.y * serre, z); cam.position.set(pos.x + pt.sx * .7 * (1 - serre), pos.y - pt.sy * .4 * (1 - serre), z); cam.rotation.set(-pt.sy * .02 * (1 - serre), -pt.sx * .035 * (1 - serre), 0);
  const bleu = borne((q - 3.4) / .5); fond.copy(NUIT).lerp(BLEU, bleu); S.fog.color.copy(fond);
  /* lettres : s'écartent sous le doigt, et autour de la caméra quand elle traverse */
  ray.setFromCamera(v2.set(pt.x, pt.y), cam);
  for (let k = a; k <= Math.min(4, a + 1); k++) { const s = ST[k], dc = z - s.g.position.z, w = k === a && u > 0 ? borne(1 - dc / 7) ** 2 : 0, tt = (s.g.position.z - ray.ray.origin.z) / ray.ray.direction.z, px = (ray.ray.origin.x + ray.ray.direction.x * tt - s.mot.position.x) / s.k, py = (ray.ray.origin.y + ray.ray.direction.y * tt - s.mot.position.y) / s.k, hx = (s.trou.x - s.mot.position.x) / s.k, hy = (s.trou.y - s.mot.position.y) / s.k, un = 1 / s.k;
    for (const l of s.lettres) { const dx = l.x - px, dy = l.y - py, d = Math.hypot(dx, dy) * s.k, c = pt.la && k === courant && u < .03 ? borne(1 - d / 2.6) : 0; l.z = amorti(l.z, c, 9, dt); l.v = amorti(l.v, 0, 2.4, dt); l.a += l.v * dt; if (Math.abs(l.v) < .4) l.a = amorti(l.a, Math.round(l.a / 6.283) * 6.283, 6, dt);
      const ex = l.x - hx, ey = l.y - hy, ed = Math.hypot(ex, ey) + .001, loin = ed * s.k > .75 ? w * 1.5 * un : 0; l.m.position.set(l.x + ex / ed * loin, l.y + ey / ed * loin + Math.sin(temps * 1.3 + l.d) * .035 * un, l.z * 1.3 * un); l.m.rotation.set(-dy * s.k * .22 * l.z, l.a + dx * s.k * .3 * l.z + Math.sin(temps * .9 + l.d) * .05, 0); }
    s.maj(temps, dt); }
  R.render(S, cam);
  document.body.style.cursor = pt.la && !pt.bas && courant < 4 && u < .05 && y < haut - H * .3 && touche(courant === 2 ? s.bouton : courant === 3 ? s.verrou || s.objet : s.objet) ? 'pointer' : '';
  /* baisse la finesse si l'appareil peine */
  if (brut > 26 && brut < 200) lent++; else if (lent > 0) lent -= .5; if (lent > 45 && pr > .9) { pr = Math.max(.9, pr * .8); R.setPixelRatio(pr); R.setSize(L, H, false); lent = 0; }
}
const pret = () => { mesure(); ST[2].etat = -1; ST[2].ecrit(); racine.classList.add('pret'); requestAnimationFrame(n => { t0 = n; boucle(n); }); };
Promise.race([Promise.all([document.fonts.load('800 54px Fraunces'), document.fonts.load('italic 700 88px Fraunces'), document.fonts.load('500 34px "Instrument Sans"')]), new Promise(r => setTimeout(r, 1500))]).then(pret, pret);
window.axem = { ST, valide: () => ST[2].valide(), quand: f => ST[2].prevenir = f, R, etat: () => ({ q, courant, pr, lent }) };
}
}
