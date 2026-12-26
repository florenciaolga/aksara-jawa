import { useEffect, useRef } from 'react'

const LEAF_COLORS = ['#b4532a', '#c8952b', '#8a4a22', '#d9773f', '#e8c25a']

// Kunang-kunang emas + daun berguguran di canvas. Menghindar dari kursor.
export default function Particles() {
  const ref = useRef(null)

  useEffect(() => {
    const cv = ref.current
    const ctx = cv.getContext('2d')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let w = 0
    let h = 0
    let raf = 0
    const mouse = { x: -999, y: -999 }

    // sprite cahaya kunang-kunang digambar sekali
    const glow = document.createElement('canvas')
    glow.width = glow.height = 64
    const g = glow.getContext('2d')
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    grad.addColorStop(0, 'rgba(255,236,160,1)')
    grad.addColorStop(0.25, 'rgba(240,190,70,0.55)')
    grad.addColorStop(1, 'rgba(240,190,70,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, 64, 64)

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = window.innerWidth
      h = window.innerHeight
      cv.width = w * dpr
      cv.height = h * dpr
      cv.style.width = w + 'px'
      cv.style.height = h + 'px'
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()

    const R = Math.random
    const flies = Array.from({ length: 46 }, () => ({
      x: R() * w, y: h * (0.25 + R() * 0.75), ph: R() * 6.28, sp: 0.4 + R() * 0.9,
      size: 10 + R() * 22, vx: 0, vy: 0,
    }))
    const leaves = Array.from({ length: 18 }, () => ({
      x: R() * w, y: R() * h, s: 5 + R() * 8, rot: R() * 6.28, vr: (R() - 0.5) * 0.02,
      vy: 0.25 + R() * 0.55, ph: R() * 6.28, c: LEAF_COLORS[Math.floor(R() * LEAF_COLORS.length)],
    }))

    const draw = (t) => {
      ctx.clearRect(0, 0, w, h)
      if (!document.hidden) {
        for (const l of leaves) {
          if (!reduce) {
            l.y += l.vy
            l.x += Math.sin(t * 0.0006 + l.ph) * 0.7 + 0.25
            l.rot += l.vr + Math.sin(t * 0.001 + l.ph) * 0.01
            const dx = l.x - mouse.x
            const dy = l.y - mouse.y
            if (dx * dx + dy * dy < 14000) { l.x += dx * 0.02; l.y += dy * 0.02 }
            if (l.y > h + 20) { l.y = -20; l.x = R() * w }
            if (l.x > w + 20) l.x = -20
          }
          ctx.save()
          ctx.translate(l.x, l.y)
          ctx.rotate(l.rot)
          ctx.scale(Math.cos(t * 0.0013 + l.ph) * 0.5 + 0.7, 1)
          ctx.globalAlpha = 0.6
          ctx.fillStyle = l.c
          ctx.beginPath()
          ctx.moveTo(0, -l.s)
          ctx.quadraticCurveTo(l.s * 0.75, 0, 0, l.s)
          ctx.quadraticCurveTo(-l.s * 0.75, 0, 0, -l.s)
          ctx.fill()
          ctx.strokeStyle = 'rgba(255,240,200,0.5)'
          ctx.lineWidth = 0.6
          ctx.beginPath()
          ctx.moveTo(0, -l.s)
          ctx.lineTo(0, l.s)
          ctx.stroke()
          ctx.restore()
        }
        for (const p of flies) {
          if (!reduce) {
            p.vx += Math.cos(t * 0.0004 * p.sp + p.ph) * 0.012
            p.vy += Math.sin(t * 0.0005 * p.sp + p.ph * 2) * 0.012
            const dx = p.x - mouse.x
            const dy = p.y - mouse.y
            const d2 = dx * dx + dy * dy
            if (d2 < 19000) { p.vx += (dx / (d2 + 80)) * 1.4; p.vy += (dy / (d2 + 80)) * 1.4 }
            p.vx *= 0.97
            p.vy *= 0.97
            p.x += p.vx
            p.y += p.vy
            if (p.x < -20) p.x = w + 20
            if (p.x > w + 20) p.x = -20
            if (p.y < h * 0.12) p.vy += 0.03
            if (p.y > h + 10) p.vy -= 0.05
          }
          ctx.globalAlpha = 0.25 + 0.75 * Math.pow(Math.sin(t * 0.002 * p.sp + p.ph) * 0.5 + 0.5, 2)
          ctx.drawImage(glow, p.x - p.size / 2, p.y - p.size / 2, p.size, p.size)
        }
        ctx.globalAlpha = 1
      }
      if (!reduce) raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)

    const onMove = (e) => { mouse.x = e.clientX; mouse.y = e.clientY }
    window.addEventListener('resize', resize)
    window.addEventListener('pointermove', onMove)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', resize)
      window.removeEventListener('pointermove', onMove)
    }
  }, [])

  return <canvas ref={ref} className="particles" aria-hidden="true" />
}