import saveAs from 'file-saver';
import L from 'leaflet';
import * as turf from '@turf/turf';
import compassSrc from '../../custom/compass.svg';

/**
 * GeoViewer Export Engine v70 (Optimized Print)
 * 1. Pre-Rotated Raster: Map is rotated and cropped to artboard dimensions on high-res canvas.
 * 2. Optimized Size: JPEG 92% compression for all themes, reduces file size from 260MB to ~40-80MB.
 * 3. Aligned Vectors: Coordinates are projected directly to the rotated artboard space.
 * 4. Scale 6.5: High resolution (8K+) optimized for professional plotter performance.
 */
export const exportToSVG = async (map, layers, showRfborders, showNeighborBorders, showHighways, showDarkening, rfData, neighborsData, mapRotation, useKmlColors, accentColor = '#ff66d6') => {
    console.log("Starting Export v70 (Optimized Print)...");
    const exportHighways = showHighways;
    window.__exportActive = true; 
    window.__silentExport = false;
    window.__exportProgressString = "Запуск...";
    window.dispatchEvent(new CustomEvent('exportToggle'));

    const currentBasemap = window.__activeBasemap || 'yandex';
    const isVectorTheme = ['yandex_vector', 'bw', 'gray'].includes(currentBasemap);
    const shellRotation = (() => {
        try {
            const shell = document.querySelector('.map-rotation-shell');
            const inlineTransform = shell?.style?.transform || '';
            const match = inlineTransform.match(/rotate\(([-\d.]+)deg\)/i);
            if (match) return Number(match[1]) || 0;
        } catch (e) {}
        return null;
    })();
    const rotation = shellRotation ?? (Number.isFinite(Number(mapRotation)) ? Number(mapRotation) : 0);
    
    const zoom = map.getZoom();
    const center = map.getCenter();
    const viewW = window.innerWidth;
    const viewH = window.innerHeight;

    // v70: Optimized scale 6.5 (Still ultra-res, but much lighter for Illustrator)
    // v71: Ultra-High Fidelity Scale 8.0
    const exportScale = 8.0; 
    const exportMargin = 1.05; 
    const maxDim = Math.max(viewW, viewH);
    let totalScale = exportScale; 
    
    const physicalEdgeNeeded = maxDim * totalScale * 1.6; 
    const PHYSICAL_LIMIT = 15500; // Increased limit for Scale 8.0
    if (physicalEdgeNeeded > PHYSICAL_LIMIT) {
        totalScale *= (PHYSICAL_LIMIT / physicalEdgeNeeded);
    }
    
    const finalW = Math.round(viewW * totalScale);
    const finalH = Math.round(viewH * totalScale);
    const sqBufferSide = Math.ceil(maxDim * totalScale * 1.6); 

    const fetchTile = (url) => {
        return new Promise((resolve) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = () => resolve(null);
            img.src = url;
        });
    };

    const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()));
    const loadText = async (url) => {
        const res = await fetch(url);
        return await res.text();
    };

    let originalCustomization = [];
    let mapInstance = null;
    let compassSvgMarkup = '';

    try {
        compassSvgMarkup = await loadText(compassSrc);
    } catch (e) {
        console.warn('Export compass load failed:', e);
    }

    try {
        const composite = document.createElement('canvas');
        composite.width = sqBufferSide;
        composite.height = sqBufferSide;
        const ctx = composite.getContext('2d');
        
        ctx.fillStyle = (currentBasemap === 'bw' || currentBasemap === 'gray') ? '#000' : '#fff';
        ctx.fillRect(0, 0, sqBufferSide, sqBufferSide);
        
        ctx.imageSmoothingEnabled = false;
        ctx.imageSmoothingQuality = 'high';

        if (isVectorTheme) {
            const v3Container = document.querySelector('.yandex-v3-container');
            if (v3Container && window.__yandexMap && window.__yandexMap.map) {
                mapInstance = window.__yandexMap.map;
                originalCustomization = window.__yandexMap.activeCustomization || [];

                // v71: Increased road scale to 2.2 to match Scale 8.0 resolution
                const thickenedCustomization = [
                    ...originalCustomization,
                    { 
                        tags: { any: ["road", "water", "railway", "transit", "admin", "boundary", "landcover", "building", "landscape"] }, 
                        stylers: [{ scale: 2.2 }] 
                    }
                ];
                
                if (window.__yandexMap.schemeLayer) {
                    window.__yandexMap.schemeLayer.update({ customization: thickenedCustomization });
                }
                
                const originalStyle = v3Container.getAttribute('style');
                const originalCenter = mapInstance._props?.location?.center || [center.lng, center.lat];
                const originalZoom = mapInstance._props?.location?.zoom || zoom;
                
                v3Container.style.position = 'fixed';
                v3Container.style.top = '0';
                v3Container.style.left = '0'; 
                v3Container.style.opacity = '0.1';
                v3Container.style.zIndex = '-9999';

                await new Promise(res => setTimeout(res, 1000));
                
                const CAPTURE_ZOOM = zoom + 2;
                const ZOOM_OFFSET_FACTOR = 4; 
                const v3W_px = 4096; 
                
                // v71: SEAM FIX - Use Math.ceil and integer steps
                const actualTileSize = Math.ceil(v3W_px * (totalScale / ZOOM_OFFSET_FACTOR));
                const gridX = Math.ceil(sqBufferSide / actualTileSize);
                const gridY = Math.ceil(sqBufferSide / actualTileSize);
                const totalTilesCount = gridX * gridY;
                
                v3Container.style.width = v3W_px + 'px';
                v3Container.style.height = v3W_px + 'px';
                v3Container.style.margin = '0';
                v3Container.style.transform = 'none';

                const centerP_CAP = map.project(center, CAPTURE_ZOOM);
                const geoOffset = (px) => px / (totalScale / ZOOM_OFFSET_FACTOR);
                const topLeftP_CAP = {
                    x: centerP_CAP.x - geoOffset(sqBufferSide / 2), 
                    y: centerP_CAP.y - geoOffset(sqBufferSide / 2)
                };

                for (let row = 0; row < gridY; row++) {
                    for (let col = 0; col < gridX; col++) {
                        const currentTileIndex = row * gridX + col + 1;
                        window.__exportProgressString = `Рендерим часть ${currentTileIndex} из ${totalTilesCount}...`;
                        window.dispatchEvent(new CustomEvent('exportToggle'));
                        
                        const tileP_CAP = {
                            x: topLeftP_CAP.x + (col * v3W_px) + (v3W_px / 2),
                            y: topLeftP_CAP.y + (row * v3W_px) + (v3W_px / 2)
                        };
                        const tileCoords = map.unproject([tileP_CAP.x, tileP_CAP.y], CAPTURE_ZOOM);
                        
                        const themeDelayFactor = (currentBasemap === 'gray') ? 3.0 : 1.0;
                        const moveWait = Math.floor(500 * themeDelayFactor);
                        const renderWait = Math.floor(1000 * themeDelayFactor);

                mapInstance.setLocation({ center: [tileCoords.lng, tileCoords.lat], zoom: CAPTURE_ZOOM, duration: 0 });
                await new Promise(res => setTimeout(res, moveWait)); 
                mapInstance.update();
                await new Promise(res => setTimeout(res, renderWait)); 
                mapInstance.update();
                await nextFrame();
                await nextFrame();
                
                const canvases = v3Container.querySelectorAll('canvas');
                let tileC = null;
                for (const c of canvases) {
                             const glT = c.getContext('webgl2', {preserveDrawingBuffer: true}) || c.getContext('webgl', {preserveDrawingBuffer: true});
                             if (glT) { tileC = c; break; }
                        }

                        if (tileC) {
                            const glTile = tileC.getContext('webgl2', {preserveDrawingBuffer: true}) || tileC.getContext('webgl', {preserveDrawingBuffer: true});
                            if (!glTile) continue;
                            const tw = glTile.drawingBufferWidth, th = glTile.drawingBufferHeight;
                            const pix = new Uint8Array(tw * th * 4);
                            glTile.readPixels(0, 0, tw, th, glTile.RGBA, glTile.UNSIGNED_BYTE, pix);
                            const chunkCvs = document.createElement('canvas');
                            chunkCvs.width = tw; chunkCvs.height = th;
                            const chCtx = chunkCvs.getContext('2d');
                            const imgData = chCtx.createImageData(tw, th);
                            for (let y = 0; y < th; y++) {
                                const srcY = (th - 1 - y) * tw * 4;
                                const destY = y * tw * 4;
                                imgData.data.set(pix.subarray(srcY, srcY + tw * 4), destY);
                            }
                            chCtx.putImageData(imgData, 0, 0);
                            
                            const drawX = Math.round(col * actualTileSize);
                            const drawY = Math.round(row * actualTileSize);
                            ctx.drawImage(chunkCvs, drawX, drawY, actualTileSize, actualTileSize);
                        }
                    }
                }
                v3Container.setAttribute('style', originalStyle);
                mapInstance.setLocation({ center: originalCenter, zoom: originalZoom, duration: 0 });
            }
        } else {
            console.log("Export v70: Raster Mode...");
            const CAPTURE_ZOOM = zoom + 1;
            const ZOOM_OFFSET_FACTOR = 2; 
            const pixCenterAtZoom = map.project(center, CAPTURE_ZOOM);
            const pixTopLeftAtZoom = { 
                x: pixCenterAtZoom.x - (sqBufferSide / 2) / (totalScale / ZOOM_OFFSET_FACTOR), 
                y: pixCenterAtZoom.y - (sqBufferSide / 2) / (totalScale / ZOOM_OFFSET_FACTOR) 
            };
            const minT = { x: Math.floor(pixTopLeftAtZoom.x / 256), y: Math.floor(pixTopLeftAtZoom.y / 256) };
            const maxT = { x: Math.floor((pixTopLeftAtZoom.x + sqBufferSide / (totalScale / ZOOM_OFFSET_FACTOR)) / 256), y: Math.floor((pixTopLeftAtZoom.y + sqBufferSide / (totalScale / ZOOM_OFFSET_FACTOR)) / 256) };
            const urlTpl = 'https://core-renderer-tiles.maps.yandex.net/tiles?l=map&x={x}&y={y}&z={z}&scale=2&lang=ru_RU';
            
            const tilesToFetch = [];
            for (let tx = minT.x; tx <= maxT.x; tx++) {
                for (let ty = minT.y; ty <= maxT.y; ty++) {
                    tilesToFetch.push({ tx, ty });
                }
            }

            const BATCH_SIZE = 12;
            for (let i = 0; i < tilesToFetch.length; i += BATCH_SIZE) {
                const batch = tilesToFetch.slice(i, i + BATCH_SIZE);
                await Promise.all(batch.map(async (tile) => {
                        const url = urlTpl.replace('{x}', tile.tx).replace('{y}', tile.ty).replace('{z}', CAPTURE_ZOOM);
                        const img = await fetchTile(url);
                        if (img) {
                            const drawX = Math.round((tile.tx * 256 - pixTopLeftAtZoom.x) * (totalScale / ZOOM_OFFSET_FACTOR));
                            const drawY = Math.round((tile.ty * 256 - pixTopLeftAtZoom.y) * (totalScale / ZOOM_OFFSET_FACTOR));
                            const drawS = Math.round((256 * totalScale) / ZOOM_OFFSET_FACTOR);
                            ctx.drawImage(img, drawX, drawY, drawS, drawS);
                        }
                    }));
                }
        }

        // v70: Pre-rotate on canvas to CROPPING strictly to artboard size.
        // This eliminates the massive oversized image in the SVG.
        const croppedCanvas = document.createElement('canvas');
        croppedCanvas.width = finalW;
        croppedCanvas.height = finalH;
        const sctx = croppedCanvas.getContext('2d');
        sctx.translate(finalW / 2, finalH / 2);
        sctx.rotate(rotation * Math.PI / 180);
        sctx.drawImage(composite, -sqBufferSide/2, -sqBufferSide/2);

        // v71: Ultra-High-Quality JPEG 100%
        const finalMasterImg = croppedCanvas.toDataURL('image/jpeg', 1.0);
        
        const centerP = map.project(center, zoom);
        const angleRad = rotation * Math.PI / 180;
        const getP = (lat, lon) => {
            const p = map.project([lat, lon], zoom);
            let rx = (p.x - centerP.x) * totalScale;
            let ry = (p.y - centerP.y) * totalScale;
            // Rotate coordinates to match the pre-rotated canvas
            const nx = rx * Math.cos(angleRad) - ry * Math.sin(angleRad);
            const ny = rx * Math.sin(angleRad) + ry * Math.cos(angleRad);
            return { x: nx + finalW / 2, y: ny + finalH / 2 };
        };

        const drawGeo = (geoJson, isRegion = false, ls = null, customStyle = null) => {
            if (!geoJson) return { path: '', stencilHoles: '' };
            let path = '', stencilHoles = '';
            const fs = geoJson.features || (geoJson.type === 'Feature' ? [geoJson] : (geoJson.type === 'FeatureCollection' ? [] : [ { type: 'Feature', geometry: geoJson, properties: {} } ]));
            const processGeom = (geom, feature) => {
                if (!geom) return;
                const type = geom.type, coords = geom.coordinates;
                const featureIndex = fs.indexOf(feature);
                const proc = (ring, isStencil = false) => {
                    let d = '';
                    ring.forEach((pt, i) => {
                        const p = getP(pt[1], pt[0]);
                        d += (i === 0 ? 'M' : 'L') + `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                    });
                    if (isStencil) stencilHoles += d + 'Z ';
                    else {
                        if (isRegion) {
                            const baseW = 1.6 * totalScale;
                            path += `<path d="${d}Z" fill="none" stroke="#ffffff" stroke-width="${baseW}" stroke-linejoin="round" />`;
                            path += `<path d="${d}Z" fill="none" stroke="#b292c4" stroke-width="${baseW}" stroke-linejoin="round" stroke-dasharray="${8 * totalScale},${4 * totalScale}" />`;
                        } else if (customStyle && customStyle.dash) {
                            const baseW = 1.2 * totalScale;
                            path += `<path d="${d}Z" fill="none" stroke="${customStyle.color}" stroke-width="${baseW}" stroke-linejoin="round" stroke-dasharray="${8 * totalScale},${8 * totalScale}" />`;
                        } else {
                            let stroke = "#a7a9ac", fill = "#a7a9ac", fillOpacity = "0.35", strokeW = 1.6 * totalScale;
                            if (useKmlColors && ls && ls[featureIndex]) {
                                const s = ls[featureIndex];
                                stroke = s.stroke || stroke;
                                fill = s.fill || "none";
                                fillOpacity = fill === "none" ? "0" : (s.fillOpacity || "1");
                                strokeW = (s.strokeWidth || 3) * 0.5 * totalScale;
                            }
                            path += `<path d="${d}Z" fill="${fill}" fill-opacity="${fillOpacity}" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" />`;
                        }
                    }
                };
                if (type === 'Polygon') { proc(coords[0], false); if (isRegion) proc(coords[0], true); }
                else if (type === 'MultiPolygon') { coords.forEach(p => { proc(p[0], false); if (isRegion) proc(p[0], true); }); }
                else if (type === 'LineString' || type === 'MultiLineString') {
                    const lineCoords = type === 'MultiLineString' ? coords : [coords];
                    lineCoords.forEach(lines => {
                        let d = '';
                        lines.forEach((pt, i) => {
                            const p = getP(pt[1], pt[0]);
                            d += (i === 0 ? 'M' : 'L') + `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
                        });
                        let stroke = "#d1d1d1", strokeW = 1.5 * totalScale;
                        if (customStyle) {
                            stroke = customStyle.color || stroke;
                            strokeW = (customStyle.weight || 1.5) * 0.5 * totalScale;
                        } else if (useKmlColors && ls && ls[featureIndex]) {
                            const s = ls[featureIndex];
                            stroke = s.stroke || stroke;
                            strokeW = (s.strokeWidth || 3) * 0.5 * totalScale;
                        }
                        path += `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-linejoin="round" stroke-linecap="round" />`;
                    });
                } else if (type === 'Point' || type === 'MultiPoint') {
                    const pointCoords = type === 'MultiPoint' ? coords : [coords];
                    pointCoords.forEach(pt => {
                        const p = getP(pt[1], pt[0]);
                        const r = 5 * totalScale;
                        path += `<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${r.toFixed(1)}" fill="red" />`;
                    });
                } else if (type === 'GeometryCollection') { geom.geometries.forEach(g => processGeom(g, feature)); }
            };
            fs.forEach(f => processGeom(f.geometry || f, f));
            return { path, stencilHoles };
        };

        let layerPaths = '', darkenMaskPaths = '';
        if (layers) { layers.forEach(l => { const res = drawGeo(l.geoJson, l.category === 'region', l.kmlStyles); layerPaths += res.path; darkenMaskPaths += res.stencilHoles; }); }
        if (showRfborders && rfData) { const res = drawGeo(rfData, true); layerPaths += res.path; darkenMaskPaths += res.stencilHoles; }
        if (showNeighborBorders && neighborsData) {
            const res = drawGeo(neighborsData, false, null, { color: '#a7a9ac', dash: true });
            layerPaths += res.path;
            darkenMaskPaths += res.stencilHoles;
        }

        if (exportHighways && window.__clippedHighways) {
            const res = drawGeo(window.__clippedHighways, false, null, { color: '#6d6e71', weight: 3 });
            layerPaths += res.path;
        }

        let flagPaths = '';
        if ((showNeighborBorders || showRfborders) && window.__neighborFlags) {
            window.__exportProgressString = "Подготовка флагов...";
            window.dispatchEvent(new CustomEvent('exportToggle'));

            // Helper to fetch and convert flag to data URL for absolute compatibility
            const getFlagData = (flag) => {
                return new Promise((resolve) => {
                    const img = new Image();
                    img.crossOrigin = "anonymous";
                    img.onload = () => {
                        const canvas = document.createElement('canvas');
                        canvas.width = 24 * 8; // Match high-res scale (192px width)
                        canvas.height = 16 * 8;
                        const ctx = canvas.getContext('2d');
                        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                        resolve(canvas.toDataURL('image/png'));
                    };
                    img.onerror = () => resolve(null);
                    img.src = `https://flagicons.lipis.dev/flags/4x3/${flag.iso}.svg`;
                });
            };

            const flagDataMap = {};
            const uniqueIsos = [...new Set(window.__neighborFlags.map(f => f.iso))];
            await Promise.all(uniqueIsos.map(async iso => {
                const data = await getFlagData({ iso });
                if (data) flagDataMap[iso] = data;
            }));

            window.__neighborFlags.forEach(flag => {
                const fscale = flag.scale || 1;
                const p = getP(flag.pos[0], flag.pos[1]);
                const fw = 24 * fscale * totalScale, fh = 16 * fscale * totalScale;
                const borderW = (fscale > 1 ? 1.5 : 1) * totalScale;
                const dataUrl = flagDataMap[flag.iso];
                
                if (dataUrl) {
                    flagPaths += `
                        <g transform="translate(${p.x - fw/2}, ${p.y - fh/2})">
                            <rect x="${-borderW/2}" y="${-borderW/2}" width="${fw + borderW}" height="${fh + borderW}" fill="white" rx="${2 * fscale * totalScale}" />
                            <image width="${fw}" height="${fh}" xlink:href="${dataUrl}" href="${dataUrl}" />
                        </g>
                    `;
                }
            });
        }

        const bgColor = (currentBasemap === 'bw' || currentBasemap === 'gray') ? '#000' : '#fff';
        const compassSize = 84 * totalScale;
        const compassX = 16 * totalScale;
        const compassY = (finalH - (16 + 84) * totalScale);
        const compassCenterX = compassX + compassSize / 2;
        const compassCenterY = compassY + compassSize / 2;
        const scaleX = 112 * totalScale;
        const scaleY = (finalH - (22 + 26) * totalScale);
        const scaleWidth = Math.round(96 * totalScale);
        const scaleLabelFontSize = 8 * totalScale;
        const scaleLabelY = 18 * totalScale;
        const compassInner = compassSvgMarkup
            ? compassSvgMarkup
                .replace(/<\?xml[\s\S]*?\?>/i, '')
                .replace(/<svg[^>]*>/i, '')
                .replace(/<\/svg>\s*$/i, '')
                .replace(/<style[\s\S]*?<\/style>/i, '')
                .replace(/\sclass="st0"/g, '')
            : '';

        let darkeningPath = '';
        if (showDarkening && Array.isArray(layers) && layers.length > 0) {
            try {
                const polygonFeatures = [];
                const collectPolygons = (geoJson) => {
                    if (!geoJson) return;
                    const features = geoJson.type === 'FeatureCollection'
                        ? geoJson.features
                        : [geoJson.type === 'Feature' ? geoJson : { type: 'Feature', geometry: geoJson, properties: {} }];

                    features.forEach((feature) => {
                        const geometry = feature?.geometry || feature;
                        if (!geometry) return;
                        if (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon') {
                            polygonFeatures.push({
                                type: 'Feature',
                                properties: feature?.properties || {},
                                geometry
                            });
                        }
                    });
                };

                layers.forEach((layer) => collectPolygons(layer?.geoJson));

                if (polygonFeatures.length > 0) {
                    let combined = polygonFeatures[0];
                    for (let i = 1; i < polygonFeatures.length; i++) {
                        try {
                            const next = turf.union(turf.featureCollection([combined, polygonFeatures[i]]));
                            if (next) combined = next;
                        } catch (e) {}
                    }

                    if (combined) {
                        try { combined = turf.buffer(combined, 0); } catch (e) {}
                    }

                    if (combined) {
                        const combinedMask = drawGeo(combined, true);
                        const pad = Math.max(finalW, finalH) * 2;
                        const outerRect = `M${-pad},${-pad} L${finalW + pad},${-pad} L${finalW + pad},${finalH + pad} L${-pad},${finalH + pad} Z`;
                        darkeningPath = `<path d="${outerRect} ${combinedMask.stencilHoles}" fill="black" fill-opacity="0.25" fill-rule="evenodd" />`;
                    }
                }
            } catch (e) {
                console.error('Darkening export mask failed:', e);
            }
        }

        const compassVector = compassInner ? `
            <svg x="${compassX.toFixed(1)}" y="${compassY.toFixed(1)}" width="${compassSize.toFixed(1)}" height="${compassSize.toFixed(1)}" viewBox="0 0 468.6 501.4" preserveAspectRatio="xMidYMid meet" transform="rotate(${rotation.toFixed(2)} ${compassCenterX.toFixed(1)} ${compassCenterY.toFixed(1)})">
              <g fill="#111318" stroke="none">
                ${compassInner}
              </g>
            </svg>
        ` : '';

        const scaleVector = `
            <g transform="translate(${scaleX.toFixed(1)}, ${scaleY.toFixed(1)})">
              <path d="M0,12 H${scaleWidth}" fill="none" stroke="#111318" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"/>
              <path d="M0,12 V0" fill="none" stroke="#111318" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"/>
              <path d="M${scaleWidth},12 V0" fill="none" stroke="#111318" stroke-width="2.2" stroke-linecap="square" stroke-linejoin="miter"/>
              <text x="0" y="${scaleLabelY.toFixed(1)}" font-family="Inter, Arial, sans-serif" font-size="${scaleLabelFontSize.toFixed(1)}" font-weight="600" fill="#111318">${window.__mapScaleLabel || ''}</text>
            </g>
        `;
        
        // v70: Clean SVG. No group rotation here because it's already burnt into pixels and coordinates.
        // This makes the file much more compatible and light.
        const finalSVG = `
          <svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${finalW}" height="${finalH}" viewBox="0 0 ${finalW} ${finalH}" style="image-rendering: auto;">
            <defs>
                <clipPath id="artboardClip"><rect width="${finalW}" height="${finalH}" /></clipPath>
            </defs>
            <rect width="100%" height="100%" fill="${bgColor}" />
            <g clip-path="url(#artboardClip)">
                <image x="0" y="0" width="${finalW}" height="${finalH}" xlink:href="${finalMasterImg}" href="${finalMasterImg}" />
                ${darkeningPath}
                ${layerPaths}
                ${flagPaths}
                ${compassVector}
                ${scaleVector}
            </g>
          </svg>
        `.trim();

        saveAs(new Blob([finalSVG], { type: 'image/svg+xml' }), `geoviewer-v70-opt-${Date.now()}.svg`);
        
    } catch (e) {
        console.error("Critical Export Failure v70:", e);
    } finally {
        if (window.__yandexMap && window.__yandexMap.schemeLayer && originalCustomization) {
            window.__yandexMap.schemeLayer.update({ customization: originalCustomization });
        }
        window.__exportActive = false;
        window.dispatchEvent(new CustomEvent('exportToggle'));
    }
};
