import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, useMap, ZoomControl } from 'react-leaflet';
import L, { LatLngBoundsExpression } from 'leaflet';
import JourneyLayer from './JourneyLayer';
import RegionLayer from './RegionLayer';
import { MapTarget, WordFilters, WordOnMap } from '../../types/types';
import type { JourneyStop } from '../../lib/journey';
import type { LanguageIndex } from '../../lib/mapWords';
import { useTheme } from '../../context/ThemeContext';
import { MAP_CONFIG } from '../../lib/constants';
import { escapeHtml } from '../../utils/escapeHtml';

const MapZoomHandler = () => {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    let currentClass = '';
    // fires on every frame while the map flies, so the class only changes when the level does
    const updateZoomClasses = () => {
      const zoom = map.getZoom();
      const nextClass = zoom >= 6 ? 'map-zoom-high' : zoom >= 5 ? 'map-zoom-mid' : 'map-zoom-low';
      if (nextClass === currentClass) return;
      if (currentClass) container.classList.remove(currentClass);
      container.classList.add(nextClass);
      currentClass = nextClass;
    };
    updateZoomClasses();
    map.on('zoom', updateZoomClasses);
    return () => { map.off('zoom', updateZoomClasses); };
  }, [map]);
  return null;
};

const FLIGHT = { duration: 1.5, easeLinearity: 0.25 };

// a single point is zoomed in on, several points are fitted into the space the panels leave free
const FlyToTarget = ({ target }: { target: MapTarget | null }) => {
  const map = useMap();
  useEffect(() => {
    const isJourney = target !== null && target.points.length > 1;
    // a journey from peru or japan needs more room than the map normally gives
    map.setMaxBounds(isJourney ? undefined : MAP_CONFIG.BOUNDS);
    // the whole world is 1024 px wide at that level, bigger screens would show it twice
    map.setMinZoom(isJourney && map.getSize().x <= 1024 ? MAP_CONFIG.JOURNEY_MIN_ZOOM : MAP_CONFIG.MIN_ZOOM);
    if (!target) return;
    // a journey starts drawing itself once this class is gone
    const container = map.getContainer();
    const land = () => container.classList.remove('map-flying');
    container.classList.add('map-flying');
    map.once('moveend', land);

    if (isJourney) {
      const { top, right, bottom, left } = target.padding;
      map.flyToBounds(target.points, { ...FLIGHT, paddingTopLeft: [left, top], paddingBottomRight: [right, bottom] });
    } else {
      map.flyTo(target.points[0], MAP_CONFIG.MAX_ZOOM, FLIGHT);
    }

    return () => {
      map.off('moveend', land);
      land();
    };
  }, [target, map]);
  return null;
};

const createWordIcon = (wordText: string, isSelected: boolean) => {
  const activeClass = isSelected ? 'active' : '';

  return L.divIcon({
    className: 'word-marker-container',
    html: `<div class="modern-marker ${activeClass}">${escapeHtml(wordText)}</div>`,
    iconAnchor: [0, 0],
  });
};

const WordMarker = React.memo(({ word, isSelected, onClick }: { word: WordOnMap, isSelected: boolean, onClick: (e: L.LeafletMouseEvent) => void }) => {
  const icon = useMemo(() => createWordIcon(word.word, isSelected), [word.word, isSelected]);

  return (
    <Marker
      position={word.coordinates}
      icon={icon}
      zIndexOffset={isSelected ? 1000 : 0}
      eventHandlers={{
        click: onClick,
      }}
    />
  );
}, (prevProps, nextProps) => {
  return prevProps.word.id === nextProps.word.id &&
    prevProps.word.coordinates[0] === nextProps.word.coordinates[0] &&
    prevProps.word.coordinates[1] === nextProps.word.coordinates[1] &&
    prevProps.isSelected === nextProps.isSelected;
});
WordMarker.displayName = 'WordMarker';

interface MapProps {
  wordsOnMap: WordOnMap[];
  journeyStops: JourneyStop[] | null;
  journeyYear?: string | number;
  target: MapTarget | null;
  showRegions: boolean;
  filters: WordFilters;
  maxYear: number;
  languageIndex: LanguageIndex;
  onMarkerClick: (word: WordOnMap) => void;
  selectedWordKey: string | null;
}

const Map: React.FC<MapProps> = ({
  wordsOnMap,
  journeyStops,
  journeyYear,
  target,
  showRegions,
  filters,
  maxYear,
  languageIndex,
  onMarkerClick,
  selectedWordKey
}) => {
  const { theme } = useTheme();
  const mapBounds: LatLngBoundsExpression = MAP_CONFIG.BOUNDS;
  const jawgToken = process.env.NEXT_PUBLIC_JAWG_TOKEN || '';
  const lightMapUrl = jawgToken ? MAP_CONFIG.TILES.LIGHT(jawgToken) : MAP_CONFIG.TILES.FALLBACK;
  const darkMapUrl = jawgToken ? MAP_CONFIG.TILES.DARK(jawgToken) : MAP_CONFIG.TILES.FALLBACK;
  const tileAttribution = jawgToken
    ? '&copy; <a href="https://www.jawg.io">Jawg</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    : '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

  return (
    <MapContainer
      center={MAP_CONFIG.DEFAULT_CENTER}
      zoom={MAP_CONFIG.DEFAULT_ZOOM}
      scrollWheelZoom={true}
      style={{ height: '100%', width: '100%', zIndex: 0, backgroundColor: theme === 'light' ? '#e3f7ff' : '#191a1a' }}
      maxBounds={mapBounds}
      minZoom={MAP_CONFIG.MIN_ZOOM}
      maxZoom={MAP_CONFIG.MAX_ZOOM}
      zoomControl={false}
    >
      <MapZoomHandler />

      <TileLayer
        key={theme}
        attribution={tileAttribution}
        url={theme === 'light' ? lightMapUrl : darkMapUrl}
      />

      <FlyToTarget target={target} />

      {showRegions && <RegionLayer filters={filters} maxYear={maxYear} languageIndex={languageIndex} />}

      {journeyStops && <JourneyLayer key={selectedWordKey} stops={journeyStops} year={journeyYear} />}

      {wordsOnMap.map((word) => {
        if (isNaN(word.coordinates[0]) || isNaN(word.coordinates[1])) return null;

        return (
          <WordMarker
            key={`${word.id}-${word.word}`}
            word={word}
            isSelected={selectedWordKey === `${word.id}-${word.word}`}
            onClick={(e) => {
              e.originalEvent?.stopPropagation();
              onMarkerClick(word);
            }}
          />
        );
      })}

      <ZoomControl position="topright" />
    </MapContainer>
  );
};

export default React.memo(Map);