import React, { useEffect, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, useMap, ZoomControl } from 'react-leaflet';
import L, { LatLngBoundsExpression } from 'leaflet';
import { WordOnMap } from '../../types/types';
import { useTheme } from '../../context/ThemeContext';
import { MAP_CONFIG } from '../../lib/constants';

const MapZoomHandler = () => {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    const updateZoomClasses = () => {
      const zoom = map.getZoom();
      container.classList.remove('map-zoom-low', 'map-zoom-mid', 'map-zoom-high');
      if (zoom >= 6) container.classList.add('map-zoom-high');
      else if (zoom >= 5) container.classList.add('map-zoom-mid');
      else container.classList.add('map-zoom-low');
    };
    updateZoomClasses();
    map.on('zoom', updateZoomClasses);
    return () => { map.off('zoom', updateZoomClasses); };
  }, [map]);
  return null;
};

const FlyToMarker = ({ target }: { target: [number, number] | null }) => {
  const map = useMap();
  React.useEffect(() => {
    if (target) {
      const targetZoom = map.getZoom() < 7 ? 7 : map.getZoom();
      map.flyTo(target, targetZoom, { duration: 1.5, easeLinearity: 0.25 });
    }
  }, [target, map]);
  return null;
};

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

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
  mapFlyToTarget: [number, number] | null;
  onMarkerClick: (word: WordOnMap) => void;
  selectedWordKey: string | null;
}

const Map: React.FC<MapProps> = ({
  wordsOnMap,
  mapFlyToTarget,
  onMarkerClick,
  selectedWordKey
}) => {
  const { theme } = useTheme();
  const mapBounds: LatLngBoundsExpression = MAP_CONFIG.BOUNDS;
  const jawgToken = process.env.NEXT_PUBLIC_JAWG_TOKEN || '';
  const lightMapUrl = MAP_CONFIG.TILES.LIGHT;
  const darkMapUrl = jawgToken ? MAP_CONFIG.TILES.DARK(jawgToken) : MAP_CONFIG.TILES.DARK_FALLBACK;
  const usingJawg = theme !== 'light' && Boolean(jawgToken);
  const tileAttribution = usingJawg
    ? '&copy; <a href="https://www.jawg.io">Jawg</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    : '&copy; <a href="https://carto.com/attributions">CARTO</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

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

      <FlyToMarker target={mapFlyToTarget} />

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