/* ============================================
   Mare Cosmin · Scripts
   Nav, the board that comes apart, the skills pinout, contact form.
   The project miniatures live in minis.js.
   ============================================ */

(function () {
    'use strict';

    var isEn = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
    var t = isEn ? {
        thanks: function (n) { return 'Thanks, ' + n + '! I\'ll get back to you soon.'; },
        failed: 'Your message wasn\'t sent. Try again or email me directly.',
        network: 'Your message wasn\'t sent. Check your internet connection or email me directly.'
    } : {
        thanks: function (n) { return 'Mulțumesc, ' + n + '! Revin cu un răspuns cât de curând.'; },
        failed: 'Mesajul nu a fost trimis. Încearcă din nou sau scrie-mi direct pe email.',
        network: 'Mesajul nu a fost trimis. Verifică internetul sau scrie-mi direct pe email.'
    };

    var calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    var narrow = window.matchMedia('(max-width: 860px)');

    function clamp(v, a, b) { return Math.min(b, Math.max(a, v)); }
    function mix(a, b, p) { return a + (b - a) * p; }

    initNav();
    initBoard();
    initPinout();
    initCases();
    initForm();

    /* --- Nav --- */
    function initNav() {
        var toggle = document.getElementById('navToggle');
        var links = document.getElementById('navLinks');
        if (!toggle || !links) return;

        function open(state) {
            links.classList.toggle('open', state);
            toggle.setAttribute('aria-expanded', String(state));
        }

        toggle.addEventListener('click', function () {
            open(toggle.getAttribute('aria-expanded') !== 'true');
        });
        links.addEventListener('click', function (e) {
            if (e.target.closest('a')) open(false);
        });
        document.addEventListener('keydown', function (e) {
            if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
                open(false);
                toggle.focus();
            }
        });

        // Underline the link of the section being read
        var anchors = Array.prototype.slice.call(links.querySelectorAll('a[data-nav]'));
        if (!anchors.length || !window.IntersectionObserver) return;
        var seen = new IntersectionObserver(function (entries) {
            entries.forEach(function (entry) {
                anchors.forEach(function (a) {
                    if (a.getAttribute('data-nav') === entry.target.id) {
                        a.classList.toggle('is-active', entry.isIntersecting);
                    }
                });
            });
        }, { rootMargin: '-45% 0px -50% 0px' });
        anchors.forEach(function (a) {
            var section = document.getElementById(a.getAttribute('data-nav'));
            if (section) seen.observe(section);
        });
    }

    /* --- The board ---
       Four sheets, bottom to top: back copper, laminate, front copper, silkscreen.
       Flat, the two coppers overprint. Scrolling tilts the board into an isometric
       view, pulls the sheets apart and picks out the one being described. */
    function initBoard() {
        var stage = document.querySelector('.stage');
        if (!stage) return;
        var stack = stage.parentNode;
        var steps = Array.prototype.slice.call(stack.querySelectorAll('.layer'));
        var names = ['back', 'core', 'front', 'silk'];
        var sheets = names.map(function (name) {
            return {
                ink: stage.querySelector('.plate--ink[data-layer="' + name + '"]'),
                sheet: stage.querySelector('.plate--sheet[data-layer="' + name + '"]'),
                solid: stage.querySelector('.plate--solid[data-layer="' + name + '"]')
            };
        });

        var RATIO = 210 / 510;
        var TURN = -30, SQUASH = .56;
        var size = {}, target = [], now = null, frame = 0;
        var hidden = { front: false, back: false };
        var drift = { x: 0, y: 0 };
        var started = performance.now();

        function measure() {
            var w = stage.clientWidth, h = stage.clientHeight, small = narrow.matches;
            var pad = parseFloat(getComputedStyle(document.documentElement).fontSize) * 1.25;
            var wrap = document.querySelector('.hero');
            var margin = wrap ? wrap.getBoundingClientRect().left : pad;
            var plate = small ? Math.max(w * 1.9, h * .84 / RATIO) : w - 2 * margin;
            var cos = Math.cos(TURN * Math.PI / 180), sin = Math.abs(Math.sin(TURN * Math.PI / 180));
            // The open board may take over half the width, but never reaches into the captions
            var free = w - margin * .4 - steps[0].getBoundingClientRect().right - 24;
            var open = small ? w * .94 : Math.min(w * .56, free);
            var scale = open / (plate * (cos + RATIO * sin));
            var tall = plate * scale * (sin + RATIO * cos) * SQUASH;
            size = {
                w: w, h: h, small: small, plate: plate, scale: scale,
                flatX: small ? margin + plate / 2 : w / 2,
                flatY: plate * RATIO / 2 + (small ? 8 : 0),
                openX: small ? w / 2 : w - margin * .4 - open / 2,
                openY: small ? h / 2 : h / 2 + 30,
                gap: (h - tall - (small ? 24 : 130)) / 3.3
            };
            stage.style.setProperty('--plate-w', plate + 'px');
        }

        function currentStep() {
            var line = window.innerHeight * (size.small ? .74 : .5), best = 0, far = Infinity;
            steps.forEach(function (step, i) {
                var r = step.getBoundingClientRect();
                var d = Math.abs(r.top + r.height / 2 - line);
                if (d < far) { far = d; best = i; }
            });
            return names.indexOf(steps[best].getAttribute('data-layer'));
        }

        function aim() {
            var vh = window.innerHeight;
            var past = (size.small ? stage.offsetTop - stack.offsetTop : 0) - stack.getBoundingClientRect().top;
            var p = size.small ? clamp((past + vh * .3) / (vh * .42), 0, 1) : clamp((past - vh * .02) / (vh * .74), 0, 1);
            if (calm.matches) p = p > .5 ? 1 : 0;
            p = p * p * (3 - 2 * p);
            // While flat, the board eases from the top of the stage to its middle
            var rise = size.small ? 0 : clamp(1 + past / Math.max(stack.offsetTop, 1), 0, 1);
            var flatY = mix(size.flatY, size.h / 2 + 30, rise);
            var active = p > .92 ? currentStep() : -1;

            target = names.map(function (name, i) {
                var lift = (i - 1.5) * size.gap;
                if (active > -1) lift += (i > active ? .16 : i < active ? -.16 : 0) * size.gap;
                var ink = name === 'front' || name === 'back' ? 1 : p;
                var sheet = i ? p : 0;
                if (active > -1 && i !== active) {
                    ink = .2;
                    if (i > active) sheet = 0;
                }
                if (hidden[name] && p < .5) ink = 0;
                var side = name === 'front' ? 1 : name === 'back' ? -1 : 0;
                return {
                    x: mix(size.flatX, size.openX, p) - size.plate / 2 + side * drift.x * (1 - p),
                    y: mix(flatY, size.openY, p) - size.plate * RATIO / 2 - lift * p + side * drift.y * (1 - p),
                    k: mix(1, SQUASH, p),
                    r: TURN * p,
                    s: mix(1, size.scale, p),
                    ink: ink,
                    sheet: sheet * .96
                };
            });
            if (!frame) frame = requestAnimationFrame(draw);
        }

        function draw(time) {
            frame = 0;
            // The two inks arrive from either side and settle into register
            var intro = calm.matches ? 0 : Math.pow(1 - clamp((time - started - 150) / 1100, 0, 1), 4);
            var moving = intro > 0;
            if (!now || calm.matches) now = target.map(function (o) { return Object.assign({}, o); });

            now.forEach(function (o, i) {
                for (var key in o) {
                    var gap = target[i][key] - o[key];
                    if (Math.abs(gap) > (key === 'x' || key === 'y' || key === 'r' ? .05 : .001)) {
                        o[key] += gap * .2;
                        moving = true;
                    } else {
                        o[key] = target[i][key];
                    }
                }
                var side = names[i] === 'front' ? 1 : names[i] === 'back' ? -1 : 0;
                var transform = 'translate(' + (o.x + side * intro * size.w * .16).toFixed(2) + 'px,' + o.y.toFixed(2) + 'px) ' +
                    'scaleY(' + o.k.toFixed(4) + ') rotate(' + o.r.toFixed(3) + 'deg) scale(' + o.s.toFixed(4) + ')';
                sheets[i].ink.style.transform = transform;
                sheets[i].ink.style.opacity = o.ink.toFixed(3);
                if (sheets[i].sheet) {
                    sheets[i].sheet.style.transform = transform;
                    sheets[i].sheet.style.opacity = o.sheet.toFixed(3);
                }
                // Multiplied over the sheet the red goes dull, so an unblended copy fades in on top
                if (sheets[i].solid) {
                    sheets[i].solid.style.transform = transform;
                    sheets[i].solid.style.opacity = (o.ink * o.sheet).toFixed(3);
                }
            });
            if (moving && !frame) frame = requestAnimationFrame(draw);
        }

        function reset() {
            measure();
            now = null;
            aim();
        }

        measure();
        aim();
        window.addEventListener('scroll', aim, { passive: true });
        window.addEventListener('resize', function () {
            // Phones fire resize when the address bar slides away; only the width matters there
            if (stage.clientWidth !== size.w || !size.small) reset();
        });
        window.addEventListener('load', reset);
        if (document.fonts && document.fonts.ready) document.fonts.ready.then(aim);

        // Moving the pointer over the flat board pushes the two inks out of register
        if (window.matchMedia('(hover: hover)').matches && !calm.matches) {
            stage.addEventListener('pointermove', function (e) {
                var r = stage.getBoundingClientRect();
                drift.x = ((e.clientX - r.left) / r.width - .5) * 26;
                drift.y = ((e.clientY - r.top) / r.height - .5) * 18;
                aim();
            });
            stage.addEventListener('pointerleave', function () {
                drift.x = drift.y = 0;
                aim();
            });
        }

        document.querySelectorAll('[data-toggle]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                var on = btn.getAttribute('aria-pressed') !== 'true';
                btn.setAttribute('aria-pressed', String(on));
                hidden[btn.getAttribute('data-toggle')] = !on;
                aim();
            });
        });
    }

    /* --- Skills pinout: each skill sits on a real pin; pointing at it lights its net --- */
    function initPinout() {
        var root = document.querySelector('.pinout');
        if (!root || !window.fetch) return;
        var arts = root.querySelectorAll('.pin-art');

        fetch(arts[0].querySelector('img').src).then(function (r) {
            if (!r.ok) throw new Error(r.status);
            return r.text();
        }).then(function (markup) {
            arts.forEach(function (art, i) {
                // Mask ids must be unique per copy
                art.innerHTML = markup.replace(/id="h"/, 'id="h' + i + '"').replace(/url\(#h\)/, 'url(#h' + i + ')');
                art.firstChild.setAttribute('aria-hidden', 'true');
            });
            root.addEventListener('pointerover', light);
            root.addEventListener('click', light);
            root.addEventListener('pointerleave', function () { show(null); });
        }).catch(function () { /* the static picture stays */ });

        function light(e) {
            show(e.target.closest('li[data-net]'));
        }

        function show(pin) {
            root.querySelectorAll('.is-on').forEach(function (el) { el.classList.remove('is-on'); });
            root.classList.toggle('is-lit', !!pin);
            if (!pin) return;
            pin.classList.add('is-on');
            root.querySelectorAll('g[data-net="' + pin.getAttribute('data-net') + '"]').forEach(function (g) {
                g.classList.add('is-on');
            });
        }
    }

    /* --- Case studies: the long version starts folded on phones --- */
    function initCases() {
        var stories = document.querySelectorAll('.case details');
        function sync() {
            stories.forEach(function (d) { d.open = !narrow.matches; });
        }
        if (!stories.length) return;
        sync();
        if (narrow.addEventListener) narrow.addEventListener('change', sync);
    }

    /* --- Contact form (Web3Forms) --- */
    function initForm() {
        var form = document.getElementById('contactForm');
        var submitBtn = document.getElementById('submitBtn');
        var formError = document.getElementById('formError');
        if (!form || !submitBtn) return;

        function fail(message) {
            submitBtn.classList.remove('btn-loading');
            submitBtn.disabled = false;
            formError.textContent = message;
            formError.hidden = false;
        }

        form.addEventListener('submit', function (e) {
            e.preventDefault();
            formError.hidden = true;

            var name = form.querySelector('#name').value.trim();
            var email = form.querySelector('#email').value.trim();
            var message = form.querySelector('#message').value.trim();
            if (!name || !email || !message) return;

            submitBtn.classList.add('btn-loading');
            submitBtn.disabled = true;

            fetch('https://api.web3forms.com/submit', { method: 'POST', body: new FormData(form) })
                .then(function (res) { return res.json(); })
                .then(function (data) {
                    if (!data.success) {
                        fail(data.message || t.failed);
                        return;
                    }
                    var done = document.createElement('div');
                    done.className = 'form-success';
                    done.tabIndex = -1;
                    done.setAttribute('role', 'status');
                    done.appendChild(document.createElement('p')).textContent = t.thanks(name);
                    form.replaceWith(done);
                    done.focus();
                })
                .catch(function () { fail(t.network); });
        });
    }
})();
