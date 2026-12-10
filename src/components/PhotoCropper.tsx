import { useEffect, useRef, useState } from 'react'
import { PhonePortal, Btn } from './ui'
import { Icon } from './Icon'

const FRAME = 280 // on-screen crop circle, px
const OUT = 400 // saved photo size, px

/**
 * Drag to move, pinch or use the slider to zoom. Saves a square JPEG of what's inside the circle.
 * Pass the picked file; onDone gets a data URL, or null if cancelled.
 */
export function PhotoCropper({ file, onDone }: { file: File; onDone: (dataUrl: string | null) => void }) {
  const [img, setImg] = useState<HTMLImageElement | null>(null)
  const [err, setErr] = useState(false)
  const [zoom, setZoom] = useState(1) // 1 = image just covers the circle
  const [pos, setPos] = useState({ x: 0, y: 0 }) // image centre offset from frame centre, px
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; zoom: number } | null>(null)

  useEffect(() => {
    let live = true
    setErr(false)
    // read as a data URL so the <img> and the canvas never depend on a revoked blob URL
    const reader = new FileReader()
    reader.onload = () => {
      const im = new Image()
      im.onload = () => live && setImg(im)
      im.onerror = () => live && setErr(true)
      im.src = String(reader.result)
    }
    reader.onerror = () => live && setErr(true)
    reader.readAsDataURL(file)
    return () => {
      live = false
    }
  }, [file])

  const base = img ? FRAME / Math.min(img.width, img.height) : 1 // scale where the short side fills the circle
  const scale = base * zoom
  const w = img ? img.width * scale : FRAME
  const h = img ? img.height * scale : FRAME
  // keep the circle fully covered
  const clamp = (p: { x: number; y: number }, ww = w, hh = h) => ({
    x: Math.max(-(ww - FRAME) / 2, Math.min((ww - FRAME) / 2, p.x)),
    y: Math.max(-(hh - FRAME) / 2, Math.min((hh - FRAME) / 2, p.y)),
  })
  const setZoomTo = (z: number) => {
    const nz = Math.max(1, Math.min(4, z))
    setZoom(nz)
    if (img) setPos((p) => clamp({ x: (p.x * nz) / zoom, y: (p.y * nz) / zoom }, img.width * base * nz, img.height * base * nz))
  }

  const onDown = (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }
    }
  }
  const onMove = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      setZoomTo((pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.current.dist)
      return
    }
    setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }))
  }
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
  }

  const save = () => {
    if (!img) return
    const c = document.createElement('canvas')
    c.width = c.height = OUT
    const ctx = c.getContext('2d')!
    // top-left of the circle, in image pixels
    const sx = (w / 2 - pos.x - FRAME / 2) / scale
    const sy = (h / 2 - pos.y - FRAME / 2) / scale
    const sw = FRAME / scale
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(img, sx, sy, sw, sw, 0, 0, OUT, OUT)
    onDone(c.toDataURL('image/jpeg', 0.88))
  }

  return (
    <PhonePortal>
      <div className="absolute inset-0 z-[80] bg-black flex flex-col animate-fadein" role="dialog" aria-label="Adjust photo">
        <div className="flex items-center justify-between px-4 pt-[max(env(safe-area-inset-top),14px)] pb-3">
          <button onClick={() => onDone(null)} className="h-11 px-3 text-sm font-semibold text-zinc-300 cursor-pointer">Cancel</button>
          <div className="font-black italic uppercase">Adjust photo</div>
          <button onClick={save} disabled={!img} className="h-11 px-3 text-sm font-black text-accent cursor-pointer disabled:opacity-40">Done</button>
        </div>

        <div className="flex-1 grid place-items-center">
          {err ? (
            <div className="text-sm text-mute px-8 text-center">Couldn't open that photo. Try a different one.</div>
          ) : (
            <div
              className="relative overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing"
              style={{ width: FRAME + 60, height: FRAME + 60 }}
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onWheel={(e) => setZoomTo(zoom * (e.deltaY < 0 ? 1.08 : 0.92))}
            >
              {img && (
                <img
                  src={img.src}
                  alt=""
                  draggable={false}
                  className="absolute max-w-none pointer-events-none"
                  style={{ width: w, height: h, left: (FRAME + 60) / 2 - w / 2 + pos.x, top: (FRAME + 60) / 2 - h / 2 + pos.y }}
                />
              )}
              {/* dim outside the circle */}
              <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(circle at center, transparent ${FRAME / 2}px, rgba(0,0,0,.62) ${FRAME / 2 + 1}px)` }} />
              <div className="absolute pointer-events-none rounded-full border-2 border-white/80" style={{ width: FRAME, height: FRAME, left: 30, top: 30 }} />
            </div>
          )}
        </div>

        <div className="px-8 pb-[max(env(safe-area-inset-bottom),24px)] pt-4 space-y-4">
          <div className="flex items-center gap-3">
            <Icon name="minus" size={16} className="text-zinc-500" />
            <input type="range" min={1} max={4} step={0.01} value={zoom} onChange={(e) => setZoomTo(Number(e.target.value))} aria-label="Zoom" className="flex-1 accent-[#4da3ff]" />
            <Icon name="plus" size={16} className="text-zinc-500" />
          </div>
          <div className="text-center text-xs text-mute">Drag to move. Pinch or slide to zoom.</div>
          <Btn size="lg" className="w-full" disabled={!img} onClick={save}>Use photo</Btn>
        </div>
      </div>
    </PhonePortal>
  )
}
