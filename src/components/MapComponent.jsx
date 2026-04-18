import { MapContainer, TileLayer, GeoJSON, Marker, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { createPortal } from 'react-dom';
import { useEffect, useState, useMemo, Fragment, useRef } from 'react';
import YandexV3Base from './YandexV3Base';
import * as turf from '@turf/turf';
import yandexVectorTheme from '../styles/yandexVectorTheme.json';
import yandexDarkTheme from '../styles/yandexDarkTheme.json';
import yandexGrayTheme from '../styles/yandexGrayTheme.json';
import { normalizeGeoJsonForDateline } from '../utils/geo';

// Patch Leaflet draggable to support rotated CSS container
if (!L.Draggable.prototype._originalOnMove) {
    L.Draggable.prototype._originalOnMove = L.Draggable.prototype._onMove;
    L.Draggable.prototype._onMove = function (e) {
        if (e._simulated || !this._enabled) { return; }
        if (e.touches && e.touches.length > 1) {
            this._moved = true;
            return;
        }

        var first = (e.touches && e.touches.length === 1 ? e.touches[0] : e),
            newPoint = new L.Point(first.clientX, first.clientY),
            offset = newPoint.subtract(this._startPoint);

        if (!offset.x && !offset.y) { return; }
        if (Math.abs(offset.x) + Math.abs(offset.y) < this.options.clickTolerance) { return; }

        if (window.__mapRotation) {
            const rad = -window.__mapRotation * (Math.PI / 180);
            const cos = Math.cos(rad);
            const sin = Math.sin(rad);
            const rx = offset.x * cos - offset.y * sin;
            const ry = offset.x * sin + offset.y * cos;
            offset = new L.Point(rx, ry);
        }

        e.preventDefault();

        if (!this._moved) {
            this.fire('dragstart');
            this._moved = true;
            this._startPos = L.DomUtil.getPosition(this._element).subtract(offset);
            L.DomUtil.addClass(document.body, 'leaflet-dragging');
            this._lastTarget = e.target || e.srcElement;
            if ((window.SVGElementInstance) && (this._lastTarget instanceof SVGElementInstance)) {
                this._lastTarget = this._lastTarget.correspondingUseElement;
            }
            L.DomUtil.addClass(this._lastTarget, 'leaflet-drag-target');
        }

        this._newPos = this._startPos.add(offset);
        this._moving = true;

        L.Util.cancelAnimFrame(this._animRequest);
        this._lastEvent = e;
        this._animRequest = L.Util.requestAnimFrame(this._updatePosition, this, true);
    };
}

const TILE_LAYERS = {
    yandex: {
        url: 'https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x={x}&y={y}&z={z}&lang=ru_RU',
        attribution: '&copy; <a href="https://yandex.ru/maps">Yandex</a>'
    },
    yandex_vector: { url: '', attribution: '&copy; Yandex' },
    bw: { url: '', attribution: '&copy; Yandex' },
    gray: { url: '', attribution: '&copy; Yandex' }
};

const MapController = ({ center, zoom, activeBounds, onMove, basemap, viewportVersion }) => {
    const map = useMap();
    const prevVersionRef = useRef(viewportVersion);

    useEffect(() => {
        const container = map.getContainer();
        if (basemap !== 'yandex') {
            container.style.background = 'transparent';
        } else {
            container.style.background = '';
        }
    }, [basemap, map]);

    useEffect(() => {
        if (activeBounds && activeBounds.bounds && map) {
            console.log("MapController: Fitting bounds...", activeBounds.bounds);
            
            // Map container is 400vw x 400vh
            // Visible area is the center 100vw x 100vh
            // We want to fit the object into the visible area MINUS 320px sidebar
            
            const contW = map.getContainer().clientWidth;
            const contH = map.getContainer().clientHeight;
            const winW = window.innerWidth;
            const winH = window.innerHeight;

            // Center of the 400vw map is physically at the center of the viewport
            // We need to fit bounds into a virtual box defined by:
            // Left: Sidebar (320px) + buffer
            // Right: buffer
            
            // Padding from container edges to the visible 'work area'
            const invisibleX = (contW - winW) / 2;
            const invisibleY = (contH - winH) / 2;

            map.fitBounds(activeBounds.bounds, { 
                paddingTopLeft: [invisibleX + 340, invisibleY + 40],
                paddingBottomRight: [invisibleX + 40, invisibleY + 40],
                maxZoom: 16,
                animate: true,
                duration: 1.2
            });

            setTimeout(() => {
                map.invalidateSize();
            }, 800);
        }
    }, [activeBounds, map]);

    useEffect(() => {
        if (viewportVersion > prevVersionRef.current) {
            map.setView(center, zoom, { animate: false });
            prevVersionRef.current = viewportVersion;
        }
    }, [viewportVersion, center, zoom, map]);

    useMapEvents({
        move: () => {
            const currentCenter = map.getCenter();
            onMove([currentCenter.lng, currentCenter.lat], map.getZoom(), false); 
        },
        moveend: () => {
            const currentCenter = map.getCenter();
            onMove([currentCenter.lng, currentCenter.lat], map.getZoom(), true);
        }
    });

    useEffect(() => {
        window.__leafletMap = map;
        return () => { window.__leafletMap = null; };
    }, [map]);

    return null;
};

const ScaleBar = () => {
    const map = useMap();
    const [scale, setScale] = useState({ width: 96, label: '10 km' });

    useEffect(() => {
        const niceStep = (value) => {
            if (!value || !Number.isFinite(value)) return 1;
            const exponent = Math.floor(Math.log10(value));
            const fraction = value / (10 ** exponent);
            let niceFraction = 1;
            if (fraction >= 5) niceFraction = 5;
            else if (fraction >= 2) niceFraction = 2;
            else if (fraction >= 1) niceFraction = 1;
            return niceFraction * (10 ** exponent);
        };

        const updateScale = () => {
            const size = map.getSize();
            if (!size.x || !size.y) return;

            const latLngA = map.containerPointToLatLng([size.x / 2, size.y / 2]);
            const latLngB = map.containerPointToLatLng([size.x / 2 + 100, size.y / 2]);
            const metersPer100px = map.distance(latLngA, latLngB);
            const metersPerPx = metersPer100px / 100;
            if (!metersPerPx) return;

            const preferredPx = 96;
            const targetMeters = metersPerPx * preferredPx;
            const niceMeters = niceStep(targetMeters);
            const widthPx = Math.max(48, Math.min(140, niceMeters / metersPerPx));
            const label = niceMeters >= 1000
                ? `${Math.round(niceMeters / 1000)} км`
                : `${Math.round(niceMeters)} м`;

            window.__mapScaleLabel = label;
            setScale({
                width: Math.round(widthPx),
                label
            });
        };

        updateScale();
        map.on('zoom move resize', updateScale);
        return () => {
            map.off('zoom move resize', updateScale);
            window.__mapScaleLabel = '';
        };
    }, [map]);

    return createPortal(
        <div className="map-scale" style={{ '--scale-width': `${scale.width}px` }}>
            <div className="map-scale__bar" />
            <div className="map-scale__label">{scale.label}</div>
        </div>,
        document.body
    );
};

const MapComponent = ({ basemap, layers, showRfborders, showNeighborBorders, showHighways, showDarkening, center, zoom, activeBounds, mapRotation, useKmlColors, viewportVersion, accentColor, onMove }) => {
    const [rfData, setRfData] = useState(null);
    const [neighborsData, setNeighborsData] = useState(null);
    const [highwaysData, setHighwaysData] = useState(null);
    const [syncCenter, setSyncCenter] = useState([center[1], center[0]]);
    const [syncZoom, setSyncZoom] = useState(zoom);
    const [isExporting, setIsExporting] = useState(false);
    const [exportProgress, setExportProgress] = useState("");

    useEffect(() => {
        const handleExport = () => {
            setIsExporting(window.__exportActive);
            setExportProgress(window.__exportProgressString || "");
        };
        window.addEventListener('exportToggle', handleExport);
        return () => window.removeEventListener('exportToggle', handleExport);
    }, []);

    // Inject SVG patterns for hatching into the body so they are available to all SVGs on the page
    useEffect(() => {
        let patternSvg = document.getElementById('global-map-patterns');
        if (!patternSvg) {
            patternSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            patternSvg.id = 'global-map-patterns';
            patternSvg.style.position = 'absolute';
            patternSvg.style.width = '0';
            patternSvg.style.height = '0';
            patternSvg.innerHTML = `
                <defs>
                </defs>
            `;
            document.body.appendChild(patternSvg);
        }
    }, []);



    useEffect(() => {
        window.__mapRotation = (basemap !== 'yandex') ? mapRotation : 0;
        window.__activeBasemap = basemap;
    }, [mapRotation, basemap]);

    useEffect(() => {
        if (showRfborders && !rfData) {
            fetch('/rf_borders.geojson')
                .then(res => res.json())
                .then(data => setRfData(data))
                .catch(err => console.error("Failed to fetch RF borders:", err));
        }
    }, [showRfborders, rfData]);

    useEffect(() => {
        if (showHighways && !highwaysData) {
            const cacheBuster = new Date().getTime();
            fetch(`/federal_highways.geojson?v=${cacheBuster}`)
                .then(res => res.json())
                .then(data => setHighwaysData(data))
                .catch(err => console.error("Failed to fetch highways:", err));
        }
    }, [showHighways, highwaysData]);

    useEffect(() => {
        if (showNeighborBorders && !neighborsData) {
            fetch('/neighbors.geojson')
                .then(res => res.json())
                .then(data => setNeighborsData(data))
                .catch(err => console.error("Failed to fetch neighbor borders:", err));
        }
    }, [showNeighborBorders, neighborsData]);

    // 1. DISPLAY DATA: Standard coordinates for the map and flag calculation
    const displayNeighborData = useMemo(() => {
        if (!neighborsData) return null;
        return normalizeGeoJsonForDateline(neighborsData);
    }, [neighborsData]);

    const displayHighwaysData = useMemo(() => {
        if (!highwaysData) return null;
        return normalizeGeoJsonForDateline(highwaysData);
    }, [highwaysData]);

    const displayLayers = useMemo(() => {
        return layers.map(layer => ({
            ...layer,
            geoJson: normalizeGeoJsonForDateline(layer.geoJson)
        }));
    }, [layers]);

    // 2. SEAMLESS DATA: Shifted and Unioned for high-fidelity SVG export (Antimeridian fix)
    const seamlessRfData = useMemo(() => {
        if (!rfData || !rfData.geometry) return null;
        try {
            const fixed = normalizeGeoJsonForDateline(rfData);

            let unioned = null;
            if (fixed.geometry.type === 'MultiPolygon') {
                const polygons = fixed.geometry.coordinates.map(coords => 
                    turf.polygon(coords, fixed.properties)
                ).filter(p => !!p);

                if (polygons.length === 0) return fixed;

                unioned = polygons[0];
                for (let i = 1; i < polygons.length; i++) {
                    try {
                        const next = turf.union(turf.featureCollection([unioned, polygons[i]]));
                        if (next) unioned = next;
                    } catch (e) {}
                }
            } else {
                unioned = fixed;
            }
            if (unioned) {
                try { 
                    unioned = turf.cleanCoords(unioned);
                    unioned = turf.rewind(unioned); 
                    unioned = turf.buffer(unioned, 0);
                    unioned = turf.cleanCoords(unioned);
                    unioned = turf.simplify(unioned, { tolerance: 0.0006, highQuality: true });
                    unioned = turf.buffer(unioned, 0);
                } catch(e) {}
            }
            return unioned || fixed;
        } catch (e) {
            console.error("seamlessRfData error:", e);
            return rfData;
        }
    }, [rfData]);

    const displayRfData = seamlessRfData;

    const processedNeighborsData = useMemo(() => {
        if (!displayNeighborData || !displayRfData) return displayNeighborData;
        try {
            const newFeatures = displayNeighborData.features.map(f => {
                if (!f || !f.geometry) return f;
                const props = f.properties || {};
                const name = props.name || props.NAME || "";
                const iso = props["ISO3166-1-Alpha-2"] || "";
                
                if (iso === 'UA' || name.toLowerCase() === 'ukraine') {
                    try {
                        const rfClean = turf.buffer(displayRfData, 0);
                        if (!rfClean) return f;
                        const diff = turf.difference(turf.featureCollection([f, rfClean]));
                        return diff || f;
                    } catch (e) { return f; }
                }
                return f;
            });
            return { ...displayNeighborData, features: newFeatures };
        } catch (e) {
            console.error("processedNeighborsData error:", e);
            return displayNeighborData;
        }
    }, [displayNeighborData, displayRfData]);

    useEffect(() => {
        window.__activeLayers = { 
            layers: displayLayers, 
            showRfborders, 
            showNeighborBorders, 
            showHighways, 
            rfData: seamlessRfData, 
            neighborsData: processedNeighborsData,
            useKmlColors, 
            showDarkening 
        };
    }, [displayLayers, showRfborders, showNeighborBorders, showHighways, seamlessRfData, processedNeighborsData, useKmlColors, showDarkening]);


    const clippedHighways = useMemo(() => {
        if (!showHighways || !displayHighwaysData || !displayHighwaysData.features || !displayLayers.length) return null;
        
        const regionLayers = displayLayers.filter(l => l.category === 'region');
        if (!regionLayers.length) return null;

        try {
            const allRegionFeatures = [];
            regionLayers.forEach(l => {
                const gj = l.geoJson;
                if (!gj) return;
                const features = gj.type === 'FeatureCollection' ? gj.features : [gj.type === 'Feature' ? gj : { type: 'Feature', geometry: gj, properties: {} }];
                allRegionFeatures.push(...features);
            });

            if (!allRegionFeatures.length) return null;

            // 2. Combine all features into one mask
            let unioned = allRegionFeatures[0];
            for (let i = 1; i < allRegionFeatures.length; i++) {
                if (!allRegionFeatures[i]) continue;
                try {
                    const nextUnion = turf.union(turf.featureCollection([unioned, allRegionFeatures[i]]));
                    if (nextUnion) unioned = nextUnion;
                } catch (e) {}
            }

            if (!unioned) return null;

            // High-precision cleaning
            try { 
                unioned = turf.rewind(unioned);
                unioned = turf.buffer(unioned, 0); 
            } catch (e) {}

            if (!unioned) return null;

            // 3. Clip each highway line to this mask
            const clippedFeatures = displayHighwaysData.features.flatMap(h => {
                if (!h || !h.geometry) return [];
                try {
                    if (!turf.booleanIntersects(h, unioned)) return [];
                    
                    const parts = h.geometry.type === 'MultiLineString' 
                        ? h.geometry.coordinates.map(coords => turf.lineString(coords, h.properties))
                        : [h];

                    return parts.flatMap(part => {
                        if (!part || !part.geometry) return [];
                        const split = turf.lineSplit(part, unioned);
                        
                        if (!split || split.features.length === 0) {
                            const length = turf.length(part);
                            if (length === 0) return [];
                            const midPt = turf.along(part, length * 0.5);
                            if (turf.booleanPointInPolygon(midPt, unioned)) return [part];
                            return [];
                        }
                        
                        return split.features.filter(piece => {
                            const length = turf.length(piece);
                            if (length === 0) return false;
                            const testPt = turf.along(piece, length * 0.5);
                            return turf.booleanPointInPolygon(testPt, unioned);
                        });
                    });
                } catch (e) {
                    return [];
                }
            });

            const result = { type: 'FeatureCollection', features: clippedFeatures };
            window.__clippedHighways = result; 
            return result;
        } catch (e) {
            console.error("Highway clipping failed", e);
            return null;
        }
    }, [showHighways, displayHighwaysData, displayLayers]);

    const handleMove = (c, z, isFinal = false) => {
        setSyncCenter(c);
        setSyncZoom(z);
        if (window.__yandexMap?.map) {
            window.__yandexMap.map.setLocation({ center: c, zoom: z, duration: 0 });
            window.__yandexMap.map.update();
        }
        if (onMove && isFinal) {
            onMove([c[1], c[0]], z); 
        }
    };

    const neighborFlags = useMemo(() => {
        let flags = [];
        
        // 1. Neighbor Flags
        if (showNeighborBorders && processedNeighborsData) {
            flags = processedNeighborsData.features.map(f => {
                try {
                    const centroid = turf.centroid(f);
                    const props = f.properties || {};
                    const iso = props["ISO3166-1-Alpha-2"];
                    if (!iso) return null;
                    return {
                        id: f.id || iso,
                        pos: [centroid.geometry.coordinates[1], centroid.geometry.coordinates[0]],
                        iso: iso.toLowerCase(),
                        scale: 1
                    };
                } catch (e) { return null; }
            }).filter(Boolean);
        }

        // 2. Russia Flag (2x size) - Use pointOnFeature on largest landmass
        if (showRfborders && displayRfData && displayRfData.geometry) {
            try {
                // Find largest polygon in RF MultiPolygon (Eurasia)
                let targetFeature = displayRfData;
                if (targetFeature.geometry.type === 'MultiPolygon') {
                    const polygons = targetFeature.geometry.coordinates
                        .map(coords => {
                            try { return turf.polygon(coords); } catch(e) { return null; }
                        })
                        .filter(Boolean);
                    
                    if (polygons.length > 0) {
                        polygons.sort((a, b) => turf.area(b) - turf.area(a));
                        targetFeature = polygons[0];
                    }
                }
                
                if (targetFeature && targetFeature.geometry) {
                    const pof = turf.pointOnFeature(targetFeature);
                    flags.push({
                        id: 'rf-flag',
                        pos: [pof.geometry.coordinates[1], pof.geometry.coordinates[0]],
                        iso: 'ru',
                        scale: 2
                    });
                }
            } catch (e) { console.error("RF positioning fail", e); }
        }
        
        window.__neighborFlags = flags;
        return flags;
    }, [processedNeighborsData, showNeighborBorders, displayRfData, showRfborders]);

    const isV3 = (basemap === 'yandex_vector' || basemap === 'bw' || basemap === 'gray');

    return (
        <div className="map-view-wrapper" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' }}>
            {(isExporting && !window.__silentExport) && (
                <div style={{
                    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                    zIndex: 100000, 
                    backgroundColor: 'rgba(5, 5, 10, 1)', // Fully opaque base
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                    color: 'white', backdropFilter: 'blur(35px)'
                }}>
                    {/* Themed Accent Tint Layer */}
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundColor: accentColor || '#4EC3C6', 
                        opacity: 0.15,
                        zIndex: -1
                    }} />

                    <div className="export-spinner" style={{
                        width: '85px', height: '85px', border: '6px solid rgba(255,255,255,0.05)',
                        borderTop: `6px solid #fff`, borderRadius: '50%',
                        animation: 'spin 1.2s cubic-bezier(0.5, 0, 0.5, 1) infinite',
                        boxShadow: `0 0 50px rgba(255,255,255,0.2)`
                    }} />
                    <h2 style={{ marginTop: '40px', letterSpacing: '4px', fontWeight: '900', fontSize: '26px', textAlign: 'center', color: '#fff' }}>
                        КАРТА ФОРМИРУЕТСЯ ДЛЯ СКАЧИВАНИЯ
                    </h2>
                    <div style={{ 
                        marginTop: '20px', padding: '12px 30px', 
                        backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: '30px',
                        fontSize: '18px', color: accentColor, fontWeight: '700',
                        border: `1px solid ${accentColor}44`,
                        minWidth: '240px', textAlign: 'center',
                        letterSpacing: '1px'
                    }}>
                        {exportProgress || "Инициализация..."}
                    </div>
                    <p style={{ marginTop: '25px', fontSize: '15px', color: 'rgba(255,255,255,0.4)', maxWidth: '350px', textAlign: 'center', lineHeight: '1.6' }}>
                        Процесс генерации высокого разрешения. <br/> Пожалуйста, не закрывайте вкладку.
                    </p>
                    <style>{`
                        @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
                    `}</style>
                </div>
            )}
            <div
                className="map-rotation-shell"
                style={{
                    transform: (basemap !== 'yandex') ? `rotate(${mapRotation || 0}deg)` : 'none',
                }}
            >
                {isV3 && (
                    <YandexV3Base
                        center={syncCenter}
                        zoom={syncZoom}
                        customization={basemap === 'gray' ? yandexGrayTheme : (basemap === 'bw' ? yandexDarkTheme : yandexVectorTheme)}
                        themeId={basemap}
                    />
                )}
                <div
                    className={`map-container${isV3 ? ' yandex-basemap-active' : ''}`}
                    id="map-export-container"
                >
                    <MapContainer
                        key="main-map"
                        center={center}
                        zoom={zoom}
                        crs={L.CRS.EPSG3395}
                        style={{
                            height: '100%', width: '100%',
                            background: isV3 ? 'transparent' : 'var(--surface-color)'
                        }}
                        zoomControl={false}
                    >
                    {/* Neighbor Country Flags */}
                    {neighborFlags.map(flag => (
                        <Marker 
                            key={`flag-${flag.id}`} 
                            position={flag.pos} 
                            icon={L.divIcon({
                                className: 'country-flag-marker',
                                html: `<div style="
                                    background: white; 
                                    padding: 1.5px; 
                                    border-radius: 3px; 
                                    display: flex;
                                    align-items: center;
                                    justify-content: center;
                                    border: ${flag.scale > 1 ? '1.5px' : '1px'} solid rgba(0,0,0,0.15);
                                    width: ${24 * flag.scale}px;
                                    height: ${16 * flag.scale}px;
                                    overflow: hidden;
                                    transform: rotate(${-mapRotation || 0}deg);
                                    transform-origin: center center;
                                ">
                                    <img src="https://flagicons.lipis.dev/flags/4x3/${flag.iso}.svg" 
                                         style="width: 100%; height: 100%; object-fit: cover;" />
                                </div>`,
                                iconSize: [24 * flag.scale, 16 * flag.scale],
                                iconAnchor: [12 * flag.scale, 8 * flag.scale]
                            })} 
                        />
                    ))}

                    <MapController 
                        center={center} 
                        zoom={zoom} 
                        activeBounds={activeBounds} 
                        viewportVersion={viewportVersion}
                        onMove={handleMove} 
                        basemap={basemap} 
                    />
                    <ScaleBar />

                    {basemap === 'yandex' && (
                        <TileLayer
                            key={basemap}
                            url={TILE_LAYERS[basemap]?.url}
                            attribution={TILE_LAYERS[basemap]?.attribution}
                            crossOrigin="anonymous"
                        />
                    )}

                    {showDarkening && (() => {
                        const regionLayers = displayLayers.filter(l => l.category === 'region');
                        if (regionLayers.length === 0) return null;
                        try {
                            const world = turf.polygon([[[-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]]]);
                            let regionPolygons = [];
                            for (const rl of regionLayers) {
                                const geom = rl.geoJson?.geometry || rl.geoJson;
                                if (!geom) continue;
                                const features = geom.type === 'FeatureCollection' ? geom.features : [geom.type === 'Feature' ? geom : { type: 'Feature', properties: {}, geometry: geom }];
                                for (const f of features) {
                                    if (!f || !f.geometry) continue;
                                    try {
                                        if (f.geometry.type === 'Polygon') regionPolygons.push(turf.polygon(f.geometry.coordinates));
                                        else if (f.geometry.type === 'MultiPolygon') f.geometry.coordinates.forEach(c => regionPolygons.push(turf.polygon(c)));
                                    } catch (e) {}
                                }
                            }
                            if (regionPolygons.length === 0) return null;
                            let combined = regionPolygons[0];
                            for (let i = 1; i < regionPolygons.length; i++) {
                                if (!regionPolygons[i]) continue;
                                try { 
                                    const next = turf.union(turf.featureCollection([combined, regionPolygons[i]])); 
                                    if (next) combined = next;
                                } catch (_) {}
                            }
                            if (!combined) return null;
                            try { combined = turf.buffer(combined, 0); } catch(e) {}
                            if (!combined) return null;
                            const mask = turf.difference(turf.featureCollection([world, combined]));
                            if (!mask) return null;
                            return <GeoJSON key={`mask-${displayLayers.length}`} data={mask} style={{ fillColor: '#000', fillOpacity: 0.25, stroke: false }} interactive={false} />;
                        } catch (e) { 
                            console.error("showDarkening error:", e);
                            return null; 
                        }
                    })()}


                    {displayLayers.map((layerData, index) => {
                        const isRegion = layerData.category === 'region';
                        const labelText = layerData.name ? layerData.name.split(',')[0] : '';
                        
                        let centerLat = 0, centerLng = 0;
                        if (layerData.bounds) {
                            centerLat = (layerData.bounds[0][0] + layerData.bounds[1][0]) / 2;
                            centerLng = (layerData.bounds[0][1] + layerData.bounds[1][1]) / 2;
                        }

                        return (
                            <Fragment key={`layer-${index}`}>
                                {isRegion ? (
                                    <>
                                        {/* Thinner white solid line UNDER purple dashed line */}
                                        <GeoJSON data={layerData.geoJson} style={{ color: '#fff', weight: 3, lineCap: 'butt', fillOpacity: 0, interactive: false }} />
                                        <GeoJSON data={layerData.geoJson} style={{ color: '#b292c4', weight: 3, lineCap: 'butt', fillOpacity: 0, dashArray: '8, 4', interactive: true }} />
                                    </>
                                ) : (
                                    <GeoJSON 
                                        data={layerData.geoJson} 
                                        pointToLayer={(feature, latlng) => {
                                            return L.circleMarker(latlng, {
                                                radius: 4,
                                                fillColor: 'red',
                                                color: 'red',
                                                weight: 0,
                                                fillOpacity: 1
                                            });
                                        }}
                                        style={(feature) => {
                                            if (useKmlColors && layerData.kmlStyles) {
                                                const featureIndex = feature.properties._styleIndex ?? 0;
                                                const s = layerData.kmlStyles[featureIndex];
                                                if (s) return { 
                                                    color: s.stroke, 
                                                    weight: Math.max(s.strokeWidth, 2), 
                                                    opacity: s.strokeOpacity, 
                                                    fillColor: s.fill, 
                                                    fillOpacity: s.fillOpacity,
                                                    interactive: true
                                                };
                                            }
                                            return { 
                                                color: '#a7a9ac', 
                                                weight: 2, 
                                                fillColor: '#a7a9ac', 
                                                fillOpacity: 0.35, 
                                                interactive: true 
                                            };
                                        }} 
                                    />
                                )}
                            </Fragment>
                        );
                    })}

                    {clippedHighways && (
                        <GeoJSON 
                            key={`highways-${displayLayers.length}-${showHighways}`}
                            data={clippedHighways}
                            style={{ 
                                color: '#6d6e71', 
                                weight: 3, 
                                opacity: 1,
                                lineCap: 'round',
                                lineJoin: 'round'
                            }}
                            interactive={false}
                        />
                    )}

                    {showNeighborBorders && processedNeighborsData && (
                        <GeoJSON
                            key={`neighbors-processed-${processedNeighborsData.features.length}`}
                            data={processedNeighborsData}
                            style={{
                                color: '#a7a9ac', 
                                weight: 2, 
                                dashArray: '8, 8',
                                fillOpacity: 0,
                                interactive: false
                            }}
                        />
                    )}
                    {showRfborders && displayRfData && (
                        <GeoJSON
                            key="rf-borders-layer"
                            data={displayRfData}
                            style={{
                                color: '#b292c4',
                                weight: 4,
                                fillColor: 'transparent',
                                fillOpacity: 0
                            }}
                        />
                    )}
                    </MapContainer>
                </div>
            </div>
        </div>
    );
};

export default MapComponent;
