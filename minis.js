/* ============================================
   Mare Cosmin · Miniatures
   Small working versions of the projects, filled with example data.
   Usage: <div data-mini="meetro|piticot|form230|game"></div>
   Everything runs in the page: nothing typed or drawn here is sent anywhere.
   ============================================ */

(function () {
    'use strict';

    var en = (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
    function say(ro, english) { return en ? english : ro; }

    var minis = { meetro: meetro, piticot: piticot, form230: form230, game: game };
    document.querySelectorAll('[data-mini]').forEach(function (root) {
        var build = minis[root.getAttribute('data-mini')];
        if (build) build(root);
    });

    function esc(s) {
        return s.replace(/[&<>"]/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
        });
    }

    function shell(root, front, nodes, status) {
        root.innerHTML = '<div class="mini"><div class="mini-front">' + front + '</div><div class="mini-back">' +
            '<ol class="net">' + nodes.map(function (n, i) { return '<li style="--i:' + i + '">' + n + '</li>'; }).join('') + '</ol>' +
            '<p class="mini-status" role="status">' + status + '</p></div></div>';
        var net = root.querySelector('.net'), line = root.querySelector('.mini-status');
        return function (text) {
            line.textContent = text;
            net.classList.remove('is-live');
            void net.offsetWidth; // restart the pulse
            net.classList.add('is-live');
        };
    }

    function chips(name, label, options) {
        return '<fieldset><legend>' + label + '</legend><div class="chips">' + options.map(function (o, i) {
            return '<button type="button" class="chip" data-' + name + '="' + (i ? o : '') + '" aria-pressed="' + !i + '">' + o + '</button>';
        }).join('') + '</div></fieldset>';
    }

    /* --- Meetro: filter events by city and topic --- */
    function meetro(root) {
        var all = say('Toate', 'All');
        var events = [
            ['14', say('ian', 'Jan'), say('Seară de demo-uri AI', 'AI demo night'), 'Cluj-Napoca', 'AI'],
            ['17', say('ian', 'Jan'), say('Meetup JavaScript', 'JavaScript meetup'), 'București', 'Web'],
            ['23', say('ian', 'Jan'), say('Atelier de securitate web', 'Web security workshop'), 'Iași', say('Securitate', 'Security')],
            ['28', say('ian', 'Jan'), say('Agenți AI în producție', 'AI agents in production'), 'București', 'AI'],
            ['5', say('feb', 'Feb'), say('Hackathon pentru studenți', 'Student hackathon'), 'Cluj-Napoca', 'Web'],
            ['11', say('feb', 'Feb'), say('Parole, chei și passkeys', 'Passwords, keys and passkeys'), 'Cluj-Napoca', say('Securitate', 'Security')]
        ];
        var pick = { city: '', topic: '' };
        var pulse = shell(root,
            '<div class="m-filters">' +
            chips('city', say('Oraș', 'City'), [all, 'București', 'Cluj-Napoca', 'Iași']) +
            chips('topic', say('Subiect', 'Topic'), [all, 'AI', 'Web', say('Securitate', 'Security')]) +
            '</div><ul class="m-list"></ul>',
            say(['Calendare publice', 'Citire zilnică', 'Filtru', 'Calendarul tău'], ['Public calendars', 'Daily read', 'Filter', 'Your calendar']),
            say('Alege un oraș sau un subiect.', 'Pick a city or a topic.'));
        var list = root.querySelector('.m-list');

        function draw() {
            var shown = events.filter(function (e) {
                return (!pick.city || e[3] === pick.city) && (!pick.topic || e[4] === pick.topic);
            }).slice(0, 4);
            list.innerHTML = shown.map(function (e) {
                return '<li><span class="m-date">' + e[0] + ' <small>' + e[1] + '</small></span><span class="m-name">' + e[2] +
                    '</span><span class="m-city">' + e[3] + ', ' + e[4] + '</span></li>';
            }).join('') || '<li class="m-empty" style="display:block">' +
                say('Niciun eveniment aici încă. Alege alt oraș sau alt subiect.', 'Nothing here yet. Pick another city or topic.') + '</li>';
            return shown.length;
        }

        root.addEventListener('click', function (e) {
            var chip = e.target.closest('.chip');
            if (!chip) return;
            var kind = chip.hasAttribute('data-city') ? 'city' : 'topic';
            pick[kind] = chip.getAttribute('data-' + kind);
            root.querySelectorAll('[data-' + kind + ']').forEach(function (c) {
                c.setAttribute('aria-pressed', String(c === chip));
            });
            var n = draw();
            var what = [pick.city, pick.topic].filter(Boolean).join(', ') || say('toate evenimentele', 'all events');
            pulse(say('Filtru: ', 'Filter: ') + what + '. ' + (n === 1
                ? say('Un eveniment ajunge în calendarul tău.', 'One event reaches your calendar.')
                : n ? n + say(' evenimente ajung în calendarul tău.', ' events reach your calendar.')
                    : say('Nimic de trimis mai departe.', 'Nothing to pass on.')));
        });
        draw();
    }

    /* --- Piticot: write a news item, publish it, see it on the site --- */
    function piticot(root) {
        var news = [
            [say('Excursie la muzeu', 'Museum trip'), say('Grupa mare pleacă vineri la ora 9.', 'The oldest group leaves on Friday at 9.')],
            [say('Meniul săptămânii', 'This week\'s menu'), say('Luni avem supă de legume și orez cu lapte.', 'Monday is vegetable soup and rice pudding.')]
        ];
        var pulse = shell(root,
            '<div class="p-grid"><form class="p-form"><p class="mini-title">' + say('Panoul grădiniței', 'The staff panel') + '</p>' +
            '<div><label for="p-title">' + say('Titlu', 'Title') + '</label><input id="p-title" maxlength="48" required value="' +
            say('Serbarea de iarnă', 'Winter show') + '"></div>' +
            '<div><label for="p-body">' + say('Textul noutății', 'What\'s new') + '</label><textarea id="p-body" rows="3" maxlength="110" required>' +
            say('Vă așteptăm joi, la ora 17, în sala mare.', 'Join us on Thursday at 5 pm in the main hall.') + '</textarea></div>' +
            '<div><button class="btn btn--small" type="submit">' + say('Publică', 'Publish') + '</button></div></form>' +
            '<div class="p-site"><p class="mini-title">Grădinița Piticot</p><ul class="p-news"></ul></div></div>',
            say(['Panou protejat', 'Reguli de acces', 'Baza de date', 'Site-ul public'], ['Protected panel', 'Access rules', 'Database', 'Public site']),
            say('Scrie o noutate și apasă Publică.', 'Write a news item and press Publish.'));
        var list = root.querySelector('.p-news'), title = root.querySelector('#p-title'), body = root.querySelector('#p-body');

        function draw(fresh) {
            list.innerHTML = news.map(function (n, i) {
                return '<li' + (fresh && !i ? ' class="is-new"' : '') + '><b>' + esc(n[0]) + '</b><span>' + esc(n[1]) + '</span></li>';
            }).join('');
        }

        root.querySelector('form').addEventListener('submit', function (e) {
            e.preventDefault();
            var a = title.value.trim(), b = body.value.trim();
            if (!a || !b) return;
            news.unshift([a, b]);
            news = news.slice(0, 5);
            draw(true);
            pulse(say('Publicat: „' + a + '”. Niciun programator nu a fost deranjat.', 'Published: “' + a + '”. No developer was disturbed.'));
        });
        draw();
    }

    /* --- Form 230: sign on screen, get the finished document --- */
    function form230(root) {
        var pulse = shell(root,
            '<div class="p-grid"><div class="p-form">' +
            '<div><label for="f-name">' + say('Numele tău', 'Your name') + '</label><input id="f-name" autocomplete="off" maxlength="32" value="' +
            say('Ana Exemplu', 'Alex Example') + '"></div>' +
            '<div><label id="f-label">' + say('Semnează aici', 'Sign here') + '</label><div class="f-pad" role="img" aria-labelledby="f-label">' +
            '<svg viewBox="0 0 400 156" preserveAspectRatio="none"></svg><span class="f-hint">' +
            say('cu mouse-ul sau cu degetul', 'with your mouse or finger') + '</span></div></div>' +
            '<div class="f-tools"><button type="button" data-do="sample">' + say('Pune o semnătură de probă', 'Use a sample signature') +
            '</button><button type="button" data-do="clear">' + say('Șterge', 'Clear') + '</button></div>' +
            '<div><button class="btn btn--small" type="button" data-do="make" disabled>' + say('Generează documentul', 'Generate the document') + '</button></div></div>' +
            '<div class="f-doc"><p class="mini-title">Formular 230</p><dl><dt>' + say('Contribuabil', 'Taxpayer') + '</dt><dd class="f-name"></dd><dt>' +
            say('Beneficiar', 'Goes to') + '</dt><dd>Va Ajutam din Dej</dd><dt>' + say('Semnătură', 'Signature') +
            '</dt></dl><div class="f-sign"></div><span class="f-stamp">' + say('PDF gata', 'PDF ready') + '</span></div></div>',
            say(['Date', 'Verificare CNP', 'PDF semnat', 'Arhiva ONG-ului'], ['Details', 'ID number check', 'Signed PDF', 'NGO records']),
            say('Semnătura rămâne în browserul tău. Miniatura nu trimite nimic.', 'Your signature stays in your browser. This miniature sends nothing.'));
        var pad = root.querySelector('.f-pad'), svg = pad.querySelector('svg'), hint = root.querySelector('.f-hint');
        var make = root.querySelector('[data-do="make"]'), doc = root.querySelector('.f-doc'), sign = root.querySelector('.f-sign');
        var name = root.querySelector('#f-name'), strokes = [], active = null;

        function draw() {
            svg.innerHTML = strokes.map(function (s) { return '<path d="' + s + '" vector-effect="non-scaling-stroke"/>'; }).join('');
            hint.hidden = strokes.length > 0;
            make.disabled = !strokes.length;
        }

        function stale() {
            doc.classList.remove('is-done');
            sign.innerHTML = '';
            root.querySelector('.f-name').textContent = '';
        }

        function at(e) {
            var r = pad.getBoundingClientRect();
            return ((e.clientX - r.left) / r.width * 400).toFixed(1) + ' ' + ((e.clientY - r.top) / r.height * 156).toFixed(1);
        }

        pad.addEventListener('pointerdown', function (e) {
            active = strokes.length;
            strokes.push('M' + at(e) + 'l.1 0');
            pad.setPointerCapture(e.pointerId);
            stale();
            draw();
        });
        pad.addEventListener('pointermove', function (e) {
            if (active === null) return;
            strokes[active] += 'L' + at(e);
            svg.children[active].setAttribute('d', strokes[active]);
        });
        ['pointerup', 'pointercancel'].forEach(function (type) {
            pad.addEventListener(type, function () { active = null; });
        });
        name.addEventListener('input', stale);

        root.addEventListener('click', function (e) {
            var b = e.target.closest('[data-do]');
            if (!b) return;
            var action = b.getAttribute('data-do');
            if (action === 'make') {
                root.querySelector('.f-name').textContent = name.value.trim() || say('Ana Exemplu', 'Alex Example');
                sign.innerHTML = '<svg viewBox="0 0 400 156">' + svg.innerHTML + '</svg>';
                doc.classList.remove('is-done');
                void doc.offsetWidth;
                doc.classList.add('is-done');
                pulse(say('Document completat și semnat. Voluntarii nu mai copiază nimic de mână.', 'Filled in and signed. Volunteers have nothing to retype.'));
            } else {
                strokes = action === 'sample' ? ['M58 104C74 40 96 22 104 40 112 62 78 118 92 116 110 112 122 70 134 74 144 78 126 112 140 110 156 106 160 72 174 76 186 80 168 114 184 110 204 104 214 60 232 62 246 66 214 112 236 110 268 106 300 84 344 78', 'M70 128C150 118 240 120 330 104'] : [];
                stale();
                draw();
            }
        });
        draw();
    }

    /* --- A small tile game: push both chips onto their footprints --- */
    function game(root) {
        var level = ['wwwwwwww', 'w.....gw', 'w.wb.w.w', 'w..p.b.w', 'w.w..w.w', 'wg.....w', 'wwwwwwww'];
        var moves = { w: [0, -1], a: [-1, 0], s: [0, 1], d: [1, 0] };
        var arrows = { ArrowUp: 'w', ArrowLeft: 'a', ArrowDown: 's', ArrowRight: 'd' };
        var names = say({ w: 'Sus', a: 'Stânga', s: 'Jos', d: 'Dreapta' }, { w: 'Up', a: 'Left', s: 'Down', d: 'Right' });
        var state;

        root.innerHTML = '<div class="mini"><div class="mini-front g-front"><svg class="g-board" viewBox="0 0 320 280" role="img" aria-label="' +
            say('Tabla de joc', 'Game board') + '"></svg><div class="g-side"><p>' +
            say('Mută punctul roșu și împinge ambele cipuri pe locurile lor.', 'Move the red dot and push both chips onto their footprints.') +
            '</p><div class="g-keys">' + Object.keys(moves).map(function (k) {
                return '<button type="button" data-key="' + k + '" aria-label="' + names[k] + '">' + k.toUpperCase() + '</button>';
            }).join('') + '</div><button type="button" class="g-reset">' + say('Ia-o de la capăt', 'Start over') +
            '</button></div></div><div class="mini-back g-back"><pre class="g-map" aria-hidden="true"></pre><p class="mini-status" role="status"></p></div></div>';
        var board = root.querySelector('.g-board'), map = root.querySelector('.g-map'), status = root.querySelector('.mini-status');

        function reset() {
            state = { boxes: [], goals: [], walls: {}, count: 0, done: false };
            level.forEach(function (row, y) {
                row.split('').forEach(function (c, x) {
                    if (c === 'w') state.walls[x + ',' + y] = 1;
                    if (c === 'g') state.goals.push([x, y]);
                    if (c === 'b') state.boxes.push([x, y]);
                    if (c === 'p') state.me = [x, y];
                });
            });
            status.textContent = say('Așa vede jocul nivelul: o hartă de litere.', 'This is how the game sees the level: a map of letters.');
            draw();
        }

        function find(list, x, y) {
            return list.filter(function (b) { return b[0] === x && b[1] === y; })[0];
        }

        function step(key) {
            if (state.done) return;
            var d = moves[key], x = state.me[0] + d[0], y = state.me[1] + d[1];
            if (state.walls[x + ',' + y]) return;
            var box = find(state.boxes, x, y);
            if (box) {
                var bx = x + d[0], by = y + d[1];
                if (state.walls[bx + ',' + by] || find(state.boxes, bx, by)) return;
                box[0] = bx;
                box[1] = by;
            }
            state.me = [x, y];
            state.count++;
            state.done = state.goals.every(function (g) { return find(state.boxes, g[0], g[1]); });
            if (state.done) {
                status.textContent = say('Placă asamblată în ' + state.count + ' mutări.', 'Board assembled in ' + state.count + ' moves.');
            }
            draw();
        }

        function draw() {
            var S = 40, out = '<rect width="320" height="280" fill="#fff"/>', text = '';
            level.forEach(function (row, y) {
                row.split('').forEach(function (c, x) {
                    var wall = c === 'w';
                    if (wall) out += '<rect x="' + x * S + '" y="' + y * S + '" width="40.5" height="40.5" fill="#2A46E8"/>';
                    text += wall ? 'w' : state.me[0] === x && state.me[1] === y ? 'p' : find(state.boxes, x, y) ? 'b' : find(state.goals, x, y) ? 'g' : '.';
                });
                text += '\n';
            });
            state.goals.forEach(function (g) {
                out += '<g transform="translate(' + g[0] * S + ' ' + g[1] * S + ')" fill="#E02B20">' + pins(5) + '<rect x="11" y="11" width="18" height="18" rx="2" fill="none" stroke="#E02B20" stroke-width="2"/></g>';
            });
            state.boxes.forEach(function (b) {
                out += '<g transform="translate(' + b[0] * S + ' ' + b[1] * S + ')" fill="#1A0D26">' + pins(5) + '<path d="M13 8h19v24H8V13z"/><circle cx="15" cy="15" r="1.8" fill="#fff"/></g>';
            });
            out += '<circle cx="' + (state.me[0] * S + 20) + '" cy="' + (state.me[1] * S + 20) + '" r="10" fill="none" stroke="#E02B20" stroke-width="8"/>';
            board.innerHTML = out;
            map.textContent = text;
        }

        function pins(from) {
            var o = '';
            for (var i = 0; i < 4; i++) {
                var p = 10 + i * 6;
                o += '<rect x="' + p + '" y="' + (from - 2) + '" width="3" height="34"/><rect y="' + p + '" x="' + (from - 2) + '" height="3" width="34"/>';
            }
            return o;
        }

        root.addEventListener('click', function (e) {
            var key = e.target.closest('[data-key]');
            if (key) step(key.getAttribute('data-key'));
            if (e.target.closest('.g-reset')) reset();
        });
        root.querySelector('.g-keys').addEventListener('keydown', function (e) {
            var key = arrows[e.key] || (moves[e.key] ? e.key : null);
            if (!key) return;
            e.preventDefault();
            step(key);
            root.querySelector('[data-key="' + key + '"]').focus();
        });
        reset();
    }
})();
