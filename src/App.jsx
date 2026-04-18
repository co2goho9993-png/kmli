import React, { useEffect, useState } from 'react';
import MapComponent from './components/MapComponent';
import UIOverlay from './components/UIOverlay';
import ErrorBoundary from './components/ErrorBoundary';
import 'leaflet/dist/leaflet.css';

function App() {
  const [basemap, setBasemap] = useState('yandex');
  const [showRfborders, setShowRfborders] = useState(false);
  const [showDarkening, setShowDarkening] = useState(true);
  const [layers, setLayers] = useState([]);
  const [mapCenter, setMapCenter] = useState([55.7558, 37.6173]);
  const [mapZoom, setMapZoom] = useState(5);
  const [viewportVersion, setViewportVersion] = useState(0);
  const [mapRotation, setMapRotation] = useState(0);
  const [activeBounds, setActiveBounds] = useState(null);
  const [useKmlColors, setUseKmlColors] = useState(true);
  const [showNeighborBorders, setShowNeighborBorders] = useState(false);
  const [showHighways, setShowHighways] = useState(false);
  const [accentColor, setAccentColor] = useState('#ff66d6');

  useEffect(() => {
    document.documentElement.style.setProperty('--accent-color', accentColor);
  }, [accentColor]);

  const handleSearchRegion = async (regionName) => {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(regionName)}&format=json&polygon_geojson=1&polygon_threshold=0.002&limit=5&accept-language=ru`;
      const res = await fetch(url);
      const data = await res.json();

      if (data && data.length > 0) {
        let bestResult = data.find((item) => item.geojson
          && (item.geojson.type === 'Polygon' || item.geojson.type === 'MultiPolygon')
          && item.type === 'administrative'
          && (item.addresstype === 'state'
            || item.addresstype === 'province'
            || item.display_name.toLowerCase().includes('область')));

        if (!bestResult) {
          bestResult = data.find((item) => item.geojson
            && (item.geojson.type === 'Polygon' || item.geojson.type === 'MultiPolygon')
            && item.type === 'administrative');
        }

        if (!bestResult) {
          bestResult = data.find((item) => item.geojson
            && (item.geojson.type === 'Polygon' || item.geojson.type === 'MultiPolygon'));
        }

        if (!bestResult) {
          bestResult = data[0];
          console.warn('SmartSearch: No polygon found in top 5 results, falling back to first item (Point).');
        } else {
          console.log('SmartSearch: Found boundary geometry in results.');
        }

        if (bestResult.geojson) {
          const geoJsonData = {
            type: 'Feature',
            properties: { name: bestResult.display_name },
            geometry: bestResult.geojson
          };

          const firstPart = bestResult.display_name.split(',')[0].toLowerCase();
          const isRegion = firstPart.includes('область')
            || firstPart.includes('край')
            || firstPart.includes('республик')
            || firstPart.includes('автономный округ')
            || firstPart.includes('федеральный округ');

          const newLayer = {
            name: bestResult.display_name.split(',')[0],
            category: isRegion ? 'region' : 'city',
            geoJson: geoJsonData,
            bounds: bestResult.boundingbox ? [
              [parseFloat(bestResult.boundingbox[0]), parseFloat(bestResult.boundingbox[2])],
              [parseFloat(bestResult.boundingbox[1]), parseFloat(bestResult.boundingbox[3])]
            ] : null
          };

          setLayers((prev) => [...prev, newLayer]);

          if (bestResult.boundingbox) {
            const bb = bestResult.boundingbox;
            const south = parseFloat(bb[0]);
            const north = parseFloat(bb[1]);
            const west = parseFloat(bb[2]);
            const east = parseFloat(bb[3]);
            const formattedBounds = [[south, west], [north, east]];
            setActiveBounds({
              bounds: formattedBounds,
              time: Date.now()
            });
          }
        }
      } else {
        alert('Объект не найден в базе OSM.');
      }
    } catch (e) {
      alert('Ошибка поиска региона.');
      console.error(e);
    }
  };

  return (
    <div className="app-container">
      <ErrorBoundary>
        <MapComponent
          basemap={basemap}
          layers={layers}
          showRfborders={showRfborders}
          showDarkening={showDarkening}
          center={mapCenter}
          zoom={mapZoom}
          mapRotation={mapRotation}
          activeBounds={activeBounds}
          useKmlColors={useKmlColors}
          viewportVersion={viewportVersion}
          showNeighborBorders={showNeighborBorders}
          showHighways={showHighways}
          accentColor={accentColor}
          onMove={(c, z) => {
            setMapCenter(c);
            setMapZoom(z);
          }}
        />
      </ErrorBoundary>
      <UIOverlay
        basemap={basemap}
        setBasemap={setBasemap}
        showRfborders={showRfborders}
        setShowRfborders={setShowRfborders}
        showDarkening={showDarkening}
        setShowDarkening={setShowDarkening}
        layers={layers}
        setLayers={setLayers}
        mapCenter={mapCenter}
        setMapCenter={setMapCenter}
        mapZoom={mapZoom}
        setMapZoom={setMapZoom}
        mapRotation={mapRotation}
        setMapRotation={setMapRotation}
        viewportVersion={viewportVersion}
        setViewportVersion={setViewportVersion}
        onSearchRegion={handleSearchRegion}
        setActiveBounds={setActiveBounds}
        useKmlColors={useKmlColors}
        setUseKmlColors={setUseKmlColors}
        showNeighborBorders={showNeighborBorders}
        setShowNeighborBorders={setShowNeighborBorders}
        showHighways={showHighways}
        setShowHighways={setShowHighways}
        accentColor={accentColor}
        setAccentColor={setAccentColor}
      />
    </div>
  );
}

export default App;
