// Intro Gunungan hanya tampil sekali per sesi browser, dan dilewati jika user memilih reduced motion.
export function shouldShowIntro() {
  try {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false
    if (sessionStorage.getItem('aksara-intro')) return false
    sessionStorage.setItem('aksara-intro', '1')
  } catch {
    /* storage tidak tersedia: tampilkan saja */
  }
  return true
}