import { useEffect, useMemo, useRef, useState } from 'react';
import { useMap } from 'react-leaflet';
import L from 'leaflet';
import { getWordCounts } from '../../lib/api';
import type { LanguageIndex } from '../../lib/mapWords';
import { countByRegion, decodeRing, RegionShape, regionStep, WordCounts } from '../../lib/regions';
import type { WordFilters } from '../../types/types';

const PANE = 'regions';

interface RegionLayerProps {
  filters: WordFilters;
  maxYear: number;
  languageIndex: LanguageIndex;
}

const createPath = ({ rings, center, radiusKm = 0 }: RegionShape, renderer: L.Renderer): L.Path => {
  const options = { pane: PANE, renderer, className: rings ? 'region' : 'region region-soft', bubblingMouseEvents: true };
  return rings ? L.polygon(rings.map((ring) => [decodeRing(ring)]), options) : L.circle(center!, { ...options, radius: radiusKm * 1000 });
};

const createTooltip = (shape: RegionShape, totals: Map<string, number>): HTMLElement => {
  const tooltip = document.createElement('div');
  for (const language of shape.languages) {
    const words = totals.get(language);
    if (!words) continue;
    const row = tooltip.appendChild(document.createElement('div'));
    row.appendChild(document.createElement('b')).textContent = words.toLocaleString('tr-TR');
    row.append(` ${language}`);
  }
  return tooltip;
};

const RegionLayer: React.FC<RegionLayerProps> = ({ filters, maxYear, languageIndex }) => {
  const map = useMap();
  const [data, setData] = useState<{ shapes: RegionShape[]; counts: WordCounts } | null>(null);
  const pathsRef = useRef<{ shape: RegionShape; path: L.Path }[]>([]);

  useEffect(() => {
    let isMounted = true;
    Promise.all([import('../../data/regionShapes.json'), getWordCounts()])
      .then(([shapes, counts]) => {
        if (isMounted) setData({ shapes: shapes.default as unknown as RegionShape[], counts });
      })
      .catch((err) => console.error('Region colours error:', err));
    return () => { isMounted = false; };
  }, []);

  const totals = useMemo(
    () => (data ? countByRegion(data.counts, languageIndex, filters, maxYear) : new Map<string, number>()),
    [data, languageIndex, filters, maxYear]
  );
  const totalsRef = useRef(totals);

  useEffect(() => {
    if (!data) return;
    if (!map.getPane(PANE)) map.createPane(PANE);
    const renderer = L.svg({ pane: PANE, padding: 0.3 });
    pathsRef.current = data.shapes.map((shape) => {
      const path = createPath(shape, renderer).addTo(map);
      path.bindTooltip(() => createTooltip(shape, totalsRef.current), { sticky: true, direction: 'top', className: 'region-tooltip' });
      return { shape, path };
    });

    return () => {
      pathsRef.current.forEach(({ path }) => path.remove());
      pathsRef.current = [];
      renderer.remove();
    };
  }, [data, map]);

  // while the timeline plays this runs for every year, so only regions that reach a new step are touched
  useEffect(() => {
    totalsRef.current = totals;
    for (const { shape, path } of pathsRef.current) {
      const element = path.getElement() as SVGElement | undefined;
      const words = shape.languages.reduce((sum, language) => sum + (totals.get(language) ?? 0), 0);
      const step = String(regionStep(words));
      if (element && element.dataset.step !== step) element.dataset.step = step;

      if (!path.isTooltipOpen()) continue;
      if (words > 0) path.getTooltip()?.update();
      else path.closeTooltip();
    }
  }, [totals, data]);

  return null;
};

export default RegionLayer;
