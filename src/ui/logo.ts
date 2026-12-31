const FONT = 'font-family="Barlow, sans-serif" font-weight="900" font-style="italic"'
const INK = '#0b2430', SEA = '#0f4254', SHALLOWS = '#1f7f8f', FOAM = '#bfeaea'
/** The speedboat seen from the side, about 256 × 190, with its keel on y = 176. It floats with the water at about y = 150. */
const SPEEDBOAT = `
  <g stroke="${INK}" stroke-width="7" stroke-linejoin="round" stroke-linecap="round">
    <g transform="rotate(-7 40 160)">
      <path fill="#2f3138" d="M-2 88h34v30H-2z"/><path fill="#8b97a3" d="M8 118h16v52H8z"/>
      <path fill="#fff6e4" d="M62 116V84h46l10 32z"/>
      <path fill="#9fd0d8" d="M118 112l28-40h16l14 40z"/>
      <path fill="#df3b30" d="M22 110h130q66-2 112 8-34 46-92 56H44Q24 150 22 110z"/><path fill="none" stroke="#fff6e4" stroke-width="7" d="M40 132h110q44 0 74-6"/>
    </g>
  </g>`
const GLYPH = `text-anchor="middle" ${FONT} font-size="150" stroke-linejoin="round"`
/** The yellow 2, and the white border that goes behind it in the icon, on the bow, just over the edge of the windscreen. */
const NUMBER = `<text ${GLYPH} fill="#ffbe3d" stroke="${INK}" stroke-width="16" paint-order="stroke">2</text>`
const BORDER = `<text ${GLYPH} fill="#fff" stroke="#fff" stroke-width="50">2</text>`
const END = `<g transform="translate(836 186) rotate(6)">${NUMBER}</g>`
const SWELL = 'q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0'
const SLABS = `
    <path fill="${SEA}" d="M78 66h432l-22 176H52z"/>
    <path fill="${SEA}" d="M52 212h404${SWELL}l-36 286H18z"/>
    <path fill="${SHALLOWS}" d="M28 458q32-24 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0l12-6-6 46H18z"/>`
const BOATS = `<g transform="translate(512 40)">${SPEEDBOAT}</g>${END}`
/** The app icon: square and full-bleed, because iOS and Android round the corners themselves. */
export const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <path fill="${SEA}" d="M0 0h512v512H0z"/>
  <g transform="translate(42 158) scale(1.45)">${SPEEDBOAT}</g>
  <g transform="translate(342 262) scale(1.25)">${BORDER}${NUMBER}</g>
  <path fill="${SHALLOWS}" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0v160H-32z"/>
  <path fill="none" stroke="${FOAM}" stroke-width="10" stroke-linecap="round" d="M-32 372q32-26 64 0t64 0 64 0 64 0 64 0 64 0 64 0 64 0 64 0"/>
</svg>`
export const TAGLINE = 'Make waves.'
/** The title lockup: Tiny Tarmac's sign with the sea for a road. The slabs and TINY TIDE are the same on all three games. */
const lockup = (tagline: string) => `<svg class="logo-art" xmlns="http://www.w3.org/2000/svg" viewBox="-12 -28 960 640" role="img" aria-label="Tiny Tide 2">
  <style>.halo *{fill:#fff!important;stroke:#fff!important;stroke-width:44px!important;stroke-linejoin:round}</style>
  <g transform="rotate(-3 460 290)">
    <g class="halo">${SLABS}${BOATS}<path stroke-linecap="round" d="M772 171h1"/></g>
    ${BOATS}
    ${SLABS}
    <path fill="none" stroke="${FOAM}" stroke-width="8" stroke-linecap="round" d="M520 212q32 24 64 0t64 0 64 0 64 0 64 0 54 4"/>
    <g ${FONT}>
      <text x="92" y="190" font-size="156" fill="#ffbe3d" textLength="372" lengthAdjust="spacingAndGlyphs">TINY</text>
      <text x="60" y="438" font-size="280" fill="#fff" textLength="800" lengthAdjust="spacingAndGlyphs">TIDE</text>
    </g>
    ${tagline}
  </g></svg>`
/** The tagline, and again with a narrower outline: the wide one alone leaves see-through specks inside letters like o. */
const outlined = (text: string) => text + text.replace('stroke-width="14"', 'stroke-width="7"')
export const LOGO = lockup(outlined(`<text x="460" y="566" text-anchor="middle" ${FONT} font-size="45" fill="#fff" stroke="${INK}" stroke-width="14" stroke-linejoin="round" paint-order="stroke">${TAGLINE}</text>`))
/** Without its tagline, for games.trovster.com. */
export const LETTERING = lockup('')
