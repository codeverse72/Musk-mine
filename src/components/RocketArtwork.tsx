import React, { useEffect, useState } from 'react';
import { getRocketById } from '../config/rockets';
import { RocketConfig } from '../types';

function resolveRocketImagePath(rocket: RocketConfig): string | undefined {
  const raw = rocket.imagePath ?? getRocketById(rocket.id).imagePath;
  if (!raw) return undefined;
  if (raw.startsWith('/src/assets/images/') && /\.(jpe?g)$/i.test(raw)) {
    return raw.replace(/\.(jpe?g)$/i, '.png');
  }
  return raw;
}

interface RocketArtworkProps {
  rocket: RocketConfig;
  size?: 'hero' | 'card' | 'modal';
  animated?: boolean;
  isActive?: boolean;
  lowEnergy?: boolean;
  className?: string;
}

const SPACE_PARTICLES = [
  { left: '12%', top: '8%', size: 2, dur: '4.1s', delay: '0s', blue: false },
  { left: '22%', top: '16%', size: 1.5, dur: '5.4s', delay: '-1.6s', blue: true },
  { left: '84%', top: '10%', size: 2, dur: '4.6s', delay: '-0.8s', blue: false },
  { left: '76%', top: '20%', size: 1.5, dur: '5.8s', delay: '-2.9s', blue: true },
  { left: '8%', top: '34%', size: 1.5, dur: '3.9s', delay: '-2.1s', blue: false },
  { left: '91%', top: '28%', size: 2, dur: '4.9s', delay: '-1.2s', blue: false },
  { left: '18%', top: '5%', size: 2.5, dur: '6.2s', delay: '-3.4s', blue: false },
  { left: '72%', top: '6%', size: 2, dur: '5.1s', delay: '-2.5s', blue: true },
  { left: '30%', top: '12%', size: 1.5, dur: '4.4s', delay: '-0.4s', blue: false },
  { left: '66%', top: '14%', size: 1.5, dur: '5.5s', delay: '-3.8s', blue: false },
];

const EXHAUST_PARTICLES = [
  { dx: '-8px', dur: '0.78s', delay: '0s', size: 4 },
  { dx: '7px', dur: '0.86s', delay: '-0.22s', size: 3.5 },
  { dx: '-3px', dur: '0.72s', delay: '-0.45s', size: 4.5 },
  { dx: '4px', dur: '0.94s', delay: '-0.12s', size: 3 },
  { dx: '-11px', dur: '1.05s', delay: '-0.6s', size: 3 },
  { dx: '10px', dur: '0.98s', delay: '-0.38s', size: 3.5 },
  { dx: '0px', dur: '0.68s', delay: '-0.52s', size: 4 },
  { dx: '-5px', dur: '0.88s', delay: '-0.72s', size: 3 },
];

const StarshipExplorerSvg: React.FC<{ isActive?: boolean; lowEnergy?: boolean }> = ({
  isActive,
  lowEnergy,
}) => (
  <svg viewBox="0 0 240 280" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="se-hull" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#262626" />
        <stop offset="35%" stopColor="#FFFFFF" />
        <stop offset="68%" stopColor="#A7A9AC" />
        <stop offset="100%" stopColor="#171717" />
      </linearGradient>
      <linearGradient id="se-wing" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3F3F46" />
        <stop offset="100%" stopColor="#0A0A0A" />
      </linearGradient>
      <linearGradient id="se-plume" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="50%" stopColor="#005288" stopOpacity="0.8" />
        <stop offset="100%" stopColor="#005288" stopOpacity="0" />
      </linearGradient>
    </defs>

    {isActive && (
      <g
        className="animate-engine-flame origin-top"
        style={{ opacity: lowEnergy ? 0.45 : 0.95 }}
      >
        <path d="M102 224 L138 224 L128 272 L120 262 L112 272 Z" fill="url(#se-plume)" />
      </g>
    )}

    <path d="M96 170 L64 210 L64 218 L96 212 Z" fill="url(#se-wing)" stroke="#A7A9AC" strokeOpacity="0.45" strokeWidth="1" />
    <path d="M144 170 L176 210 L176 218 L144 212 Z" fill="url(#se-wing)" stroke="#A7A9AC" strokeOpacity="0.45" strokeWidth="1" />

    <path d="M102 74 L80 100 L98 104 Z" fill="url(#se-wing)" stroke="#A7A9AC" strokeOpacity="0.45" strokeWidth="1" />
    <path d="M138 74 L160 100 L142 104 Z" fill="url(#se-wing)" stroke="#A7A9AC" strokeOpacity="0.45" strokeWidth="1" />

    <path
      d="M120 20 C138 44 144 74 144 108 L144 214 L96 214 L96 108 C96 74 102 44 120 20 Z"
      fill="url(#se-hull)"
      stroke="#A7A9AC"
      strokeOpacity="0.55"
      strokeWidth="1"
    />

    <path d="M105 78 Q120 71 135 78 L133 84 Q120 79 107 84 Z" fill="#005288" />
    <rect x="96" y="128" width="48" height="4" fill="#000000" opacity="0.7" />
    <rect x="96" y="130" width="48" height="1.5" fill="#005288" />

    <line x1="120" y1="20" x2="120" y2="214" stroke="#000000" strokeOpacity="0.25" strokeWidth="1" />
    <rect x="112" y="148" width="16" height="36" rx="2" fill="#101010" stroke="#A7A9AC" strokeWidth="0.8" />

    <path d="M102 214 L112 214 L114 225 L100 225 Z" fill="#3F3F46" />
    <path d="M115 214 L125 214 L127 226 L113 226 Z" fill="#A7A9AC" />
    <path d="M128 214 L138 214 L140 225 L126 225 Z" fill="#3F3F46" />
  </svg>
);

const MarsPioneerSvg: React.FC<{ isActive?: boolean; lowEnergy?: boolean }> = ({
  isActive,
  lowEnergy,
}) => (
  <svg viewBox="0 0 240 280" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="mp-hull" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#171717" />
        <stop offset="40%" stopColor="#E5E7EB" />
        <stop offset="70%" stopColor="#A7A9AC" />
        <stop offset="100%" stopColor="#0A0A0A" />
      </linearGradient>
      <linearGradient id="mp-blue" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#4EA1D8" />
        <stop offset="100%" stopColor="#005288" />
      </linearGradient>
      <linearGradient id="mp-plume" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="55%" stopColor="#005288" stopOpacity="0.75" />
        <stop offset="100%" stopColor="#005288" stopOpacity="0" />
      </linearGradient>
    </defs>

    {isActive && (
      <g
        className="animate-engine-flame origin-top"
        style={{ opacity: lowEnergy ? 0.45 : 0.95 }}
      >
        <path d="M84 224 L104 224 L98 268 L90 268 Z" fill="url(#mp-plume)" />
        <path d="M136 224 L156 224 L150 268 L142 268 Z" fill="url(#mp-plume)" />
      </g>
    )}

    <rect x="22" y="114" width="58" height="34" rx="2" fill="#101010" stroke="#A7A9AC" strokeOpacity="0.55" strokeWidth="1" />
    <line x1="41" y1="114" x2="41" y2="148" stroke="#A7A9AC" strokeOpacity="0.25" strokeWidth="1" />
    <line x1="60" y1="114" x2="60" y2="148" stroke="#A7A9AC" strokeOpacity="0.25" strokeWidth="1" />
    <line x1="22" y1="131" x2="80" y2="131" stroke="#005288" strokeOpacity="0.8" strokeWidth="1" />

    <rect x="160" y="114" width="58" height="34" rx="2" fill="#101010" stroke="#A7A9AC" strokeOpacity="0.55" strokeWidth="1" />
    <line x1="179" y1="114" x2="179" y2="148" stroke="#A7A9AC" strokeOpacity="0.25" strokeWidth="1" />
    <line x1="198" y1="114" x2="198" y2="148" stroke="#A7A9AC" strokeOpacity="0.25" strokeWidth="1" />
    <line x1="160" y1="131" x2="218" y2="131" stroke="#005288" strokeOpacity="0.8" strokeWidth="1" />

    <rect x="80" y="106" width="22" height="106" rx="6" fill="#262626" stroke="#A7A9AC" strokeOpacity="0.5" strokeWidth="1" />
    <rect x="138" y="106" width="22" height="106" rx="6" fill="#262626" stroke="#A7A9AC" strokeOpacity="0.5" strokeWidth="1" />

    <path
      d="M120 20 L142 62 L142 212 L98 212 L98 62 Z"
      fill="url(#mp-hull)"
      stroke="#FFFFFF"
      strokeOpacity="0.4"
      strokeWidth="1"
    />

    <rect x="98" y="96" width="44" height="8" fill="url(#mp-blue)" />
    <rect x="108" y="136" width="24" height="42" rx="3" fill="#000000" stroke="#A7A9AC" strokeOpacity="0.6" strokeWidth="1" />
    <circle cx="120" cy="64" r="6" fill="#005288" stroke="#FFFFFF" strokeWidth="1" />

    <path d="M84 214 L104 214 L107 225 L81 225 Z" fill="#3F3F46" />
    <path d="M136 214 L156 214 L159 225 L133 225 Z" fill="#3F3F46" />
  </svg>
);

const FallbackRocketSvg: React.FC<{ isActive?: boolean; lowEnergy?: boolean }> = ({
  isActive,
  lowEnergy,
}) => (
  <svg viewBox="0 0 240 280" className="w-full h-full" aria-hidden="true">
    <defs>
      <linearGradient id="fb-hull" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#262626" />
        <stop offset="50%" stopColor="#FFFFFF" />
        <stop offset="100%" stopColor="#171717" />
      </linearGradient>
    </defs>
    {isActive && (
      <path
        d="M108 218 L132 218 L120 264 Z"
        fill="#005288"
        fillOpacity={lowEnergy ? 0.45 : 0.9}
        className="animate-engine-flame"
      />
    )}
    <path d="M120 22 C138 58 142 106 142 210 L98 210 C98 106 102 58 120 22 Z" fill="url(#fb-hull)" />
    <path d="M98 176 L74 212 L98 208 Z" fill="#3F3F46" />
    <path d="M142 176 L166 212 L142 208 Z" fill="#3F3F46" />
    <circle cx="120" cy="100" r="9" fill="#000000" stroke="#005288" strokeWidth="2.5" />
  </svg>
);

export const RocketArtwork: React.FC<RocketArtworkProps> = ({
  rocket,
  size = 'card',
  animated = false,
  isActive = false,
  lowEnergy = false,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  const imageSrc = resolveRocketImagePath(rocket);
  useEffect(() => {
    setImgFailed(false);
  }, [imageSrc, rocket.id]);

  const shouldRenderImage = Boolean(imageSrc) && !imgFailed;
  const isHorizontalShip = rocket.id === 'galactic-commander';
  const showPropulsion = animated && isActive;

  if (size === 'hero') {
    return (
      <div
        className={`relative w-full h-[46vh] min-h-[300px] max-h-[460px] flex items-center justify-center select-none bg-transparent overflow-hidden ${className}`}
      >
        {/* Subtle Moving Deep-Space Particles (GPU transform/opacity) */}
        {showPropulsion && (
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            {SPACE_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className="animate-space-particles absolute rounded-full"
                style={
                  {
                    left: p.left,
                    top: p.top,
                    width: `${p.size}px`,
                    height: `${p.size}px`,
                    backgroundColor: p.blue ? 'var(--accent-text)' : 'var(--color-white)',
                    '--space-dur': p.dur,
                    '--space-delay': p.delay,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        )}

        {/* Subtle Corporate Blue Energy Waves Behind Rocket */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 flex items-center justify-center transition-opacity duration-500 ${
            showPropulsion ? (lowEnergy ? 'opacity-20' : 'opacity-45') : 'opacity-0'
          }`}
        >
          <div className="animate-energy-wave w-56 h-56 sm:w-64 sm:h-64 rounded-full border border-[var(--accent-primary)]/40" />
          <div
            className="animate-energy-wave absolute w-40 h-40 sm:w-48 sm:h-48 rounded-full border border-[var(--accent-text)]/30"
            style={{ animationDelay: '1.3s' }}
          />
        </div>

        {/* Complete Uncropped Rocket in Continuous Flight */}
        <div
          className={`relative z-10 w-full h-full flex items-center justify-center py-4 ${
            showPropulsion ? 'animate-rocket-float' : ''
          }`}
        >
          <div
            className={`relative w-full h-full flex items-center justify-center ${
              showPropulsion ? 'animate-rocket-tilt' : ''
            }`}
          >
            <div className="relative h-[86%] w-full max-w-[280px] sm:max-w-[320px] flex items-center justify-center">
              {shouldRenderImage ? (
                <img
                  key={imageSrc}
                  src={imageSrc}
                  alt={`${rocket.name} spacecraft illustration`}
                  referrerPolicy="no-referrer"
                  loading="eager"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-contain drop-shadow-[0_0_18px_rgba(0,82,136,0.38)]"
                />
              ) : rocket.svgVariant === 'starship_explorer' ? (
                <StarshipExplorerSvg isActive={showPropulsion} lowEnergy={lowEnergy} />
              ) : rocket.svgVariant === 'mars_pioneer' ? (
                <MarsPioneerSvg isActive={showPropulsion} lowEnergy={lowEnergy} />
              ) : (
                <FallbackRocketSvg isActive={showPropulsion} lowEnergy={lowEnergy} />
              )}

              {/* Realistic Propulsion Plume & Blue Exhaust Particles (for photo renders) */}
              {shouldRenderImage && !isHorizontalShip && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -bottom-7 left-1/2 -translate-x-1/2 flex flex-col items-center transition-all duration-500 ${
                    showPropulsion
                      ? lowEnergy
                        ? 'opacity-45 scale-75'
                        : 'opacity-100 scale-100'
                      : 'opacity-0 scale-50'
                  }`}
                >
                  {/* Exhaust Glow + Flame Core */}
                  <div className="animate-engine-flame relative flex flex-col items-center">
                    <div className="w-12 h-14 rounded-full bg-[var(--accent-primary)]/85 blur-md" />
                    <div className="absolute top-0 w-7 h-11 rounded-b-full bg-[var(--accent-text)]/90 blur-[3px]" />
                    <div className="absolute top-0 w-3.5 h-6 rounded-b-full bg-[var(--color-white)]/90 blur-[1.5px]" />
                  </div>

                  {/* Blue Exhaust Particles */}
                  {showPropulsion &&
                    EXHAUST_PARTICLES.map((ep, i) => (
                      <span
                        key={i}
                        className="animate-exhaust-particles absolute top-2 rounded-full bg-[var(--accent-text)]"
                        style={
                          {
                            width: `${ep.size}px`,
                            height: `${ep.size}px`,
                            '--exhaust-dx': ep.dx,
                            '--exhaust-dur': ep.dur,
                            '--exhaust-delay': ep.delay,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                </div>
              )}

              {/* Rear Propulsion Glow for Horizontal Flagship (Galactic Commander) */}
              {shouldRenderImage && isHorizontalShip && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute right-0 top-1/2 -translate-y-1/2 transition-all duration-500 ${
                    showPropulsion
                      ? lowEnergy
                        ? 'opacity-45 scale-75'
                        : 'opacity-100 scale-100'
                      : 'opacity-0 scale-50'
                  }`}
                >
                  <div className="animate-engine-flame relative flex items-center">
                    <div className="w-12 h-10 rounded-full bg-[var(--accent-primary)]/80 blur-md" />
                    <div className="absolute right-1 w-6 h-5 rounded-full bg-[var(--accent-text)]/85 blur-[3px]" />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const compactSizeClass =
    size === 'modal' ? 'w-28 h-32' : 'w-20 h-24 sm:w-24 sm:h-28';

  return (
    <div
      className={`relative flex items-center justify-center select-none rounded-2xl bg-transparent p-1 ${compactSizeClass} ${className}`}
    >
      <div
        className={`pointer-events-none absolute inset-2 rounded-full blur-xl transition-opacity duration-500 ${
          isActive
            ? 'bg-[var(--accent-primary)]/30 opacity-100'
            : 'bg-[var(--color-silver)]/10 opacity-30'
        }`}
      />

      <div
        className={`relative z-10 w-full h-full flex items-center justify-center ${
          showPropulsion ? 'animate-rocket-float' : ''
        }`}
      >
        {shouldRenderImage ? (
          <img
            key={imageSrc}
            src={imageSrc}
            alt={`${rocket.name} spacecraft illustration`}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-contain"
          />
        ) : rocket.svgVariant === 'starship_explorer' ? (
          <StarshipExplorerSvg isActive={isActive} lowEnergy={lowEnergy} />
        ) : rocket.svgVariant === 'mars_pioneer' ? (
          <MarsPioneerSvg isActive={isActive} lowEnergy={lowEnergy} />
        ) : (
          <FallbackRocketSvg isActive={isActive} lowEnergy={lowEnergy} />
        )}
      </div>
    </div>
  );
};
