import React from 'react';
import harborRegionsUrl from './assets/painted/harbor-regions-v3.webp';

// Atlas: 2 columns x 3 rows, reading order. Regional atmosphere, not a literal port.
const HARBOR_REGION_ORDER = ['europe', 'mediterranean', 'arabian', 'south_asia', 'east_asia', 'americas'];

export default function HarborScene({ region, className = '' }) {
  const index = Math.max(0, HARBOR_REGION_ORDER.indexOf(region));
  return (
    <span aria-hidden="true" className={`harbor-scene ${className}`}
      style={{
        backgroundImage: `url(${harborRegionsUrl})`,
        backgroundPosition: `${(index % 2) * 100}% ${Math.floor(index / 2) * 50}%`,
      }} />
  );
}
