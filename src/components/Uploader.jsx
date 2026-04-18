import { useState } from 'react';
import { Plus } from 'lucide-react';
import { kml } from '@tmcw/togeojson';
import bbox from '@turf/bbox';
import { getAntimeridianAwareBounds } from '../utils/geo';

const Uploader = ({ setLayers, layers, setActiveBounds, compact = false }) => {
    const [isDragActive, setIsDragActive] = useState(false);

    const onUpload = (geoJson, fileName) => {
        const kmlStyles = {};
        if (geoJson.features) {
            geoJson.features.forEach((f, i) => {
                const p = f.properties || {};
                f.properties._styleIndex = i;
                if (p.stroke || p.fill || p['stroke-width']) {
                    kmlStyles[i] = {
                        stroke: p.stroke || '#ffcc00',
                        fill: p.fill || p.stroke || '#ffcc00',
                        strokeWidth: parseFloat(p['stroke-width']) || 3,
                        strokeOpacity: parseFloat(p['stroke-opacity']) || 1,
                        fillOpacity: parseFloat(p['fill-opacity']) || 0.3
                    };
                }
            });
        }

        const lowerName = fileName.toLowerCase();
        const isRegion = lowerName.includes('область')
            || lowerName.includes('край')
            || lowerName.includes('республик')
            || lowerName.includes('автономный округ')
            || lowerName.includes('район');

        let calculatedBounds = null;
        try {
            calculatedBounds = getAntimeridianAwareBounds(geoJson);
            if (!calculatedBounds) {
                const b = bbox(geoJson);
                calculatedBounds = [[b[1], b[0]], [b[3], b[2]]];
            }
        } catch (e) {
            console.warn('Could not calculate bounds for KML:', e);
        }

        setLayers([
            ...layers,
            {
                name: fileName,
                category: isRegion ? 'region' : 'city',
                geoJson,
                kmlStyles: Object.keys(kmlStyles).length > 0 ? kmlStyles : null,
                id: Date.now(),
                bounds: calculatedBounds
            }
        ]);

        if (calculatedBounds) {
            setActiveBounds({ bounds: calculatedBounds, time: Date.now() });
        }
    };

    const handleFile = async (file) => {
        if (!file) return;
        const ext = file.name.split('.').pop().toLowerCase();
        if (ext !== 'kml' && ext !== 'xml') {
            console.error('Unsupported file type:', ext);
            return;
        }

        const reader = new FileReader();
        reader.onload = async (event) => {
            try {
                const kmlText = event.target.result;
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(kmlText, 'text/xml');
                const parseError = xmlDoc.getElementsByTagName('parsererror');
                if (parseError.length > 0) throw new Error('XML Parser Error');

                const geoJson = kml(xmlDoc);
                if (!geoJson.features || geoJson.features.length === 0) {
                    console.warn('В KML-файле не найдено геометрии.');
                    return;
                }

                onUpload(geoJson, file.name);
            } catch (err) {
                console.error('KML Parse Error:', err);
            }
        };
        reader.readAsText(file);
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setIsDragActive(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) handleFile(e.dataTransfer.files[0]);
    };

    const handleChange = (e) => {
        if (e.target.files && e.target.files[0]) handleFile(e.target.files[0]);
    };

    if (compact) {
        return (
            <label className="compact-uploader-dashed" style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
                cursor: 'pointer',
                padding: '10px 14px',
                borderRadius: '999px',
                border: '1px dashed rgba(255,255,255,0.35)',
                transition: 'all 0.2s',
                background: 'rgba(255,255,255,0.02)',
                flex: 1
            }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '20px', height: '20px', border: '1px solid rgba(255,255,255,0.35)', borderRadius: '6px' }}>
                    <Plus size={11} color="var(--text-secondary)" />
                </div>
                <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Добавить KML</span>
                <input type="file" accept=".kml,.xml" onChange={handleChange} style={{ display: 'none' }} />
            </label>
        );
    }

    return (
        <label
            className={`dropzone ${isDragActive ? 'active' : ''}`}
            onDrop={handleDrop}
            onDragOver={(e) => { e.preventDefault(); setIsDragActive(true); }}
            onDragLeave={() => setIsDragActive(false)}
            style={{ cursor: 'pointer' }}
        >
            <div style={{ padding: '2px 6px', border: '1px solid var(--text-secondary)', borderRadius: '6px', marginBottom: '4px' }}>
                <Plus size={14} style={{ display: 'block' }} color="var(--text-secondary)" />
            </div>
            <span style={{ fontSize: '0.85rem', fontWeight: 600 }}>Добавить файл KML</span>
            <input
                type="file"
                accept=".kml,.xml"
                onChange={handleChange}
                style={{ display: 'none' }}
            />
        </label>
    );
};

export default Uploader;
