// Pola kawung (empat elips), dipakai sebagai isi bukit & Gunungan.
export default function KawungDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
      <defs>
        <pattern id="kawung" width="36" height="36" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="#f3d98b" strokeOpacity="0.55" strokeWidth="1">
            <ellipse cx="18" cy="9" rx="4.5" ry="9" />
            <ellipse cx="18" cy="27" rx="4.5" ry="9" />
            <ellipse cx="9" cy="18" rx="9" ry="4.5" />
            <ellipse cx="27" cy="18" rx="9" ry="4.5" />
          </g>
          <circle cx="18" cy="18" r="1.4" fill="#f3d98b" fillOpacity="0.6" />
        </pattern>
      </defs>
    </svg>
  )
}