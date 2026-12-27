const face = `M0 0 H86 V32 H38 V59 H77 V90 H38 V148 H0Z
 M104 0 H157 L181 148 H143 L140 122 H112 L108 148 H71Z M128 30 L117 91 H136Z
 M204 0 H254 L274 18 V55 H237 V36 L233 32 H224 L219 37 V111 L224 116 H233 L237 112 V92 H274 V130 L254 148 H203 L182 128 V21Z
 M282 0 H365 V32 H320 V57 H360 V88 H320 V116 H366 V148 H282Z`
const off = `M443 0 H495 L515 20 V128 L495 148 H443 L422 128 V20Z M465 32 L460 37 V111 L465 116 H472 L477 111 V37 L472 32Z
 M524 0 H607 V32 H562 V59 H600 V90 H562 V148 H524Z
 M615 0 H698 V32 H653 V59 H691 V90 H653 V148 H615Z`

export function Logo() {
  return <h1 className="game-logo" aria-label="Face-Off: The Ultimate Escape">
    <svg viewBox="0 0 772 268" fill="none" aria-hidden="true">
      <defs>
        <path id="face" fillRule="evenodd" d={face} />
        <path id="off" fillRule="evenodd" d={off} />
        <path id="dash" d="M374 59 H414 V91 H374Z" />
        <g id="type"><use href="#face"/><use href="#dash"/><use href="#off"/></g>
        <linearGradient id="frost" x2="0" y2="1">
          <stop stopColor="white"/><stop offset=".46" stopColor="white"/><stop offset=".55" stopColor="#d8e9ff"/><stop offset=".88" stopColor="#f0f5ff"/><stop offset="1" stopColor="#c8d6ff"/>
        </linearGradient>
        <linearGradient id="saffron" x2=".04" y2="1">
          <stop stopColor="#fffa9b"/><stop offset=".05" stopColor="#ffe937"/><stop offset=".51" stopColor="#ffcf05"/><stop offset=".85" stopColor="#ffaf00"/><stop offset="1" stopColor="#ff8703"/>
        </linearGradient>
        <linearGradient id="edge" x2="0" y2="1"><stop stopColor="#a7cdff"/><stop offset="1" stopColor="#263f95"/></linearGradient>
        <linearGradient id="amber-edge" x2="0" y2="1"><stop stopColor="#ffa900"/><stop offset="1" stopColor="#c94100"/></linearGradient>
        <path id="streak" d="M-42 6 L14 4 V12Z M-58 61 L19 61 V69Z M-17 139 L18 136 V141Z"/>
        <path id="glint" d="M-36 0 L-4 -2 L0 -15 L3 -2 L32 0 L3 2 L0 15 L-3 2Z"/>
      </defs>
      <g transform="translate(56 52) skewY(-3.35) skewX(-12)" strokeLinejoin="round">
        <use href="#type" y="11" fill="#0a1034" stroke="#0a1034" strokeWidth="19"/>
        <use href="#type" y="4" fill="#050a25" stroke="#050a25" strokeWidth="15"/>
        <use href="#face" y="10" fill="url(#edge)"/>
        <use href="#face" y="6" fill="url(#edge)"/>
        <use href="#face" y="3" fill="#9aafe6"/>
        <use href="#face" fill="url(#frost)" stroke="white" strokeWidth="1.2"/>
        <use href="#streak" fill="white" />
        <use href="#dash" y="8" fill="#7a90cb"/>
        <use href="#dash" fill="url(#frost)"/>
        <use href="#off" y="10" fill="url(#amber-edge)" />
        <use href="#off" y="5" fill="url(#amber-edge)" />
        <use href="#off" y="2" fill="#ff7200" />
        <use href="#off" fill="url(#saffron)" stroke="#ffcf25" strokeWidth="1.05"/>
        <path fill="#ffffb6" d="M444 0 L494 0 L489 4 H441Z M524 0 H607 L605 4 H524Z M615 0 H698 V3 L615 6Z"/>
        <path fill="#ffcc0a" d="M653 25 L726 23 L654 30Z M652 69 L712 70 L653 75Z"/>
        <path fill="#050b26" d="M0 98 L26 96 L0 102Z M181 116 L200 114 L180 119Z M357 19 L370 15 V20Z M524 87 L546 85 L524 90Z M68 145 L94 141 L70 147Z M510 110 L482 109 L520 107Z"/>
      </g>
      <g transform="translate(24 228) skewY(-3.35) skewX(-12)" fill="#ffcf16">
        <path d="M-5 14 L82 5 L75 20Z M88 5 H98 L89 21 H79Z M105 5 H111 L102 21 H96Z"/>
        <path d="M709 10 L630 21 L638 5Z M624 5 H634 L625 21 H615Z M612 5 H618 L609 21 H603Z"/>
        <text x="358" y="27" textAnchor="middle" fontFamily="Barlow, sans-serif" fontWeight="900" fontSize="38.5" letterSpacing="4.5" textLength="473" lengthAdjust="spacingAndGlyphs" stroke="#050923" strokeWidth="8" paintOrder="stroke" fill="white">THE ULTIMATE ESCAPE</text>
      </g>
      <g className="logo-glint" fill="white"><use href="#glint" x="277" y="39"/></g>
      <g className="logo-glint late" fill="#fffa9f"><use href="#glint" x="676" y="16"/></g>
    </svg>
  </h1>
}

export function TrophyIcon() {
  return <svg aria-hidden="true" viewBox="0 0 64 64" className="trophy">
    <defs>
      <linearGradient id="goldCup"><stop stopColor="#ff9c05"/><stop offset=".22" stopColor="#ffeb68"/><stop offset=".5" stopColor="#ffc125"/><stop offset=".87" stopColor="#ff9500"/><stop offset="1" stopColor="#ffba08"/></linearGradient>
      <linearGradient id="orangeCup" x2="0" y2="1"><stop stopColor="#ffcf18"/><stop offset="1" stopColor="#db5802"/></linearGradient>
    </defs>
    <path d="M16 12H4Q4 31 23 32M48 12H60Q60 31 41 32" fill="none" stroke="#ec7d07" strokeWidth="5.5"/>
    <path d="M16 11H4Q4 27 23 31M48 11H60Q60 27 41 31" fill="none" stroke="#ffda39" strokeWidth="3" strokeLinejoin="round"/>
    <path fill="url(#orangeCup)" d="M29 34H35Q35 49 44 49V54H20V49Q29 49 29 34Z"/>
    <path fill="url(#goldCup)" d="M13 7H51C51 30 43 40 32 40C21 40 13 30 13 7Z"/>
    <path fill="#f47704" d="M15 21Q23 45 43 32Q32 49 20 33Z"/>
    <rect x="11" y="4" width="42" height="6" rx="3" fill="#ffcd14"/>
    <path d="M14 5H48M18 13Q18 20 21 25" fill="none" stroke="#fff798" strokeWidth="2.5" strokeLinecap="round"/>
    <path d="M32 13L35 19 42 20 37 25 38 32 32 28 26 32 27 25 22 20 29 19Z" fill="#ed7a02" stroke="#ffdf45"/>
    <rect x="18" y="49" width="28" height="10" rx="2" fill="url(#goldCup)"/>
    <path d="M19 51H45" stroke="#fff589" strokeWidth="2"/>
    <rect x="15" y="56" width="34" height="5" rx="2" fill="url(#orangeCup)"/>
  </svg>
}