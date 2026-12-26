export function PublicHeroArt() {
  return (
    <svg viewBox="0 0 540 340" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="pubShirt" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="pubTicket" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* Soft ambient circles matching portal sky-blue background */}
      <circle cx="300" cy="175" r="142" fill="#DCEAFF" opacity="0.65" />
      <circle cx="448" cy="112" r="46" fill="#E8F1FF" />

      {/* Left floating chat bubble */}
      <g transform="translate(88 128)">
        <rect width="102" height="60" rx="14" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="1.5" />
        <path d="M18 59l-10 14 22-14Z" fill="#FFFFFF" stroke="#DBEAFE" strokeWidth="1.5" />
        <rect x="0" y="55" width="32" height="6" fill="#FFFFFF" />
        <rect x="16" y="18" width="70" height="8" rx="4" fill="#3B82F6" />
        <rect x="16" y="34" width="48" height="7" rx="3.5" fill="#93C5FD" />
      </g>

      {/* Verified checkmark badge */}
      <g transform="translate(158 34)">
        <circle cx="28" cy="28" r="28" fill="#3B82F6" />
        <circle cx="28" cy="28" r="23" fill="#2563EB" />
        <path
          d="M17 28.5l7.5 7.5 13-14"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>

      {/* Right floating ticket card */}
      <g transform="translate(392 86)">
        <rect width="110" height="74" rx="14" fill="url(#pubTicket)" />
        <rect x="22" y="20" width="66" height="34" rx="7" fill="#FFFFFF" opacity="0.92" />
        <circle cx="22" cy="37" r="6" fill="#2563EB" />
        <circle cx="88" cy="37" r="6" fill="#2563EB" />
        <rect x="36" y="30" width="38" height="5" rx="2.5" fill="#60A5FA" />
        <rect x="36" y="39" width="28" height="4" rx="2" fill="#BFDBFE" />
      </g>

      {/* Support Specialist Character */}
      <g transform="translate(206 72)">
        {/* Hair behind */}
        <path
          d="M36 62c0-30 22-50 52-50s52 20 52 50c4 30-4 58-22 68H58c-18-10-26-38-22-68Z"
          fill="#102A56"
        />
        {/* Shoulders / blouse */}
        <path
          d="M6 248c4-56 32-88 82-88s78 32 82 88H6Z"
          fill="url(#pubShirt)"
        />
        <path d="M68 160l20 34 20-34Z" fill="#EFF6FF" />

        {/* Neck & face */}
        <rect x="75" y="130" width="26" height="32" rx="10" fill="#F6C8A8" />
        <circle cx="88" cy="86" r="40" fill="#FFD9BE" />

        {/* Hair bangs */}
        <path
          d="M46 80c6-26 24-39 46-39 20 0 35 11 40 31-14-12-28-16-44-16-18 0-31 8-42 24Z"
          fill="#102A56"
        />

        {/* Eyes & smile */}
        <circle cx="72" cy="88" r="3.4" fill="#102A56" />
        <circle cx="104" cy="88" r="3.4" fill="#102A56" />
        <path
          d="M78 106c6 6 14 6 20 0"
          stroke="#B45309"
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Headset */}
        <path
          d="M44 84a44 44 0 0 1 88 0"
          stroke="#1E3A8A"
          strokeWidth="5.5"
          strokeLinecap="round"
        />
        <rect x="36" y="72" width="13" height="30" rx="6.5" fill="#2563EB" />
        <rect x="127" y="72" width="13" height="30" rx="6.5" fill="#2563EB" />
        <path d="M132 100c0 14-14 20-34 20" stroke="#1E3A8A" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="96" cy="120" r="4.5" fill="#102A56" />
      </g>

      {/* Open Laptop */}
      <g transform="translate(152 222)">
        <path d="M12 0h118a8 8 0 0 1 8 8l12 88H0L12 0Z" fill="#1E293B" />
        <path d="M18 8h106a4 4 0 0 1 4 4l9 72H9l9-76Z" fill="#334155" />
        <circle cx="71" cy="46" r="8" fill="#64748B" opacity="0.55" />
        <rect x="-12" y="92" width="186" height="10" rx="5" fill="#CBD5E1" />
      </g>

      {/* Potted plant */}
      <g transform="translate(420 202)">
        <path d="M36 74c-22-10-28-40-12-48 12 8 18 28 12 48Z" fill="#34D399" />
        <path d="M44 74c-4-26 6-52 26-54 4 20-4 40-26 54Z" fill="#10B981" />
        <path d="M52 74c12-20 32-26 36-12-8 14-20 22-36 12Z" fill="#6EE7B7" />
        <path d="M22 72h52l-6 44H28l-6-44Z" fill="#3B82F6" />
        <rect x="18" y="66" width="60" height="10" rx="4" fill="#60A5FA" />
      </g>

      {/* Subtle ground line */}
      <rect x="44" y="318" width="452" height="6" rx="3" fill="#BFDBFE" opacity="0.7" />
    </svg>
  )
}

export function PublicGrowthChart() {
  return (
    <svg viewBox="0 0 280 150" fill="none" aria-hidden="true">
      <line x1="20" y1="130" x2="260" y2="130" stroke="#CBD5E1" strokeWidth="2" />
      <line x1="20" y1="95" x2="260" y2="95" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="4 4" />
      <line x1="20" y1="60" x2="260" y2="60" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="4 4" />
      <rect x="44" y="96" width="28" height="34" rx="6" fill="#BFDBFE" />
      <rect x="92" y="76" width="28" height="54" rx="6" fill="#93C5FD" />
      <rect x="140" y="54" width="28" height="76" rx="6" fill="#60A5FA" />
      <rect x="188" y="32" width="28" height="98" rx="6" fill="#3B82F6" />
      <path
        d="M36 92 C 80 78, 128 54, 218 22"
        stroke="#2563EB"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M206 20l14 2-6 13"
        stroke="#2563EB"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
