"""SVG to high-resolution PNG exporter.

Uses macOS native Swift + CoreGraphics + CoreText + ImageIO in-process rendering
(zero third-party dependencies, millisecond execution, true transparent or white BG,
crisp sub/superscript typography), with automatic fallback to rsvg-convert or cairosvg.
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Optional

_SWIFT_RENDERER = r'''
import Foundation
import CoreGraphics
import CoreText
import ImageIO

func parseColor(_ hex: String?) -> CGColor? {
    guard let s = hex?.trimmingCharacters(in: .whitespacesAndNewlines), !s.isEmpty, s != "none" else {
        return nil
    }
    if s == "black" { return CGColor(red: 0, green: 0, blue: 0, alpha: 1) }
    if s == "white" { return CGColor(red: 1, green: 1, blue: 1, alpha: 1) }
    var h = s
    if h.hasPrefix("#") { h.removeFirst() }
    if h.count == 3 {
        let chars = Array(h)
        h = "\(chars[0])\(chars[0])\(chars[1])\(chars[1])\(chars[2])\(chars[2])"
    }
    guard h.count == 6, let val = UInt32(h, radix: 16) else { return nil }
    let r = CGFloat((val >> 16) & 0xFF) / 255.0
    let g = CGFloat((val >> 8) & 0xFF) / 255.0
    let b = CGFloat(val & 0xFF) / 255.0
    return CGColor(red: r, green: g, blue: b, alpha: 1.0)
}

func parseNumbers(_ s: String) -> [CGFloat] {
    var nums: [CGFloat] = []
    let pattern = #"[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?"#
    let regex = try! NSRegularExpression(pattern: pattern)
    let ns = s as NSString
    for m in regex.matches(in: s, range: NSRange(location: 0, length: ns.length)) {
        if let v = Double(ns.substring(with: m.range)) {
            nums.append(CGFloat(v))
        }
    }
    return nums
}

// Convert SVG elliptical arc to CGPath cubic Beziers (W3C SVG F.6.5 / F.6.6)
func addSvgArc(path: CGMutablePath, x0: CGFloat, y0: CGFloat, rxIn: CGFloat, ryIn: CGFloat, angleDeg: CGFloat, largeArc: Bool, sweep: Bool, x: CGFloat, y: CGFloat) {
    if x0 == x && y0 == y { return }
    var rx = abs(rxIn), ry = abs(ryIn)
    if rx == 0 || ry == 0 {
        path.addLine(to: CGPoint(x: x, y: y))
        return
    }
    let phi = angleDeg * .pi / 180.0
    let cosPhi = cos(phi), sinPhi = sin(phi)
    let dx2 = (x0 - x) / 2.0
    let dy2 = (y0 - y) / 2.0
    let x1p = cosPhi * dx2 + sinPhi * dy2
    let y1p = -sinPhi * dx2 + cosPhi * dy2

    let rx2 = rx * rx, ry2 = ry * ry
    let x1p2 = x1p * x1p, y1p2 = y1p * y1p
    let lambda = x1p2 / rx2 + y1p2 / ry2
    if lambda > 1.0 {
        let s = sqrt(lambda)
        rx *= s; ry *= s
    }
    let rx2n = rx * rx, ry2n = ry * ry
    var num = max(0.0, rx2n * ry2n - rx2n * y1p2 - ry2n * x1p2)
    let den = rx2n * y1p2 + ry2n * x1p2
    let factor = (den == 0) ? 0 : sqrt(num / den) * (largeArc == sweep ? -1.0 : 1.0)
    let cxp = factor * (rx * y1p / ry)
    let cyp = factor * (-ry * x1p / rx)

    let cx = cosPhi * cxp - sinPhi * cyp + (x0 + x) / 2.0
    let cy = sinPhi * cxp + cosPhi * cyp + (y0 + y) / 2.0

    func vecAngle(_ ux: CGFloat, _ uy: CGFloat, _ vx: CGFloat, _ vy: CGFloat) -> CGFloat {
        let dot = ux * vx + uy * vy
        let len = sqrt(ux * ux + uy * uy) * sqrt(vx * vx + vy * vy)
        let ratio = max(-1.0, min(1.0, dot / max(1e-9, len)))
        let sign: CGFloat = (ux * vy - uy * vx) < 0 ? -1.0 : 1.0
        return sign * acos(ratio)
    }

    let ux = (x1p - cxp) / rx, uy = (y1p - cyp) / ry
    let vx = (-x1p - cxp) / rx, vy = (-y1p - cyp) / ry
    let theta1 = vecAngle(1, 0, ux, uy)
    var dTheta = vecAngle(ux, uy, vx, vy)
    if !sweep && dTheta > 0 { dTheta -= 2 * .pi }
    if sweep && dTheta < 0 { dTheta += 2 * .pi }

    let segs = max(1, Int(ceil(abs(dTheta) / (.pi / 2.0))))
    let delta = dTheta / CGFloat(segs)
    let alpha = 4.0 / 3.0 * tan(delta / 4.0)

    var t1 = theta1
    for _ in 0..<segs {
        let t2 = t1 + delta
        let cos1 = cos(t1), sin1 = sin(t1)
        let cos2 = cos(t2), sin2 = sin(t2)

        let p1x = cos1 - alpha * sin1, p1y = sin1 + alpha * cos1
        let p2x = cos2 + alpha * sin2, p2y = sin2 - alpha * cos2
        let p3x = cos2, p3y = sin2

        func mapPt(_ px: CGFloat, _ py: CGFloat) -> CGPoint {
            let ex = rx * px, ey = ry * py
            return CGPoint(x: cosPhi * ex - sinPhi * ey + cx, y: sinPhi * ex + cosPhi * ey + cy)
        }
        path.addCurve(to: mapPt(p3x, p3y), control1: mapPt(p1x, p1y), control2: mapPt(p2x, p2y))
        t1 = t2
    }
}

func buildCGPath(from d: String) -> CGPath {
    let path = CGMutablePath()
    let scanner = Scanner(string: d)
    scanner.charactersToBeSkipped = CharacterSet.whitespacesAndNewlines.union(CharacterSet(charactersIn: ","))

    var cur = CGPoint.zero
    var startPt = CGPoint.zero
    var lastCtrl: CGPoint? = nil
    var cmd: Character = "M"

    let cmdChars = CharacterSet(charactersIn: "MmLlHhVvQqCcAaZz")

    func nextFloat() -> CGFloat? {
        if let val = scanner.scanDouble() { return CGFloat(val) }
        return nil
    }

    while !scanner.isAtEnd {
        if let ch = scanner.scanCharacters(from: cmdChars), let first = ch.first {
            // Handle multiple commands chained without spaces (e.g. "Z")
            for c in ch {
                cmd = c
                if c == "Z" || c == "z" {
                    path.closeSubpath()
                    cur = startPt
                    lastCtrl = nil
                }
            }
            if cmd == "Z" || cmd == "z" { continue }
        }

        switch cmd {
        case "M", "m":
            guard let x = nextFloat(), let y = nextFloat() else { return path }
            let pt = (cmd == "m") ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
            path.move(to: pt)
            cur = pt
            startPt = pt
            lastCtrl = nil
            cmd = (cmd == "m") ? "l" : "L"
        case "L", "l":
            guard let x = nextFloat(), let y = nextFloat() else { return path }
            let pt = (cmd == "l") ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
            path.addLine(to: pt)
            cur = pt
            lastCtrl = nil
        case "H", "h":
            guard let x = nextFloat() else { return path }
            let pt = CGPoint(x: (cmd == "h") ? cur.x + x : x, y: cur.y)
            path.addLine(to: pt)
            cur = pt
            lastCtrl = nil
        case "V", "v":
            guard let y = nextFloat() else { return path }
            let pt = CGPoint(x: cur.x, y: (cmd == "v") ? cur.y + y : y)
            path.addLine(to: pt)
            cur = pt
            lastCtrl = nil
        case "Q", "q":
            guard let x1 = nextFloat(), let y1 = nextFloat(), let x = nextFloat(), let y = nextFloat() else { return path }
            let c1 = (cmd == "q") ? CGPoint(x: cur.x + x1, y: cur.y + y1) : CGPoint(x: x1, y: y1)
            let pt = (cmd == "q") ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
            path.addQuadCurve(to: pt, control: c1)
            lastCtrl = c1
            cur = pt
        case "C", "c":
            guard let x1 = nextFloat(), let y1 = nextFloat(),
                  let x2 = nextFloat(), let y2 = nextFloat(),
                  let x = nextFloat(), let y = nextFloat() else { return path }
            let c1 = (cmd == "c") ? CGPoint(x: cur.x + x1, y: cur.y + y1) : CGPoint(x: x1, y: y1)
            let c2 = (cmd == "c") ? CGPoint(x: cur.x + x2, y: cur.y + y2) : CGPoint(x: x2, y: y2)
            let pt = (cmd == "c") ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
            path.addCurve(to: pt, control1: c1, control2: c2)
            lastCtrl = c2
            cur = pt
        case "A", "a":
            guard let rx = nextFloat(), let ry = nextFloat(),
                  let rot = nextFloat(), let la = nextFloat(), let sw = nextFloat(),
                  let x = nextFloat(), let y = nextFloat() else { return path }
            let pt = (cmd == "a") ? CGPoint(x: cur.x + x, y: cur.y + y) : CGPoint(x: x, y: y)
            addSvgArc(path: path, x0: cur.x, y0: cur.y, rxIn: rx, ryIn: ry, angleDeg: rot, largeArc: la != 0, sweep: sw != 0, x: pt.x, y: pt.y)
            cur = pt
            lastCtrl = nil
        default:
            _ = scanner.scanCharacter()
        }
    }
    return path
}

struct TextSpan {
    var text: String
    var fontSize: CGFloat
    var dy: CGFloat
}

class SVGCanvasParser: NSObject, XMLParserDelegate {
    let ctx: CGContext
    var inText = false
    var textAttrs: [String: String] = [:]
    var spans: [TextSpan] = []
    var inTspan = false
    var curTspanSize: CGFloat = 16
    var curTspanDy: CGFloat = 0
    var curTspanText = ""
    var groupDepthStack: [Bool] = []

    init(ctx: CGContext) {
        self.ctx = ctx
    }

    func applyTransform(_ t: String?) {
        guard let t = t, !t.isEmpty else { return }
        let pattern = #"(translate|rotate|scale)\(([^)]+)\)"#
        let regex = try! NSRegularExpression(pattern: pattern)
        let ns = t as NSString
        for m in regex.matches(in: t, range: NSRange(location: 0, length: ns.length)) {
            let kind = ns.substring(with: m.range(at: 1))
            let vals = parseNumbers(ns.substring(with: m.range(at: 2)))
            if kind == "translate", vals.count >= 1 {
                let dx = vals[0]
                let dy = vals.count >= 2 ? vals[1] : 0
                ctx.translateBy(x: dx, y: dy)
            } else if kind == "rotate", vals.count >= 1 {
                let deg = vals[0]
                if vals.count >= 3 {
                    ctx.translateBy(x: vals[1], y: vals[2])
                    ctx.rotate(by: deg * .pi / 180.0)
                    ctx.translateBy(x: -vals[1], y: -vals[2])
                } else {
                    ctx.rotate(by: deg * .pi / 180.0)
                }
            } else if kind == "scale", vals.count >= 1 {
                let sx = vals[0]
                let sy = vals.count >= 2 ? vals[1] : sx
                ctx.scaleBy(x: sx, y: sy)
            }
        }
    }

    func drawPath(_ path: CGPath, attrs: [String: String]) {
        ctx.saveGState()
        applyTransform(attrs["transform"])
        if let opStr = attrs["opacity"], let op = Double(opStr) {
            ctx.setAlpha(CGFloat(op))
        }
        let fillColor = parseColor(attrs["fill"] ?? "black")
        let strokeAttr = attrs["stroke"]
        let strokeColor = (strokeAttr == nil || strokeAttr == "none") ? nil : parseColor(strokeAttr)
        let sw = CGFloat(Double(attrs["stroke-width"] ?? "1") ?? 1.0)

        if let cap = attrs["stroke-linecap"] {
            if cap == "round" { ctx.setLineCap(.round) }
            else if cap == "square" { ctx.setLineCap(.square) }
            else { ctx.setLineCap(.butt) }
        }
        if let join = attrs["stroke-linejoin"] {
            if join == "round" { ctx.setLineJoin(.round) }
            else if join == "bevel" { ctx.setLineJoin(.bevel) }
            else { ctx.setLineJoin(.miter) }
        }
        if let dash = attrs["stroke-dasharray"], !dash.isEmpty, dash != "none" {
            let lens = parseNumbers(dash)
            if !lens.isEmpty { ctx.setLineDash(phase: 0, lengths: lens) }
        }

        if let fc = fillColor {
            ctx.setFillColor(fc)
            ctx.addPath(path)
            ctx.fillPath()
        }
        if let sc = strokeColor {
            ctx.setStrokeColor(sc)
            ctx.setLineWidth(sw)
            ctx.addPath(path)
            ctx.strokePath()
        }
        ctx.restoreGState()
    }

    func parser(_ parser: XMLParser, didStartElement elementName: String, namespaceURI: String?, qualifiedName qName: String?, attributes attributeDict: [String: String]) {
        if elementName == "g" {
            let hasT = attributeDict["transform"] != nil || attributeDict["opacity"] != nil
            groupDepthStack.append(hasT)
            if hasT {
                ctx.saveGState()
                applyTransform(attributeDict["transform"])
                if let opStr = attributeDict["opacity"], let op = Double(opStr) {
                    ctx.setAlpha(CGFloat(op))
                }
            }
            return
        }

        func num(_ k: String, _ def: CGFloat = 0) -> CGFloat {
            if let s = attributeDict[k], let v = Double(s) { return CGFloat(v) }
            return def
        }

        switch elementName {
        case "path":
            if let d = attributeDict["d"] {
                drawPath(buildCGPath(from: d), attrs: attributeDict)
            }
        case "line":
            let p = CGMutablePath()
            p.move(to: CGPoint(x: num("x1"), y: num("y1")))
            p.addLine(to: CGPoint(x: num("x2"), y: num("y2")))
            var a = attributeDict
            a["fill"] = "none"
            drawPath(p, attrs: a)
        case "rect":
            let r = CGRect(x: num("x"), y: num("y"), width: num("width"), height: num("height"))
            let rx = num("rx"), ry = num("ry", rx)
            let p: CGPath
            if rx > 0 || ry > 0 {
                p = CGPath(roundedRect: r, cornerWidth: rx, cornerHeight: ry, transform: nil)
            } else {
                p = CGPath(rect: r, transform: nil)
            }
            drawPath(p, attrs: attributeDict)
        case "circle":
            let cx = num("cx"), cy = num("cy"), r = num("r")
            let p = CGPath(ellipseIn: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2), transform: nil)
            drawPath(p, attrs: attributeDict)
        case "ellipse":
            let cx = num("cx"), cy = num("cy"), rx = num("rx"), ry = num("ry")
            let p = CGPath(ellipseIn: CGRect(x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2), transform: nil)
            drawPath(p, attrs: attributeDict)
        case "polygon", "polyline":
            let vals = parseNumbers(attributeDict["points"] ?? "")
            if vals.count >= 4 {
                let p = CGMutablePath()
                p.move(to: CGPoint(x: vals[0], y: vals[1]))
                var i = 2
                while i + 1 < vals.count {
                    p.addLine(to: CGPoint(x: vals[i], y: vals[i + 1]))
                    i += 2
                }
                if elementName == "polygon" { p.closeSubpath() }
                var a = attributeDict
                if elementName == "polyline" { a["fill"] = "none" }
                drawPath(p, attrs: a)
            }
        case "text":
            inText = true
            textAttrs = attributeDict
            spans = []
        case "tspan":
            if inText {
                inTspan = true
                let baseFs = CGFloat(Double(textAttrs["font-size"] ?? "16") ?? 16.0)
                curTspanSize = CGFloat(Double(attributeDict["font-size"] ?? "\(baseFs)") ?? Double(baseFs))
                curTspanDy = CGFloat(Double(attributeDict["dy"] ?? "0") ?? 0.0)
                curTspanText = ""
            }
        default:
            break
        }
    }

    func parser(_ parser: XMLParser, foundCharacters string: String) {
        guard inText else { return }
        if inTspan {
            curTspanText += string
        } else {
            let baseFs = CGFloat(Double(textAttrs["font-size"] ?? "16") ?? 16.0)
            spans.append(TextSpan(text: string, fontSize: baseFs, dy: 0))
        }
    }

    func parser(_ parser: XMLParser, didEndElement elementName: String, namespaceURI: String?, qualifiedName qName: String?) {
        if elementName == "g" {
            if let hadT = groupDepthStack.popLast(), hadT {
                ctx.restoreGState()
            }
            return
        }
        if elementName == "tspan", inTspan {
            spans.append(TextSpan(text: curTspanText, fontSize: curTspanSize, dy: curTspanDy))
            inTspan = false
            return
        }
        if elementName == "text", inText {
            renderTextElement()
            inText = false
        }
    }

    func renderTextElement() {
        let baseFs = CGFloat(Double(textAttrs["font-size"] ?? "16") ?? 16.0)
        let x = CGFloat(Double(textAttrs["x"] ?? "0") ?? 0.0)
        let y = CGFloat(Double(textAttrs["y"] ?? "0") ?? 0.0)
        let anchor = textAttrs["text-anchor"] ?? "start"
        let domBase = textAttrs["dominant-baseline"] ?? "alphabetic"
        let fillColor = parseColor(textAttrs["fill"] ?? "black") ?? CGColor(red: 0, green: 0, blue: 0, alpha: 1)

        let attrStr = NSMutableAttributedString()
        var cumDy: CGFloat = 0
        for sp in spans {
            cumDy += sp.dy
            let clean = sp.text.replacingOccurrences(of: "\u{200B}", with: "")
            if clean.isEmpty { continue }
            // Pick Times New Roman for Latin, fallback handled automatically by CoreText for CJK
            let font = CTFontCreateWithName("Times New Roman" as CFString, sp.fontSize, nil)
            let attrs: [NSAttributedString.Key: Any] = [
                kCTFontAttributeName as NSAttributedString.Key: font,
                kCTForegroundColorAttributeName as NSAttributedString.Key: fillColor,
                NSAttributedString.Key(rawValue: "NSBaselineOffset"): NSNumber(value: Double(-cumDy)),
            ]
            attrStr.append(NSAttributedString(string: clean, attributes: attrs))
        }
        if attrStr.length == 0 { return }

        let line = CTLineCreateWithAttributedString(attrStr)
        var ascent: CGFloat = 0, descent: CGFloat = 0, leading: CGFloat = 0
        let width = CGFloat(CTLineGetTypographicBounds(line, &ascent, &descent, &leading))

        var dx: CGFloat = 0
        if anchor == "middle" { dx = -width / 2.0 }
        else if anchor == "end" { dx = -width }

        // In flipped Y-down SVG coordinates, dominant-baseline="central" shifts baseline down by ~0.32*baseFs
        var baselineShiftY: CGFloat = 0
        if domBase == "central" || domBase == "middle" {
            baselineShiftY = (ascent - descent) * 0.5
        } else if domBase == "hanging" {
            baselineShiftY = ascent
        }

        ctx.saveGState()
        applyTransform(textAttrs["transform"])
        ctx.translateBy(x: x + dx, y: y + baselineShiftY)
        ctx.scaleBy(x: 1.0, y: -1.0)
        ctx.textPosition = .zero
        CTLineDraw(line, ctx)
        ctx.restoreGState()
    }
}

let args = CommandLine.arguments
if args.count < 9 {
    fputs("Usage: renderer <svgPath> <outPath> <vbX> <vbY> <vbW> <vbH> <pxW> <pxH> <bgHex>\n", stderr)
    exit(1)
}
let svgPath = args[1]
let outPath = args[2]
let vbX = CGFloat(Double(args[3]) ?? 0)
let vbY = CGFloat(Double(args[4]) ?? 0)
let vbW = CGFloat(Double(args[5]) ?? 400)
let vbH = CGFloat(Double(args[6]) ?? 400)
let pxW = max(1, Int(ceil(Double(args[7]) ?? 400)))
let pxH = max(1, Int(ceil(Double(args[8]) ?? 400)))
let bgHex = args[9]

guard let data = FileManager.default.contents(atPath: svgPath) else {
    fputs("Cannot read SVG\n", stderr)
    exit(2)
}

let cs = CGColorSpaceCreateDeviceRGB()
guard let ctx = CGContext(
    data: nil,
    width: pxW,
    height: pxH,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: cs,
    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
) else {
    fputs("Failed to create CGContext\n", stderr)
    exit(3)
}

ctx.setAllowsAntialiasing(true)
ctx.setShouldAntialias(true)

if bgHex != "transparent", let bg = parseColor(bgHex) {
    ctx.setFillColor(bg)
    ctx.fill(CGRect(x: 0, y: 0, width: pxW, height: pxH))
}

// Map SVG viewBox (Y-down) to CGContext (Y-up)
ctx.translateBy(x: 0, y: CGFloat(pxH))
ctx.scaleBy(x: CGFloat(pxW) / max(1, vbW), y: -CGFloat(pxH) / max(1, vbH))
ctx.translateBy(x: -vbX, y: -vbY)

let parser = XMLParser(data: data)
let delegate = SVGCanvasParser(ctx: ctx)
parser.delegate = delegate
if !parser.parse() {
    fputs("XML parse error: \(String(describing: parser.parserError))\n", stderr)
    exit(4)
}

guard let img = ctx.makeImage(),
      let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: outPath) as CFURL, "public.png" as CFString, 1, nil) else {
    fputs("Failed to encode PNG\n", stderr)
    exit(5)
}
CGImageDestinationAddImage(dest, img, nil)
if !CGImageDestinationFinalize(dest) {
    fputs("Failed to write PNG\n", stderr)
    exit(6)
}
'''


def _parse_svg_geometry(svg_text: str) -> tuple[float, float, float, float, float, float]:
    w_match = re.search(r'\bwidth=["\']([0-9.]+)(?:px)?["\']', svg_text)
    h_match = re.search(r'\bheight=["\']([0-9.]+)(?:px)?["\']', svg_text)
    vb_match = re.search(
        r'\bviewBox=["\']\s*([-0-9.]+)\s+([-0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s*["\']',
        svg_text,
    )
    if vb_match:
        vbx, vby, vbw, vbh = (float(vb_match.group(i)) for i in range(1, 5))
    else:
        vbx, vby = 0.0, 0.0
        vbw = float(w_match.group(1)) if w_match else 400.0
        vbh = float(h_match.group(1)) if h_match else 400.0

    w = float(w_match.group(1)) if w_match else vbw
    h = float(h_match.group(1)) if h_match else vbh
    return vbx, vby, vbw, vbh, w, h


def _ensure_swift_binary() -> Path:
    cache_dir = Path(tempfile.gettempdir()) / "chemistry_diagram_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)
    src_path = cache_dir / "svg_to_png_cg.swift"
    bin_path = cache_dir / "svg_to_png_cg_bin"

    need_compile = not bin_path.exists()
    if not src_path.exists() or src_path.read_text(encoding="utf-8") != _SWIFT_RENDERER:
        src_path.write_text(_SWIFT_RENDERER, encoding="utf-8")
        need_compile = True

    if need_compile:
        mod_cache = cache_dir / "swift_mod_cache"
        clang_cache = cache_dir / "clang_mod_cache"
        mod_cache.mkdir(parents=True, exist_ok=True)
        clang_cache.mkdir(parents=True, exist_ok=True)
        env = os.environ.copy()
        env["CLANG_MODULE_CACHE_PATH"] = str(clang_cache)
        env["HOME"] = str(cache_dir)
        env["TMPDIR"] = str(cache_dir)
        res = subprocess.run(
            ["swiftc", "-O", "-module-cache-path", str(mod_cache), str(src_path), "-o", str(bin_path)],
            capture_output=True,
            text=True,
            env=env,
        )
        if res.returncode != 0:
            raise RuntimeError(f"Failed to compile Swift SVG renderer:\n{res.stderr}")
    return bin_path


def svg_to_png(
    svg_path: str | Path,
    png_path: str | Path,
    scale: float = 3.0,
    background: str = "white",
    backend: Optional[str] = None,
) -> Path:
    """Convert an SVG file to a crisp high-resolution PNG file."""
    svg_path = Path(svg_path)
    png_path = Path(png_path)
    png_path.parent.mkdir(parents=True, exist_ok=True)

    svg_text = svg_path.read_text(encoding="utf-8")
    vbx, vby, vbw, vbh, w, h = _parse_svg_geometry(svg_text)
    bg_arg = "transparent" if background == "transparent" else ("#FFFFFF" if background == "white" else background)

    if backend is None:
        if shutil.which("swiftc") and os.uname().sysname == "Darwin":
            backend = "swift"
        elif shutil.which("rsvg-convert"):
            backend = "rsvg"
        else:
            backend = "cairosvg"

    if backend == "swift":
        bin_path = _ensure_swift_binary()
        px_w = max(1, int(round(w * scale)))
        px_h = max(1, int(round(h * scale)))
        res = subprocess.run(
            [str(bin_path), str(svg_path), str(png_path), str(vbx), str(vby), str(vbw), str(vbh), str(px_w), str(px_h), bg_arg],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            raise RuntimeError(f"Swift SVG->PNG failed ({res.returncode}):\n{res.stderr}")
        return png_path

    if backend == "rsvg":
        cmd = ["rsvg-convert", "-z", str(scale), "-o", str(png_path)]
        if bg_arg != "transparent":
            cmd.extend(["-b", bg_arg])
        cmd.append(str(svg_path))
        res = subprocess.run(cmd, capture_output=True, text=True)
        if res.returncode != 0:
            raise RuntimeError(f"rsvg-convert failed:\n{res.stderr}")
        return png_path

    if backend == "cairosvg":
        import cairosvg  # type: ignore

        cairosvg.svg2png(
            bytestring=svg_text.encode("utf-8"),
            write_to=str(png_path),
            scale=scale,
            background_color=None if bg_arg == "transparent" else bg_arg,
        )
        return png_path

    raise ValueError(f"Unsupported backend: {backend}")
