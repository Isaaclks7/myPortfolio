"use client"
import { useState, useEffect, useRef, useCallback } from "react"
import Image from "next/image"
import ZoomableImage from "./zoomableImage"

export default function PhotoViewer({ photos, captions, aspectRatio = 1, imagePositions = [], aspectRatios = [], videoPlayer = false }) {
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loadedIndices, setLoadedIndices] = useState(new Set([0]))
  const [videoVisible, setVideoVisible] = useState(false)
  const [isTransitioning, setIsTransitioning] = useState(false)
  const [zoomed, setZoomed] = useState(false)
  const [vidPlaying, setVidPlaying] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const videoRef = useRef(null)
  const lightboxRef = useRef(null)
  const mediaRef = useRef(null)
  const touchStartX = useRef(null)
  const touchStartY = useRef(null)

  // Calculate numeric aspect ratio
  const parseAspectRatio = (ar) => {
    if (typeof ar === 'number') return ar
    if (typeof ar === 'string') {
      if (ar.includes('/')) {
        const [a, b] = ar.split('/').map(x => parseFloat(x))
        return a / b
      }
      return parseFloat(ar)
    }
    return 1
  }
  const numericAspectRatio = parseAspectRatio(aspectRatios?.[currentIndex] ?? aspectRatio)

  const preloadMedia = useCallback((idx) => {
    setLoadedIndices(prev => {
      if (prev.has(idx)) return prev
      return new Set(prev).add(idx)
    })
  }, [])

  const navigate = useCallback((dir) => {
    if (isTransitioning) return
    setIsTransitioning(true)
    setTimeout(() => {
      setCurrentIndex(i => {
        const newIdx = dir === "next"
          ? (i === photos.length - 1 ? 0 : i + 1)
          : (i === 0 ? photos.length - 1 : i - 1)
        preloadMedia(newIdx)
        return newIdx
      })
      setIsTransitioning(false)
    }, 200)
  }, [isTransitioning, photos.length, preloadMedia])

  const goToIndex = (i) => {
    if (i === currentIndex || isTransitioning) return
    setIsTransitioning(true)
    setTimeout(() => {
      setCurrentIndex(i)
      preloadMedia(i)
      setIsTransitioning(false)
    }, 200)
  }

  useEffect(() => {
    const nextIdx = (currentIndex + 1) % photos.length
    const prevIdx = currentIndex === 0 ? photos.length - 1 : currentIndex - 1
    preloadMedia(nextIdx)
    preloadMedia(prevIdx)
  }, [currentIndex, photos.length, preloadMedia])

  useEffect(() => {
    const isVideo = photos[currentIndex]?.endsWith(".mp4")
    if (!isVideo || !mediaRef.current) return
    const observer = new IntersectionObserver(
      ([entry]) => setVideoVisible(entry.isIntersecting),
      { threshold: 0.1 }
    )
    observer.observe(mediaRef.current)
    return () => observer.disconnect()
  }, [currentIndex, photos])

  useEffect(() => {
    if (!videoPlayer || videoVisible) return
    videoRef.current?.pause()
  }, [videoPlayer, videoVisible])

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    else lightboxRef.current?.requestFullscreen?.()
  }

  const closeZoom = () => {
    if (document.fullscreenElement) document.exitFullscreen?.()
    setZoomed(false)
  }

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === "ArrowLeft") navigate("prev")
      if (e.key === "ArrowRight") navigate("next")
      if (e.key === "Escape") setZoomed(false)
    }
    window.addEventListener("keydown", handleKey)
    return () => window.removeEventListener("keydown", handleKey)
  }, [navigate])

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
  }

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return
    const dx = e.changedTouches[0].clientX - touchStartX.current
    const dy = e.changedTouches[0].clientY - touchStartY.current
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 40) {
      navigate(dx < 0 ? "next" : "prev")
    }
    touchStartX.current = null
    touchStartY.current = null
  }

  if (!photos || photos.length === 0) return null

  const isVideo = photos[currentIndex]?.endsWith(".mp4")
  const isLoaded = loadedIndices.has(currentIndex)
  const isPlayer = isVideo && videoPlayer
  const canFullscreen = typeof document !== "undefined" && document.fullscreenEnabled

  const mediaStyle = {
    width: "100%",
    height: "100%",
    objectFit: numericAspectRatio > 1.5 || isPlayer ? "contain" : "cover",
    objectPosition: imagePositions?.[currentIndex] || "center",
    transition: "opacity 0.25s cubic-bezier(0.22,1,0.36,1)",
    opacity: isTransitioning ? 0 : 1,
    background: isPlayer ? "black" : numericAspectRatio > 1.5 ? "white" : undefined,
    cursor: isPlayer ? "default" : "zoom-in",
  }

  return (
    <>
      <style>{`
        .pv-root {
          display: flex;
          flex-direction: column;
          gap: 1.2rem;
          padding: 1.5rem 0;
          user-select: none;
        }

        .pv-stage-wrapper {
          position: relative;
          width: 100%;
          max-width: ${numericAspectRatio > 1.5 ? 'min(900px, 90vw)' : 'min(450px, 90vw)'};
          margin: 0 auto;
        }
        .pv-lightbox {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0, 0, 0, 0.8);
          z-index: 9999;
          padding: 1rem;
        }
        .pv-lightbox-content {
          position: relative;
          width: min(90vw, 900px);
          max-height: 90vh;
          border-radius: 18px;
          overflow: hidden;
          background: black;
          box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35);
        }
        .pv-lightbox-close {
          position: absolute;
          top: 12px;
          right: 12px;
          width: 36px;
          height: 36px;
          border: none;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.7);
          color: white;
          font-size: 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 1;
        }

        .pv-stage {
          position: relative;
          width: 100%;
          aspect-ratio: ${numericAspectRatio};
          border-radius: 12px;
          overflow: hidden;
          background: var(--surface);
          border: 1px solid var(--border);
          box-shadow: 0 8px 32px rgba(0, 0, 0, 0.1);
          cursor: ${!isVideo ? 'zoom-in' : photos.length > 1 ? 'pointer' : 'default'};
          transition: box-shadow 0.3s ease;
        }
        .pv-stage.zoomable:hover {
          box-shadow: 0 12px 48px rgba(0, 0, 0, 0.15);
        }
        .pv-lightbox {
          position: fixed;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          background: rgba(0, 0, 0, 0.8);
          z-index: 9999;
          padding: 1rem;
        }
        .pv-lightbox-content {
          position: relative;
          width: min(90vw, 900px);
          max-height: 90vh;
          border-radius: 18px;
          overflow: hidden;
          background: black;
          box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35);
        }
        .pv-lightbox-close {
          position: absolute;
          top: 12px;
          right: 12px;
          width: 36px;
          height: 36px;
          border: none;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.7);
          color: white;
          font-size: 1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 1;
        }

        .pv-stage:hover {
          box-shadow: 0 12px 48px rgba(0, 0, 0, 0.15);
        }

        .pv-skeleton {
          position: absolute;
          inset: 0;
          background: linear-gradient(
            90deg,
            var(--border) 0%,
            var(--surface) 50%,
            var(--border) 100%
          );
          background-size: 200% 100%;
          animation: pv-shimmer 2s infinite ease-in-out;
          z-index: 2;
        }

        @keyframes pv-shimmer {
          0%   { background-position: 200% 0 }
          100% { background-position: -200% 0 }
        }

        .pv-controls {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 1rem;
        }
        .pv-nav {
          width: 40px;
          height: 40px;
          border-radius: 8px;
          border: 1px solid var(--border);
          background: var(--surface);
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          color: var(--muted);
          transition: all 0.25s cubic-bezier(0.22,1,0.36,1);
          flex-shrink: 0;
          padding: 0;
        }
        .pv-nav:hover {
          background: var(--text);
          color: var(--bg);
          border-color: var(--text);
          transform: scale(1.08);
        }
        .pv-nav:active {
          transform: scale(0.96);
        }
        .pv-nav svg {
          width: 14px;
          height: 14px;
          stroke-width: 2;
        }

        .pv-counter {
          font-family: 'IBM Plex Mono', monospace;
          font-size: 0.75rem;
          letter-spacing: 0.12em;
          color: var(--muted);
          padding: 0.4rem 0.8rem;
          border: 1px solid var(--border);
          border-radius: 6px;
          background: var(--surface);
          transition: all 0.2s ease;
        }
        .pv-counter:hover {
          background: var(--text);
          color: var(--bg);
        }

        .pv-caption {
          font-family: 'IBM Plex Sans', sans-serif;
          font-size: 0.85rem;
          font-weight: 300;
          color: var(--text);
          text-align: center;
          letter-spacing: 0.02em;
          line-height: 1.6;
          max-width: ${numericAspectRatio > 1.5 ? '900px' : '450px'};
          margin: 0 auto;
          padding: 0.5rem 0;
        }

        .pv-thumbs {
          display: flex;
          gap: 8px;
          align-items: center;
          justify-content: center;
          max-width: ${numericAspectRatio > 1.5 ? '900px' : '450px'};
          flex-wrap: wrap;
          margin: 0 auto;
          padding: 0 1rem;
        }

        .pv-thumb {
          width: 56px;
          height: 56px;
          border-radius: 8px;
          overflow: hidden;
          cursor: pointer;
          border: 2px solid transparent;
          transition: all 0.25s cubic-bezier(0.22,1,0.36,1);
          background: var(--surface);
          flex-shrink: 0;
          position: relative;
          opacity: 0.5;
        }
        .pv-thumb.active {
          border-color: var(--text);
          opacity: 1;
          transform: scale(1.1);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
        }
        .pv-thumb:hover:not(.active) {
          opacity: 0.75;
          transform: scale(1.05);
        }

        .pv-dots {
          display: flex;
          gap: 6px;
          align-items: center;
          justify-content: center;
          flex-wrap: wrap;
          margin: 0 auto;
        }
        .pv-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: var(--border);
          cursor: pointer;
          transition: all 0.3s cubic-bezier(0.22,1,0.36,1);
          border: none;
          padding: 0;
        }
        .pv-dot:hover:not(.active) {
          background: var(--muted);
          transform: scale(1.4);
        }
        .pv-dot.active {
          background: var(--text);
          width: 20px;
          border-radius: 3px;
          transform: scale(1);
        }

        .pv-play {
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 64px;
          height: 64px;
          padding: 0;
          border: none;
          background: none;
          cursor: pointer;
          z-index: 3;
          opacity: 0.9;
          transition: opacity 0.2s ease, transform 0.2s ease;
        }
        .pv-play:hover { opacity: 1; transform: translate(-50%, -50%) scale(1.08); }
        .pv-play svg { width: 100%; height: 100%; display: block; }

        .pv-lightbox-fs {
          position: absolute;
          top: 12px;
          right: 56px;
          width: 36px;
          height: 36px;
          border: none;
          border-radius: 50%;
          background: rgba(0, 0, 0, 0.7);
          color: white;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          z-index: 1;
        }
        .pv-lightbox-fs svg { width: 16px; height: 16px; stroke: currentColor; fill: none; stroke-width: 2; }
        .pv-lightbox-media { position: relative; width: 100%; height: 85vh; background: black; }
        .pv-lightbox:fullscreen { padding: 0; background: black; }
        .pv-lightbox:fullscreen .pv-lightbox-content { width: 100vw; max-height: 100vh; border-radius: 0; }
        .pv-lightbox:fullscreen .pv-lightbox-media { height: 100vh; }

        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }

        @media (max-width: 768px) {
          .pv-stage-wrapper {
            max-width: 100%;
            padding: 0 0.5rem;
          }
          .pv-stage {
            border-radius: 8px;
          }
          .pv-thumb {
            width: 48px;
            height: 48px;
            min-width: 48px;
          }
          .pv-controls {
            flex-wrap: nowrap;
            justify-content: center;
            gap: 0.75rem;
          }
          .pv-nav {
            width: 44px;
            height: 44px;
          }
          .pv-counter {
            font-size: 0.7rem;
            padding: 0.35rem 0.7rem;
          }
          .pv-thumbs {
            padding: 0 0.5rem;
            gap: 6px;
          }
          .pv-caption {
            font-size: 0.8rem;
            padding: 0.5rem 1rem;
          }
        }

        @media (max-width: 480px) {
          .pv-root {
            gap: 1rem;
            padding: 1rem 0;
          }
          .pv-stage-wrapper {
            padding: 0 0.25rem;
          }
          .pv-controls {
            gap: 0.5rem;
            padding: 0 0.5rem;
          }
          .pv-nav {
            width: 40px;
            height: 40px;
          }
          .pv-nav svg {
            width: 12px;
            height: 12px;
          }
          .pv-thumb {
            width: 44px;
            height: 44px;
            min-width: 44px;
          }
        }
      `}</style>


      <div className="pv-root">
        <div 
          className="pv-stage-wrapper"
          style={{
            maxWidth: numericAspectRatio > 1.5 ? 'min(900px, 90vw)' : 'min(450px, 90vw)'
          }}
        >
          <div
            className="pv-stage zoomable"
            ref={mediaRef}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onClick={() => { if (!isPlayer) setZoomed(true) }}
            style={{
              aspectRatio: numericAspectRatio,
              cursor: isPlayer ? "default" : undefined
            }}
          >
            {!isLoaded && <div className="pv-skeleton" />}
            <div style={{ width: "100%", height: "100%", overflow: "hidden", background: isPlayer ? "black" : numericAspectRatio > 1.5 ? "white" : "transparent" }}>
              {isPlayer ? (
                <>
                  <video
                    key={`player-${currentIndex}`}
                    ref={videoRef}
                    src={isLoaded ? photos[currentIndex] : undefined}
                    poster={photos[currentIndex].replace(/\.mp4$/, ".jpg")}
                    controls
                    playsInline
                    preload="none"
                    onPlay={() => setVidPlaying(true)}
                    onPause={() => setVidPlaying(false)}
                    onEnded={() => setVidPlaying(false)}
                    style={mediaStyle}
                  />
                  {!vidPlaying && (
                    <button
                      type="button"
                      className="pv-play"
                      aria-label="Play video"
                      onClick={() => videoRef.current?.play()}
                    >
                      <svg viewBox="0 0 64 64" aria-hidden="true">
                        <circle cx="32" cy="32" r="32" fill="rgba(0,0,0,0.65)" />
                        <path d="M26 20v24l20-12z" fill="#fff" />
                      </svg>
                    </button>
                  )}
                </>
              ) : isVideo ? (
                <video
                  key={`video-${currentIndex}`}
                  src={isLoaded ? photos[currentIndex] : undefined}
                  autoPlay
                  muted
                  loop
                  playsInline
                  preload="metadata"
                  style={mediaStyle}
                />
              ) : (
                isLoaded && (
                  <Image
                    key={`img-${currentIndex}`}
                    src={photos[currentIndex]}
                    alt={captions?.[currentIndex] || `Photo ${currentIndex + 1}`}
                    fill
                    sizes={numericAspectRatio > 1.5 ? "(max-width: 768px) 100vw, 900px" : "(max-width: 768px) 100vw, 450px"}
                    quality={90}
                    priority={currentIndex === 0}
                    style={mediaStyle}
                  />
                )
              )}
            </div>
          </div>
        </div>

        {photos.length > 1 && (
          <div className="pv-controls">
            <button
              className="pv-nav"
              onClick={() => navigate("prev")}
              aria-label="Previous"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </button>

            <div className="pv-counter">{currentIndex + 1} / {photos.length}</div>

            <button
              className="pv-nav"
              onClick={() => navigate("next")}
              aria-label="Next"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor">
                <polyline points="9 18 15 12 9 6" />
              </svg>
            </button>
          </div>
        )}

        {zoomed && (
          <div className="pv-lightbox" ref={lightboxRef} onClick={closeZoom}>
            <div className="pv-lightbox-content" onClick={(e) => e.stopPropagation()}>
              {canFullscreen && (
                <button
                  type="button"
                  className="pv-lightbox-fs"
                  onClick={toggleFullscreen}
                  aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
                >
                  <svg viewBox="0 0 24 24">
                    {isFullscreen
                      ? <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />
                      : <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />}
                  </svg>
                </button>
              )}
              <button
                type="button"
                className="pv-lightbox-close"
                onClick={closeZoom}
                aria-label="Close zoom"
              >
                ×
              </button>
              <div className="pv-lightbox-media">
                {isVideo ? (
                  <video
                    src={photos[currentIndex]}
                    controls
                    autoPlay
                    muted={false}
                    playsInline
                    style={{ width: '100%', height: '100%', objectFit: 'contain', background: 'black' }}
                  />
                ) : (
                  <ZoomableImage
                    key={photos[currentIndex]}
                    src={photos[currentIndex]}
                    alt={captions?.[currentIndex] || `Photo ${currentIndex + 1}`}
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {captions?.[currentIndex] && (
          <p className="pv-caption">{captions[currentIndex]}</p>
        )}

        {photos.length > 1 && photos.length <= 8 && (
          <div className="pv-thumbs">
            {photos.map((src, i) => (
              <div
                key={i}
                className={`pv-thumb${i === currentIndex ? " active" : ""}`}
                onClick={() => goToIndex(i)}
                role="button"
                tabIndex={0}
                aria-label={`Go to photo ${i + 1}`}
                onKeyDown={e => e.key === "Enter" && goToIndex(i)}
              >
                {src.endsWith(".mp4") ? (
                  <video
                    src={src}
                    muted
                    playsInline
                    preload="metadata"
                    style={{ width: "100%", height: "100%", objectFit: "cover" }}
                  />
                ) : (
                  <Image
                    src={src}
                    alt={`Thumb ${i + 1}`}
                    fill
                    sizes="56px"
                    style={{ objectFit: "cover" }}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {photos.length > 8 && (
          <div className="pv-dots">
            {photos.map((_, i) => (
              <button
                key={i}
                className={`pv-dot${i === currentIndex ? " active" : ""}`}
                onClick={() => goToIndex(i)}
                aria-label={`Go to photo ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </>
  )
}
