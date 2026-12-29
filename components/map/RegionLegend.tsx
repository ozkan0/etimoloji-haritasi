import React from 'react';
import { UI_CONFIG } from '../../lib/constants';
import { REGION_STEPS } from '../../lib/regions';

const RegionLegend: React.FC<{ isLeftOpen: boolean }> = ({ isLeftOpen }) => (
  <div className="region-legend" style={{ left: isLeftOpen ? `${UI_CONFIG.SIDEBAR_WIDTH + 20}px` : '10px' }}>
    <span className="region-legend-title">Kelime sayısı</span>
    <div className="region-legend-steps">
      {REGION_STEPS.map((from, i) => (
        <span key={from}>
          <i style={{ backgroundColor: `var(--region-seen-${i + 1})` }} />
          {from.toLocaleString('tr-TR')}{i === REGION_STEPS.length - 1 && '+'}
        </span>
      ))}
    </div>
    {/* languages without borders fade out towards their edge */}
    <svg width="0" height="0" aria-hidden style={{ position: 'absolute' }}>
      {REGION_STEPS.map((from, i) => (
        <radialGradient key={from} id={`region-soft-${i + 1}`}>
          <stop offset="0.45" stopColor={`var(--region-${i + 1})`} />
          <stop offset="1" stopColor={`var(--region-${i + 1})`} stopOpacity="0" />
        </radialGradient>
      ))}
    </svg>
  </div>
);

export default React.memo(RegionLegend);
