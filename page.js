{
const calme = matchMedia('(prefers-reduced-motion:reduce)').matches, tous = s => [...document.querySelectorAll(s)];
/* objets Blender : 24 vues chacun ; ils se balancent, et suivent le doigt ou la souris */
const objets = tous('.obj').map((e, i) => ({ e, f: i * 3, vu: false, tire: null }));
const image = o => { const f = ((Math.round(o.f) % 24) + 24) % 24; if (f !== o.der) { o.der = f; o.e.style.backgroundPosition = `${f % 6 * 20}% ${(f / 6 | 0) * 100 / 3}%`; } };
const vus = new IntersectionObserver(l => l.forEach(x => { objets.find(o => o.e === x.target).vu = x.isIntersecting; }), { rootMargin: '60px' });
objets.forEach(o => { image(o); vus.observe(o.e); const zone = o.e.closest('article,li'); zone.addEventListener('pointermove', e => { const r = zone.getBoundingClientRect(); o.main = 6 + (e.clientX - r.left) / r.width * 12; }, { passive: true }); zone.addEventListener('pointerleave', () => o.main = null); });
let h = performance.now(); const tour = n => { const dt = Math.min(.1, (n - h) / 1000); h = n; for (const o of objets) if (o.vu) { if (o.main != null) { const c = ((o.f % 24) + 24) % 24; o.f = c + (o.main - c) * (1 - Math.exp(-9 * dt)); } else if (!calme) o.f += dt * 7; image(o); } requestAnimationFrame(tour); }; requestAnimationFrame(tour);
/* portraits : léger décalage en profondeur */
tous('.duo figure').forEach(f => f.addEventListener('pointermove', e => { const r = f.getBoundingClientRect(); f.style.setProperty('--x', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(2)); }, { passive: true }));
/* devis : le bouton de la page et celui en 3D font la même chose */
const b = document.getElementById('valider'), etat = document.getElementById('etat');
const dit = v => { b.textContent = v ? 'Recommencer' : 'Valider le devis'; etat.textContent = v ? 'Envoyé. Le client a sa réponse.' : 'Rien ne part sans vous.'; };
if (!window.axem) document.documentElement.classList.add('sans3d');
if (window.axem) { axem.quand(dit); b.onclick = axem.valide; } else { let v = false; b.onclick = () => dit(v = !v); }
/* vidéos : une seule à la fois */
const videos = tous('.ecran video');
videos.forEach(v => { const l = v.nextElementSibling; l.onclick = () => { videos.forEach(w => w !== v && w.pause()); v.controls = true; l.hidden = true; l.style.display = 'none'; v.play(); }; v.onended = () => { v.controls = false; l.style.display = ''; l.hidden = false; v.load(); }; });
new IntersectionObserver(l => { if (!l[0].isIntersecting) videos.forEach(v => v.pause()); }).observe(document.querySelector('.console'));
/* jeu : plein écran dans la page */
const d = document.getElementById('jeu'), barre = document.createElement('div'), ferme = document.createElement('button'); barre.className = 'barre'; barre.append('Avant 18 h', ferme); ferme.className = 'btn'; ferme.type = 'button'; ferme.textContent = 'Quitter le jeu'; const vide = () => { d.replaceChildren(); document.documentElement.style.overflow = ''; }; ferme.onclick = () => { d.close(); vide(); };
document.getElementById('jouer').onclick = () => { videos.forEach(v => v.pause()); const i = document.createElement('iframe'); i.src = 'jeu/index.html'; i.title = 'Avant 18 h'; i.allow = 'autoplay; fullscreen; gamepad'; d.replaceChildren(barre, i); d.showModal(); document.documentElement.style.overflow = 'hidden'; i.onload = () => i.contentWindow.focus(); };
d.addEventListener('close', vide);
}
