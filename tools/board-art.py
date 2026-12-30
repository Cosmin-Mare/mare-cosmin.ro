#!/usr/bin/env python3
"""Turns the real board files into the two-ink SVGs used on the site.

Usage:
    python3 tools/board-art.py path/to/devboard.kicad_pcb path/to/TIPTOE/gerbers public/board

The first argument is the KiCad file from Cosmin-Mare/rp2040-devboard.
The second is the folder you get by unzipping PCB/GERBER.zip from Cosmin-Mare/TIPTOE.
Coordinates in the output are tenths of a millimetre. No dependencies.
"""
import math
import os
import re
import sys

FRONT, BACK, INK = '#E02B20', '#2A46E8', '#1A0D26'


# --- SVG helpers -----------------------------------------------------------

def num(v):
    return '%g' % round(v, 1)


def path(points, close=False):
    """Relative path data for a polyline, which is much shorter than absolute."""
    x, y = points[0]
    out = 'M%s %s' % (num(x), num(y))
    for nx, ny in points[1:]:
        dx, dy = round(nx - x, 1), round(ny - y, 1)
        if dy == 0:
            out += 'h' + num(dx)
        elif dx == 0:
            out += 'v' + num(dy)
        else:
            out += 'l%s%s%s' % (num(dx), ' ' if dy > 0 else '', num(dy))
        x, y = round(x + dx, 1), round(y + dy, 1)
    return out + ('z' if close else '')


def circle(x, y, r):
    return 'M%s %sa%s %s 0 1 0 %s 0a%s %s 0 1 0 -%s 0z' % (
        num(x - r), num(y), num(r), num(r), num(2 * r), num(r), num(r), num(2 * r))


def join(segments):
    """Chains two-point segments that share an end into longer polylines."""
    used, lines = [False] * len(segments), []
    for i, (a, b) in enumerate(segments):
        if used[i]:
            continue
        used[i], line, grew = True, [a, b], True
        while grew:
            grew = False
            for j, (p, q) in enumerate(segments):
                if used[j]:
                    continue
                if p == line[-1]:
                    line.append(q)
                elif q == line[-1]:
                    line.append(p)
                elif p == line[0]:
                    line.insert(0, q)
                elif q == line[0]:
                    line.insert(0, p)
                else:
                    continue
                used[j] = grew = True
        lines.append(line)
    return lines


def simplify(points, eps):
    """Ramer-Douglas-Peucker."""
    if len(points) < 3:
        return points
    (x1, y1), (x2, y2) = points[0], points[-1]
    length, worst, at = math.hypot(x2 - x1, y2 - y1), 0, 0
    for i in range(1, len(points) - 1):
        x, y = points[i]
        dist = (abs((y2 - y1) * x - (x2 - x1) * y + x2 * y1 - y2 * x1) / length
                if length else math.hypot(x - x1, y - y1))
        if dist > worst:
            worst, at = dist, i
    if worst <= eps:
        return [points[0], points[-1]]
    return simplify(points[:at + 1], eps)[:-1] + simplify(points[at:], eps)


def svg(w, h, body, color=INK):
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 %s %s" fill="none" color="%s" '
            'stroke-linecap="round" stroke-linejoin="round">%s</svg>' % (num(w), num(h), color, body))


def punched(w, h, holes, body):
    """Cuts the drill holes out of a layer so whatever is behind shows through."""
    return ('<mask id="h" maskUnits="userSpaceOnUse" x="-9" y="-9" width="%s" height="%s">'
            '<path fill="#fff" d="M-9-9h%sv%sh-%sz"/><path fill="#000" d="%s"/></mask><g mask="url(#h)">%s</g>'
            % (num(w + 18), num(h + 18), num(w + 18), num(h + 18), num(w + 18), holes, body))


# --- RP2040 board, from KiCad ----------------------------------------------

class KiCad:
    X0, Y0, W, H = 83.5, 75.0, 210, 510

    def __init__(self, filename):
        stack = [[]]
        for m in re.finditer(r'"(?:\\.|[^"\\])*"|[()]|[^\s()]+', open(filename).read()):
            t = m.group()
            if t == '(':
                stack.append([])
            elif t == ')':
                done = stack.pop()
                stack[-1].append(done)
            else:
                stack[-1].append(t.strip('"'))
        self.tracks = {'F.Cu': {}, 'B.Cu': {}}
        self.zones = {'F.Cu': [], 'B.Cu': []}
        self.vias, self.pads, self.outlines = [], [], []
        for node in stack[0][0]:
            if isinstance(node, list):
                getattr(self, 'read_' + node[0], lambda n: None)(node)

    @staticmethod
    def all(node, key):
        return [n for n in node if isinstance(n, list) and n and n[0] == key]

    def one(self, node, key):
        found = self.all(node, key)
        return found[0] if found else None

    def point(self, x, y):
        return round((x - self.X0) * 10, 1), round((y - self.Y0) * 10, 1)

    def xy(self, node, key):
        n = self.one(node, key)
        return self.point(float(n[1]), float(n[2]))

    def read_segment(self, node):
        net = self.one(node, 'net')[-1].replace('{slash}', '/')
        width = float(self.one(node, 'width')[1]) * 10
        self.tracks[self.one(node, 'layer')[1]].setdefault(net, {}).setdefault(width, []).append(
            (self.xy(node, 'start'), self.xy(node, 'end')))

    read_arc = read_segment

    def read_via(self, node):
        self.vias.append((self.xy(node, 'at'), float(self.one(node, 'size')[1]) * 5))

    def read_zone(self, node):
        for poly in self.all(node, 'filled_polygon'):
            self.zones[self.one(poly, 'layer')[1]].append(
                [self.point(float(p[1]), float(p[2])) for p in self.all(self.one(poly, 'pts'), 'xy')])

    def read_footprint(self, node):
        at = [float(v) for v in self.one(node, 'at')[1:]]
        turn = math.radians(at[2]) if len(at) > 2 else 0

        def place(x, y):
            return self.point(at[0] + x * math.cos(turn) + y * math.sin(turn),
                              at[1] - x * math.sin(turn) + y * math.cos(turn))

        for pad in self.all(node, 'pad'):
            pos = [float(v) for v in self.one(pad, 'at')[1:]]
            drill = self.one(pad, 'drill')
            ratio = self.one(pad, 'roundrect_rratio')
            self.pads.append({
                'at': place(pos[0], pos[1]), 'turn': pos[2] if len(pos) > 2 else 0, 'kind': pad[2], 'shape': pad[3],
                'size': [float(v) * 10 for v in self.one(pad, 'size')[1:3]],
                'drill': [float(v) * 10 for v in drill[1:] if isinstance(v, str) and v != 'oval'] if drill else None,
                'layers': self.one(pad, 'layers')[1:], 'ratio': float(ratio[1]) if ratio else 0})
        for shape in ('fp_line', 'fp_rect'):
            for g in self.all(node, shape):
                if self.one(g, 'layer')[1] not in ('F.SilkS', 'F.Fab'):
                    continue
                a, b = [place(float(self.one(g, k)[1]), float(self.one(g, k)[2])) for k in ('start', 'end')]
                self.outlines.append(path([a, b]) if shape == 'fp_line'
                                     else path([a, (b[0], a[1]), b, (a[0], b[1])], True))

    # drawing

    def draw_tracks(self, layer, nets=False):
        out = ''
        for net, widths in sorted(self.tracks[layer].items()):
            paths = ''.join('<path stroke-width="%s" d="%s"/>' % (num(w), ''.join(path(l) for l in join(s)))
                            for w, s in widths.items())
            out += '<g data-net="%s">%s</g>' % (net, paths) if nets else paths
        return '<g stroke="currentColor">%s</g>' % out

    def draw_pad(self, pad):
        (x, y), (w, h) = pad['at'], pad['size']
        if pad['shape'] == 'circle':
            return '<path d="%s"/>' % circle(x, y, w / 2)
        r = {'roundrect': pad['ratio'] * min(w, h), 'oval': min(w, h) / 2}.get(pad['shape'], 0)
        turn = ' transform="rotate(%s %s %s)"' % (num(-pad['turn']), num(x), num(y)) if pad['turn'] % 180 else ''
        return '<rect x="%s" y="%s" width="%s" height="%s"%s%s/>' % (
            num(x - w / 2), num(y - h / 2), num(w), num(h), ' rx="%s"' % num(r) if r else '', turn)

    def holes(self):
        out = ''
        for pad in self.pads:
            if not pad['drill']:
                continue
            (x, y), d = pad['at'], pad['drill']
            if len(d) == 1:
                out += circle(x, y, d[0] / 2)
            else:
                r, half = d[0] / 2, (d[1] - d[0]) / 2
                out += 'M%s %sv%sa%s %s 0 0 0 %s 0v-%sa%s %s 0 0 0 -%s 0z' % (
                    num(x - r), num(y - half), num(2 * half), num(r), num(r), num(2 * r), num(2 * half),
                    num(r), num(r), num(2 * r))
        return out

    def surface_pads(self):
        return ''.join(self.draw_pad(p) for p in self.pads if not p['drill'] and 'F.Cu' in p['layers'])

    def through(self):
        pads = ''.join(self.draw_pad(p) for p in self.pads if '*.Cu' in p['layers'] and p['kind'] == 'thru_hole')
        return pads + '<path d="%s"/>' % ''.join(circle(x, y, r) for (x, y), r in self.vias)

    def copper(self, layer):
        pour = '<path fill-rule="evenodd" d="%s"/>' % ''.join(path(z, True) for z in self.zones[layer])
        body = self.draw_tracks(layer) + '<g fill="currentColor">%s%s%s</g>' % (
            pour, self.surface_pads() if layer == 'F.Cu' else '', self.through())
        return self.landscape(punched(self.W, self.H, self.holes(), body))

    def landscape(self, body):
        return '<g transform="matrix(0-1 1 0 0 %d)">%s</g>' % (self.W, body)

    def core(self):
        """The bare laminate: board edge, drill holes and a hint of the glass weave."""
        weave = ''.join('M%d 0v210' % x for x in range(10, 510, 10)) + ''.join('M0 %dh510' % y for y in range(10, 210, 10))
        rings = '<path stroke="currentColor" stroke-width="1.8" fill="#fff" d="%s"/>' % self.holes()
        return ('<path stroke="currentColor" stroke-width=".8" opacity=".3" d="%s"/>'
                '<path stroke="currentColor" stroke-width="1.8" d="M1 1h508v208h-508z"/>' % weave) + self.landscape(rings)

    def write(self, out):
        w, h = self.H, self.W
        save(out, 'rp2040-front.svg', svg(w, h, self.copper('F.Cu'), FRONT))
        save(out, 'rp2040-back.svg', svg(w, h, self.copper('B.Cu'), BACK))
        save(out, 'rp2040-core.svg', svg(w, h, self.core()))
        save(out, 'rp2040-silk.svg', svg(w, h, self.landscape(
            '<path stroke="currentColor" stroke-width="1.7" d="%s"/>' % ''.join(self.outlines))))
        # Portrait and without the ground pours, so single nets can be lit up on the skills pinout
        save(out, 'rp2040-nets.svg', svg(self.W, self.H, punched(self.W, self.H, self.holes(), (
            '<g color="%s">%s</g><g color="%s">%s<g fill="currentColor">%s</g></g><g fill="%s">%s</g>' % (
                BACK, self.draw_tracks('B.Cu', True), FRONT, self.draw_tracks('F.Cu', True),
                self.surface_pads(), INK, self.through())))))


# --- TIPTOE, from EasyEDA gerbers ------------------------------------------

class Gerber:
    LEFT, TOP, W, H = 1.143, -78.867, 889, 878.8

    def __init__(self, folder):
        self.folder = folder

    def read(self, name):
        return open(os.path.join(self.folder, name)).read()

    def point(self, x, y):
        return round((x - self.LEFT) * 10, 1), round((self.TOP - y) * 10, 1)

    def layer(self, name):
        text = self.read(name)
        macros = {m[1]: m[2] for m in re.finditer(r'%AM(\w+)\*(.*?)\*%', text, re.S)}
        apertures = {int(m[1]): (m[2], [float(v) for v in m[3].split('X')] if m[3] else [])
                     for m in re.finditer(r'%ADD(\d+)([A-Za-z]\w*)(?:,([^*]*))?\*%', text)}
        x = y = 0
        tool, mode, region, polygon = None, 1, False, None
        regions, strokes, flashes = [], {}, ''
        for cmd in re.sub(r'%.*?%', '', text, flags=re.S).split('*'):
            cmd = cmd.strip()
            if cmd == 'G36':
                region, polygon = True, None
                continue
            if cmd == 'G37':
                regions.append(polygon)
                region = False
                continue
            m = re.match(r'^(?:G54)?D(\d\d+)$', cmd)
            if m:
                tool = apertures[int(m[1])]
                continue
            m = re.match(r'^(?:G0?([123]))?(?:X(-?\d+))?(?:Y(-?\d+))?(?:I(-?\d+))?(?:J(-?\d+))?D0?([123])$', cmd)
            if not m:
                continue
            mode = int(m[1] or mode)
            nx, ny = (int(m[2]) / 1e5 if m[2] else x), (int(m[3]) / 1e5 if m[3] else y)
            points = [(nx, ny)]
            if m[6] == '1' and mode > 1:
                points = self.arc(x, y, nx, ny, int(m[4] or 0) / 1e5, int(m[5] or 0) / 1e5, mode == 3)
            if region:
                if m[6] == '2':
                    if polygon:
                        regions.append(polygon)
                    polygon = [(nx, ny)]
                else:
                    polygon += points
            elif m[6] == '1':
                line = [self.point(*p) for p in [(x, y)] + points]
                strokes.setdefault(tool[1][0] * 10, []).extend(
                    (a, b) for a, b in zip(line, line[1:]) if a != b)
            elif m[6] == '3':
                flashes += self.flash(tool, macros, *self.point(nx, ny))
            x, y = nx, ny
        fills = ''.join(path(simplify([self.point(*p) for p in r], .35), True) for r in regions)
        lines = ''.join('<path stroke-width="%s" d="%s"/>' % (num(w), ''.join(path(simplify(l, .12)) for l in join(s)))
                        for w, s in strokes.items())
        return ('<g stroke="currentColor">%s</g><g fill="currentColor"><path fill-rule="evenodd" d="%s"/><path d="%s"/></g>'
                % (lines, fills, flashes))

    @staticmethod
    def arc(x, y, nx, ny, i, j, ccw):
        cx, cy, r = x + i, y + j, math.hypot(i, j)
        a, b = math.atan2(y - cy, x - cx), math.atan2(ny - cy, nx - cx)
        if ccw and b <= a:
            b += 2 * math.pi
        if not ccw and b >= a:
            b -= 2 * math.pi
        steps = max(2, int(abs(b - a) / .12))
        return [(cx + r * math.cos(a + (b - a) * k / steps), cy + r * math.sin(a + (b - a) * k / steps))
                for k in range(1, steps)] + [(nx, ny)]

    @staticmethod
    def flash(tool, macros, x, y):
        shape, v = tool
        if shape == 'C':
            return circle(x, y, v[0] * 5)
        if shape in 'RO':
            w, h = v[0] * 10, v[1] * 10
            return path([(x - w / 2, y - h / 2), (x + w / 2, y - h / 2), (x + w / 2, y + h / 2), (x - w / 2, y + h / 2)], True)
        out = ''
        for primitive in macros[shape].split('*'):
            p = [float(re.sub(r'\$(\d+)', lambda m: str(v[int(m[1]) - 1]), t)) for t in primitive.strip().split(',')]
            if p[0] == 4:
                n = int(p[2]) + 1
                points, turn = list(zip(p[3:3 + 2 * n:2], p[4:3 + 2 * n:2])), p[3 + 2 * n]
            elif p[0] == 21:
                w, h, cx, cy, turn = p[2:7]
                points = [(cx - w / 2, cy - h / 2), (cx + w / 2, cy - h / 2), (cx + w / 2, cy + h / 2), (cx - w / 2, cy + h / 2)]
            else:
                out += circle(x + p[3] * 10, y - p[4] * 10, p[2] * 5)
                continue
            c, s = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            out += path([(x + (px * c - py * s) * 10, y - (px * s + py * c) * 10) for px, py in points], True)
        return out

    def holes(self):
        out = ''
        for name in ('Drill_PTH_Through.DRL', 'Drill_NPTH_Through.DRL'):
            text, size = self.read(name), 0
            tools = {m[1]: float(m[2]) for m in re.finditer(r'(T\d+)C([\d.]+)', text)}
            for line in text.split('\n'):
                size = tools.get(line.strip(), size)
                m = re.match(r'^X(-?[\d.]+)Y(-?[\d.]+)', line)
                if m:
                    out += circle(*self.point(float(m[1]), float(m[2])), size * 5)
        return out

    def write(self, out):
        for name, source, color in (('front', 'Gerber_TopLayer.GTL', FRONT), ('back', 'Gerber_BottomLayer.GBL', BACK)):
            save(out, 'tiptoe-%s.svg' % name, svg(self.W, self.H, punched(self.W, self.H, self.holes(), self.layer(source)), color))


def save(folder, name, text):
    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, name), 'w') as f:
        f.write(text)
    print('%-20s %6.1f KB' % (name, len(text) / 1024))


if __name__ == '__main__':
    if len(sys.argv) != 4:
        sys.exit(__doc__)
    KiCad(sys.argv[1]).write(sys.argv[3])
    Gerber(sys.argv[2]).write(sys.argv[3])
