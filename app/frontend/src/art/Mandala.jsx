import { memo } from 'react'

const petal = (r1, r2, w) => {
  const m1 = r1 + (r2 - r1) * 0.35
  const m2 = r1 + (r2 - r1) * 0.75
  return `M0 ${-r1}C${w} ${-m1} ${w} ${-m2} 0 ${-r2}C${-w} ${-m2} ${-w} ${-m1} 0 ${-r1}Z`
}

const ring = (n, d, offset = 0, fill = 0.1) =>
  Array.from({ length: n }, (_, i) => (
    <path key={i} d={d} transform={`rotate(${offset + (i * 360) / n})`} fill="currentColor" fillOpacity={fill} />
  ))

// Mandala bunga bergaya batik. Warna mengikuti `color` CSS dari parent.
function Mandala({ className = '', style, rich = true }) {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className={className}
      style={style}
      fill="none"
      stroke="currentColor"
      strokeWidth="0.7"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle r="98" strokeDasharray="1 3.2" />
      <circle r="93.5" />
      {Array.from({ length: 36 }, (_, i) => (
        <circle key={i} cx="0" cy="-89" r="3.6" transform={`rotate(${i * 10})`} />
      ))}
      {rich && ring(24, petal(58, 82, 7), 0, 0.08)}
      {ring(12, petal(32, 70, 13), 0, 0.12)}
      {rich && ring(12, petal(34, 56, 5), 15, 0.18)}
      {ring(12, petal(16, 40, 7), 15, 0.16)}
      <circle r="17" />
      {ring(8, petal(0, 15, 5), 0, 0.28)}
      <circle r="3" fill="currentColor" />
    </svg>
  )
}

export default memo(Mandala)