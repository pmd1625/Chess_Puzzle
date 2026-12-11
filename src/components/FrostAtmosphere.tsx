import React from 'react';

interface FrostAtmosphereProps {
  variant?: 'map' | 'stage' | 'boss';
  animationsEnabled?: boolean;
}

const SNOWFLAKES = [
  { left: '4%', delay: '0s', duration: '11s', size: 'w-1.5 h-1.5', opacity: 'opacity-55' },
  { left: '11%', delay: '-3.5s', duration: '14s', size: 'w-1 h-1', opacity: 'opacity-40' },
  { left: '19%', delay: '-7s', duration: '12.5s', size: 'w-2 h-2', opacity: 'opacity-50' },
  { left: '28%', delay: '-1.5s', duration: '15s', size: 'w-1 h-1', opacity: 'opacity-35' },
  { left: '37%', delay: '-5s', duration: '13s', size: 'w-1.5 h-1.5', opacity: 'opacity-45' },
  { left: '48%', delay: '-9s', duration: '16s', size: 'w-1 h-1', opacity: 'opacity-30' },
  { left: '58%', delay: '-2.5s', duration: '12s', size: 'w-1.5 h-1.5', opacity: 'opacity-45' },
  { left: '67%', delay: '-6.5s', duration: '14.5s', size: 'w-1 h-1', opacity: 'opacity-40' },
  { left: '76%', delay: '-4s', duration: '11.5s', size: 'w-2 h-2', opacity: 'opacity-50' },
  { left: '85%', delay: '-8s', duration: '13.5s', size: 'w-1.5 h-1.5', opacity: 'opacity-55' },
  { left: '93%', delay: '-1s', duration: '15.5s', size: 'w-1 h-1', opacity: 'opacity-40' },
];

/**
 * Lightweight GPU-composited snow, aurora light, and frost mist backdrop.
 * Always positioned behind interactive layers with pointer-events-none so
 * boards and UI controls stay crisp and unobstructed.
 */
export const FrostAtmosphere: React.FC<FrostAtmosphereProps> = ({
  variant = 'map',
  animationsEnabled = true,
}) => {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    >
      {/* Top Aurora Crystal Glow */}
      <div
        className={`absolute -top-24 inset-x-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(56,189,248,0.22),rgba(34,211,238,0.08)_45%,transparent_75%)] ${
          animationsEnabled ? 'animate-frost-aurora' : ''
        }`}
      />

      {/* Side Glacial Mist Bands */}
      <div
        className={`absolute bottom-0 inset-x-0 h-44 bg-gradient-to-t from-cyan-950/35 via-sky-900/10 to-transparent ${
          animationsEnabled ? 'animate-frost-mist' : ''
        }`}
      />

      {/* Subtle Frost Vignette Corners */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_left,rgba(186,230,253,0.09),transparent_36%),radial-gradient(circle_at_bottom_right,rgba(34,211,238,0.09),transparent_40%)]" />

      {/* Falling Snow Particles (clipped to peripheral / background layer) */}
      {animationsEnabled && (
        <div className={variant === 'map' ? 'opacity-90' : 'opacity-60'}>
          {SNOWFLAKES.map((flake, idx) => (
            <span
              key={idx}
              style={{
                left: flake.left,
                animationDelay: flake.delay,
                animationDuration: flake.duration,
              }}
              className={`absolute -top-4 rounded-full bg-sky-100 shadow-[0_0_6px_rgba(186,230,253,0.75)] animate-frost-snow ${flake.size} ${flake.opacity}`}
            />
          ))}
        </div>
      )}
    </div>
  );
};
