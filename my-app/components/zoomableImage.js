"use client"
import { useState, useRef, useEffect, useCallback } from "react"

const MIN_SCALE = 1
const MAX_SCALE = 6

// Full-resolution image with wheel / pinch / double-click zoom and drag-to-pan.
export default function ZoomableImage({ src, alt }) {
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 })
  const [dragging, setDragging] = useState(false)
  const boxRef = useRef(null)
  const pointers = useRef(new Map())
  const pinch = useRef(null)

  // Keep the image from being dragged out of the frame
  const clamp = useCallback((scale, x, y) => {
    const box = boxRef.current
    if (!box || scale <= 1) return { scale, x: 0, y: 0 }
    const maxX = (box.clientWidth * (scale - 1)) / 2
    const maxY = (box.clientHeight * (scale - 1)) / 2
    return {
      scale,
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    }
  }, [])

  // Zoom to `next`, keeping the point (px, py) — relative to the frame centre — fixed
  const zoomAt = useCallback((next, px = 0, py = 0) => {
    setView(v => {
      const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, next))
      const k = scale / v.scale
      return clamp(scale, px - (px - v.x) * k, py - (py - v.y) * k)
    })
  }, [clamp])

  const centreOffset = (clientX, clientY) => {
    const r = boxRef.current.getBoundingClientRect()
    return [clientX - (r.left + r.width / 2), clientY - (r.top + r.height / 2)]
  }

  // Wheel must be non-passive to stop the page scrolling underneath
  useEffect(() => {
    const box = boxRef.current
    if (!box) return
    const onWheel = (e) => {
      e.preventDefault()
      const [px, py] = centreOffset(e.clientX, e.clientY)
      setView(v => {
        const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * Math.exp(-e.deltaY * 0.0015)))
        const k = scale / v.scale
        return clamp(scale, px - (px - v.x) * k, py - (py - v.y) * k)
      })
    }
    box.addEventListener("wheel", onWheel, { passive: false })
    return () => box.removeEventListener("wheel", onWheel)
  }, [clamp])

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y) }
    }
    setDragging(true)
  }

  const onPointerMove = (e) => {
    const prev = pointers.current.get(e.pointerId)
    if (!prev) return
    const cur = { x: e.clientX, y: e.clientY }
    pointers.current.set(e.pointerId, cur)

    if (pointers.current.size === 2 && pinch.current) {
      const [a, b] = [...pointers.current.values()]
      const dist = Math.hypot(a.x - b.x, a.y - b.y)
      const [px, py] = centreOffset((a.x + b.x) / 2, (a.y + b.y) / 2)
      const ratio = dist / pinch.current.dist
      pinch.current.dist = dist
      setView(v => {
        const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * ratio))
        const k = scale / v.scale
        return clamp(scale, px - (px - v.x) * k, py - (py - v.y) * k)
      })
    } else if (pointers.current.size === 1) {
      const dx = cur.x - prev.x
      const dy = cur.y - prev.y
      setView(v => clamp(v.scale, v.x + dx, v.y + dy))
    }
  }

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size < 2) pinch.current = null
    if (pointers.current.size === 0) setDragging(false)
  }

  const onDoubleClick = (e) => {
    const [px, py] = centreOffset(e.clientX, e.clientY)
    if (view.scale > 1) setView({ scale: 1, x: 0, y: 0 })
    else zoomAt(2.5, px, py)
  }

  const zoomed = view.scale > 1

  return (
    <div
      ref={boxRef}
      className="zi-box"
      style={{ cursor: dragging ? "grabbing" : zoomed ? "grab" : "zoom-in" }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="zi-img"
        style={{
          transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          transition: dragging ? "none" : "transform 0.15s ease-out",
        }}
      />

      <div className="zi-controls" onPointerDown={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}>
        <button type="button" aria-label="Zoom out" onClick={() => zoomAt(view.scale / 1.5)} disabled={view.scale <= MIN_SCALE}>−</button>
        <button type="button" aria-label="Reset zoom" className="zi-level" onClick={() => setView({ scale: 1, x: 0, y: 0 })}>
          {Math.round(view.scale * 100)}%
        </button>
        <button type="button" aria-label="Zoom in" onClick={() => zoomAt(view.scale * 1.5)} disabled={view.scale >= MAX_SCALE}>+</button>
      </div>

      <style>{`
        .zi-box {
          position: absolute;
          inset: 0;
          overflow: hidden;
          touch-action: none;
          user-select: none;
        }
        .zi-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
          transform-origin: center;
          will-change: transform;
        }
        .zi-controls {
          position: absolute;
          bottom: 14px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 4px;
          padding: 4px;
          border-radius: 999px;
          background: rgba(0, 0, 0, 0.7);
          z-index: 2;
        }
        .zi-controls button {
          min-width: 34px;
          height: 34px;
          border: none;
          border-radius: 999px;
          background: transparent;
          color: white;
          font-size: 1.1rem;
          line-height: 1;
          cursor: pointer;
        }
        .zi-controls button:hover:not(:disabled) { background: rgba(255, 255, 255, 0.18); }
        .zi-controls button:disabled { opacity: 0.35; cursor: default; }
        .zi-controls .zi-level {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.7rem;
          letter-spacing: 0.06em;
          padding: 0 8px;
        }
      `}</style>
    </div>
  )
}
