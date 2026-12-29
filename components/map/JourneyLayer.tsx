import React, { useEffect, useMemo } from 'react';
import { Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import type { JourneyStop } from '../../lib/journey';
import { escapeHtml } from '../../utils/escapeHtml';

const POINTS_PER_LEG = 24;
const BEND = 0.18;

// bent in the map's own plane, so the arc keeps its shape at every zoom level
const arcBetween = (from: [number, number], to: [number, number]): L.LatLng[] => {
  const crs = L.CRS.EPSG3857;
  const a = crs.project(L.latLng(from));
  const b = crs.project(L.latLng(to));
  const control = L.point((a.x + b.x) / 2 - (b.y - a.y) * BEND, (a.y + b.y) / 2 + (b.x - a.x) * BEND);

  return Array.from({ length: POINTS_PER_LEG + 1 }, (_, i) => {
    const t = i / POINTS_PER_LEG;
    const at = (start: number, middle: number, end: number) => (1 - t) ** 2 * start + 2 * (1 - t) * t * middle + t ** 2 * end;
    return crs.unproject(L.point(at(a.x, control.x, b.x), at(a.y, control.y, b.y)));
  });
};

const createStopIcon = ({ languages, isWord }: JourneyStop, i: number, year?: string | number) =>
  L.divIcon({
    className: 'journey-stop-container',
    html: `<div class="journey-stop${isWord ? ' at-word' : ''}${year ? ' last' : ''}" style="--stop: ${i}">
      <span class="journey-stop-number">${i + 1}</span>
      <span class="journey-stop-name">${escapeHtml(languages.join(' → '))}${year ? ` <b>${escapeHtml(String(year))}</b>` : ''}</span>
    </div>`,
    iconSize: [0, 0],
  });

interface JourneyLayerProps {
  stops: JourneyStop[];
  year?: string | number;
}

const JourneyLayer: React.FC<JourneyLayerProps> = ({ stops, year }) => {
  const map = useMap();

  // the other words step back while a journey is shown
  useEffect(() => {
    const container = map.getContainer();
    container.classList.add('map-has-journey');
    return () => container.classList.remove('map-has-journey');
  }, [map]);

  const line = useMemo(
    () => stops.slice(1).flatMap((stop, i) => arcBetween(stops[i].coordinates, stop.coordinates)),
    [stops]
  );
  const icons = useMemo(
    () => stops.map((stop, i) => createStopIcon(stop, i, i === stops.length - 1 ? year : undefined)),
    [stops, year]
  );

  return (
    <>
      <Polyline
        positions={line}
        className="journey-line"
        interactive={false}
        noClip
        smoothFactor={0}
        ref={(polyline) => { polyline?.getElement()?.setAttribute('pathLength', '1'); }}
      />
      {stops.map((stop, i) => (
        <Marker key={i} position={stop.coordinates} icon={icons[i]} interactive={false} keyboard={false} />
      ))}
    </>
  );
};

export default React.memo(JourneyLayer);
