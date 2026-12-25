// 구형 iOS Safari(16 미만) 보완
if (!CanvasRenderingContext2D.prototype.roundRect) {
  const roundRect = function (this: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number | number[] = 0) {
    const a = Array.isArray(r) ? r : [r];
    const pick = a.length === 1 ? [a[0], a[0], a[0], a[0]] : a.length === 2 ? [a[0], a[1], a[0], a[1]] : a.length === 3 ? [a[0], a[1], a[2], a[1]] : a;
    const lim = Math.min(Math.abs(w), Math.abs(h)) / 2;
    const [tl, tr, br, bl] = pick.map((v) => Math.max(0, Math.min(v ?? 0, lim))) as [number, number, number, number];
    this.moveTo(x + tl, y);
    this.lineTo(x + w - tr, y); this.arcTo(x + w, y, x + w, y + tr, tr);
    this.lineTo(x + w, y + h - br); this.arcTo(x + w, y + h, x + w - br, y + h, br);
    this.lineTo(x + bl, y + h); this.arcTo(x, y + h, x, y + h - bl, bl);
    this.lineTo(x, y + tl); this.arcTo(x, y, x + tl, y, tl);
    this.closePath();
  };
  CanvasRenderingContext2D.prototype.roundRect = roundRect as typeof CanvasRenderingContext2D.prototype.roundRect;
}
export {};
