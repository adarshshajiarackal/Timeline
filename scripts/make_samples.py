"""Generates the sample 'photographs' in public/samples. Pure numpy, no stock images."""
import sys, numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, gaussian_filter1d as G1
out = sys.argv[1]
def rng(s): return np.random.default_rng(s)
def noise(h, w, s, octs=6, stretch=(1, 1)):
    r = rng(s); a = np.zeros((h, w)); amp = 1
    for o in range(octs):
        sg = max(h, w) / 5 / 2**o
        n = G(r.standard_normal((h, w)), (sg*stretch[0], sg*stretch[1]), mode='wrap'); a += amp*n/n.std(); amp *= .52
    return a / a.std()
def ridge(w, s, base, amp, rough=.5):
    r = rng(s); y = np.zeros(w)
    for o in range(9):
        n = G1(r.standard_normal(w), w/5/2**o, mode='wrap'); y += n/n.std()*rough**o
    return base + amp*y
def grad(h, w, stops):
    y = np.linspace(0, 1, h); p = [s[0] for s in stops]; c = np.array([s[1] for s in stops], float)
    return np.stack([np.interp(y, p, c[:, i]) for i in range(3)], -1)[:, None, :].repeat(w, 1)
def grids(h, w): return np.mgrid[0:h, 0:w].astype(float)
def mix(a, b, m): return a*(1-m[..., None]) + np.asarray(b, float)*m[..., None]
def finish(im, name, s=1, vig=.28, warm=(1.02, 1, .97)):
    h, w, _ = im.shape; Y, X = grids(h, w)
    v = 1 - vig*(((X/w-.5)**2 + (Y/h-.5)**2)*2)**1.1
    im = im*v[..., None]*np.array(warm)
    im = im + G(rng(s).standard_normal((h, w)), .7)[..., None]*7
    x = np.clip(im, 0, 255)/255; x = x*.86 + .14*(x*x*(3-2*x)); x = .025 + x*.965
    Image.fromarray((x*255).astype('uint8')).save(f'{out}/{name}.jpg', quality=84, progressive=True)
def ranges(im, h, w, layers, haze):
    Y, X = grids(h, w)
    for i, (s, base, amp, col, rough) in enumerate(layers):
        r = ridge(w, s, base*h, amp*h, rough); m = np.clip((Y-r[None, :])/1.5, 0, 1)
        d = np.clip((Y-r[None, :])/(h*.22), 0, 1)
        t = noise(h, w, s+50, 5, (1, .6))*5
        im = mix(im, np.array(col)*(1-d[..., None]) + np.array(haze)*d[..., None] + t[..., None], m)
    return im
def dawn():
    h, w = 1200, 960; im = grad(h, w, [(0, (74, 98, 132)), (.3, (170, 160, 170)), (.5, (246, 190, 148)), (.62, (252, 214, 168)), (1, (250, 214, 170))])
    Y, X = grids(h, w); sx, sy = w*.64, h*.46; d = np.hypot(X-sx, Y-sy)
    im += np.exp(-d/190)[..., None]*np.array([90, 60, 20]); im = mix(im, (255, 246, 222), np.clip((44-d)/3, 0, 1))
    c = np.clip(noise(h, w, 4, 6, (.35, 1.4))-.3, 0, 1.4)/1.4*np.clip(1-Y/h*2, 0, 1); im = mix(im, (255, 205, 180), c*.7)
    im = ranges(im, h, w, [(11, .56, .035, (176, 146, 158), .5), (12, .64, .035, (128, 112, 136), .5), (13, .74, .035, (82, 80, 106), .48), (15, .87, .03, (38, 42, 58), .5)], (232, 186, 164))
    finish(im, 'ridge-at-dawn', 1)
def sea():
    h, w = 900, 1240; H = int(h*.5); Y, X = grids(h, w)
    im = grad(h, w, [(0, (92, 142, 180)), (.35, (168, 200, 212)), (.5, (240, 226, 204)), (1, (240, 226, 204))])
    c = np.clip(noise(h, w, 21, 7, (.4, 1.3))-.1, 0, 1.6)/1.6*np.clip(1.15-Y/H, 0, 1); im = mix(im, (252, 246, 238), c*.9)
    dep = np.clip((Y-H)/(h-H), 0, 1); seaC = np.stack([np.interp(dep, [0, .3, .62, .75, 1], v) for v in ([104, 52, 82, 176, 222], [156, 124, 164, 206, 202], [172, 148, 168, 198, 168])], -1)
    sm = np.zeros((h, w)); r = rng(5)
    for k, sg in enumerate((1.2, 2.5, 5, 9)):
        n = G(r.standard_normal((h, w)), (sg, sg*7)); sm += n/n.std()*np.exp(-((dep-(.1+.25*k))/.22)**2)
    seaC += (sm*11*(dep < .74))[..., None]
    shore = .74 + G1(rng(8).standard_normal(w), 90)*.45 + (X[0]/w-.5)*.1
    foam = np.exp(-((dep-shore[None])/.014)**2)+.65*np.exp(-((dep-shore[None]+.11)/.011)**2)*(noise(h, w, 9, 6, (.5, 1.5)) > -.2)
    sand = dep > shore[None]; seaC = np.where(sand[..., None], np.array([222, 200, 166])+noise(h, w, 31, 7)[..., None]*4-28*np.exp(-(dep-shore[None])/.05)[..., None], seaC)
    seaC = mix(seaC, (252, 250, 244), np.clip(G(foam, 1), 0, 1)*.95); im = np.where((Y >= H)[..., None], seaC, im)
    bx, by = w*.7, H-2; hull = (np.abs(X-bx) < 34-(Y-by+12)*.6) & (Y > by-12) & (Y < by+3); sail = (Y < by-15) & (Y > by-104) & (X > bx+2) & (X < bx+2+(Y-by+104)*.42); jib = (Y < by-15) & (Y > by-88) & (X < bx-1) & (X > bx-1-(Y-by+88)*.36)
    im = mix(im, (58, 62, 74), G(hull*1., .7)); im = mix(im, (255, 252, 244), G((sail | jib)*1., .7)); finish(im, 'morning-tide', 2, .2)
def forest():
    h, w = 1200, 960; Y, X = grids(h, w); im = grad(h, w, [(0, (206, 216, 208)), (.6, (222, 226, 212)), (1, (150, 160, 138))]); r = rng(44)
    for L in range(5):
        f = L/4; col = np.array([188, 202, 192])*(1-f)+np.array([26, 42, 36])*f; base = h*(.58+.12*L); m = np.zeros((h, w)); n = [30, 22, 15, 10, 5][L]
        for x0 in np.linspace(-40, w+40, n)+r.normal(0, 14, n):
            H = h*(.26+.13*L)*r.uniform(.72, 1.12); top = base-H; y = np.clip((Y-top)/H, 0, 1.3); wd = H*.2*y**.85
            sp = 13+7*L; jag = .62+.38*((Y-top) % sp)/sp + .12*np.sin(X*.9+Y*.35)
            m = np.maximum(m, ((np.abs(X-x0+4*np.sin(Y/31+x0)) < wd*jag+1.2) & (Y > top) & (Y < base+90))*1.)
        gl = ridge(w, 70+L, base/h*h+20, 12); m = np.maximum(m, (Y > gl[None])*1.)
        im = mix(im, col+noise(h, w, 80+L, 6)[..., None]*3, G(m, max(.6, 2.4-L*.5)))
        fog = np.exp(-((Y-base-30)/(80+10*L))**2)*(.62-.12*L)*(1+.35*noise(h, w, 90+L, 4, (.4, 1.6))); im = mix(im, (224, 230, 218), np.clip(fog, 0, .85))
    im += (np.exp(-np.hypot(X-w*.75, Y)/420))[..., None]*np.array([56, 46, 18]); finish(im, 'forest-fog', 3)
def dunes():
    h, w = 900, 1200; Y, X = grids(h, w); im = grad(h, w, [(0, (96, 138, 172)), (.45, (206, 208, 200)), (1, (244, 214, 176))])
    for i, (b, a, l, s) in enumerate([(.45, .03, 1.1, 0), (.54, .05, .8, 2.1), (.66, .06, .62, 4.4), (.82, .08, .45, 5.6)]):
        xx = X[0]/w*2*np.pi*l+s; top = h*(b-a*np.sin(xx)-a*.35*np.sin(2.3*xx+1)); m = np.clip((Y-top[None])/1.4, 0, 1); D = Y-top[None]
        lee = np.clip((D-(26+60*(.5+.5*np.sin(xx*1.7+.6)))[None]*(1+i*.6)*(.4+X/w))/(12+8*i), 0, 1)
        lit = np.array([240, 188, 134])*(1-i*.03); sh = np.array([146, 92, 72])*(1-i*.08); rip = np.sin((D*.55/(1+i*.25)+6*np.sin(X/70+i)+X*.03))*(3+2*i)*lee
        col = sh*(1-lee[..., None])+lit*lee[..., None]+rip[..., None]; hz = np.array([228, 204, 178]); f = [.5, .28, .1, 0][i]; im = mix(im, col*(1-f)+hz*f, m)
    finish(im, 'dune-walk', 4, .25)
def night():
    h, w = 1200, 960; Y, X = grids(h, w); im = grad(h, w, [(0, (10, 18, 40)), (.5, (30, 50, 88)), (.76, (112, 108, 134)), (1, (190, 140, 122))]); d = (X-w*.12-(Y)*.52)/170
    mw = np.exp(-d**2)*np.clip(1.1+.42*noise(h, w, 61, 7), 0, 2.2)*np.clip(1.1-Y/h*1.2, 0, 1); im += mw[..., None]*np.array([64, 60, 82]); dust = np.exp(-(d*2.6)**2)*np.clip(noise(h, w, 62, 7), 0, 2)*np.clip(1-Y/h*1.3, 0, 1); im *= 1-np.clip(dust*.3, 0, .6)[..., None]
    r = rng(63); S = np.zeros((h, w)); n = 2600; ys = (r.random(n)**1.3*h*.8).astype(int); xs = r.integers(0, w, n); S[ys, xs] = r.pareto(2.2, n)*60+30; S = np.minimum(S, 900); im += (G(S, .75)*2.4+G(S, 2.6)*1.6)[..., None]*np.array([1, .98, .94])
    im = ranges(im, h, w, [(64, .78, .03, (52, 54, 82), .5), (66, .88, .025, (18, 22, 36), .5)], (70, 66, 92)); tx, ty = w*.36, h*.905
    t = (Y > ty-70) & (Y < ty) & (np.abs(X-tx) < (Y-ty+70)*.95); im += np.exp(-np.hypot(X-tx, (Y-ty+20)*1.2)/85)[..., None]*np.array([120, 66, 20]); im = mix(im, (255, 186, 96), G(t*1., 1)); im = mix(im, (150, 82, 40), G((t & (np.abs(X-tx) < 2))*1., .8))
    finish(im, 'camp-under-stars', 5, .2)
def field():
    h, w = 960, 960; Y, X = grids(h, w); im = grad(h, w, [(0, (110, 156, 190)), (.4, (206, 218, 214)), (.5, (244, 222, 186)), (1, (244, 222, 186))]); c = np.clip(noise(h, w, 71, 7, (.5, 1))-.05, 0, 1.5)/1.5*np.clip(1.2-Y/h*2.3, 0, 1); im = mix(im, (255, 250, 240), c)
    im = ranges(im, h, w, [(72, .47, .012, (134, 156, 158), .5), (73, .52, .014, (112, 134, 96), .5)], (170, 172, 130)); g = np.clip((Y-h*.55)/(h*.45), 0, 1); m = (Y > h*.55)*1.; r = rng(74)
    col = np.array([148, 158, 84])*(1-g[..., None])+np.array([74, 96, 48])*g[..., None]
    for sg, a, z in ((1, 9, .2), (2, 16, .6), (4, 20, 1)):
        n = G(r.standard_normal((h, w)), (sg*5, sg)); col += (n/n.std()*a*np.exp(-((g-z)/.35)**2))[..., None]
    im = mix(im, col, m); pal = [(222, 74, 50), (232, 96, 60), (250, 240, 226), (240, 188, 70), (204, 58, 48)]
    for k in np.argsort(p := r.random(560)**1.25):
        q = p[k]; y = h*(.565+.45*q); x = r.uniform(-20, w+20); R = 1.6+15*q**1.5; yy0, yy1, xx0, xx1 = [int(v) for v in (max(0, y-R-3), min(h, y+R+3), max(0, x-R-3), min(w, x+R+3))]
        if yy1 <= yy0 or xx1 <= xx0: continue
        sy, sx = Y[yy0:yy1, xx0:xx1]-y, X[yy0:yy1, xx0:xx1]-x; an = np.arctan2(sy, sx); rr = np.hypot(sx, sy*1.35); al = np.clip(R*(.82+.18*np.cos(5*an+k))-rr, 0, 1); C = np.array(pal[r.integers(5)])*(1-.3*np.clip(1-rr/R, 0, 1))[..., None]; C = np.where((rr < R*.24)[..., None], np.array([52, 40, 30]), C); im[yy0:yy1, xx0:xx1] = im[yy0:yy1, xx0:xx1]*(1-al[..., None])+C*al[..., None]
    finish(im, 'poppy-field', 6, .2)
for f in (dawn, sea, forest, dunes, night, field): f()
