import { useEffect, useRef, useState } from 'react';

const YandexV3Base = ({ center, zoom, customization, themeId = 'default' }) => {
    const containerRef = useRef(null);
    const mapRef = useRef(null);
    const [ymapsLoaded, setYmapsLoaded] = useState(false);
    const [loadError, setLoadError] = useState(false);

    useEffect(() => {
        const initYmaps = () => {
            if (window.ymaps3) {
                window.ymaps3.ready.then(() => {
                    setYmapsLoaded(true);
                    setLoadError(false);
                }).catch((e) => {
                    console.error('[YandexV3] Ready Error:', e);
                    setLoadError(true);
                });
                return true;
            }
            return false;
        };

        if (initYmaps()) return;

        const scriptId = 'yandex-maps-v3-script';
        let script = document.getElementById(scriptId);

        if (!script) {
            script = document.createElement('script');
            script.id = scriptId;
            script.src = 'https://api-maps.yandex.ru/v3/?apikey=c4c4322f-c1c6-4de2-9da0-d2e658ccb409&lang=ru_RU';
            script.async = true;
            script.onload = () => {
                initYmaps();
            };
            script.onerror = (e) => {
                console.error('[YandexV3] Script load error:', e);
                setLoadError(true);
            };
            document.head.appendChild(script);
        } else {
            const check = setInterval(() => {
                if (initYmaps()) clearInterval(check);
            }, 500);
            setTimeout(() => clearInterval(check), 10000);
        }
    }, []);

    useEffect(() => {
        if (!ymapsLoaded || !containerRef.current) return;

        const { YMap, YMapDefaultSchemeLayer, YMapDefaultFeaturesLayer } = window.ymaps3;

        if (mapRef.current) {
            try { mapRef.current.destroy(); } catch (e) {}
            mapRef.current = null;
        }

        const map = new YMap(containerRef.current, {
            location: {
                center: [center[0], center[1]],
                zoom
            },
            behaviors: [],
            props: {
                canvasProps: {
                    preserveDrawingBuffer: true,
                    alpha: false,
                    antialias: true
                }
            }
        });

        const schemeLayer = new YMapDefaultSchemeLayer({ customization: customization || [] });
        const featuresLayer = new YMapDefaultFeaturesLayer({ zIndex: 1800 });

        map.addChild(schemeLayer);
        map.addChild(featuresLayer);
        mapRef.current = map;

        window.__yandexMap = {
            map,
            schemeLayer,
            activeCustomization: customization || [],
            update: () => map.update()
        };

        setTimeout(() => {
            const canvas = containerRef.current?.querySelector('canvas');
            if (canvas) {
                window.__yandexCanvas = canvas;
                window.__yandexContext = canvas.getContext('webgl2', { preserveDrawingBuffer: true })
                    || canvas.getContext('webgl', { preserveDrawingBuffer: true });
            }
        }, 1500);

        return () => {
            if (mapRef.current) {
                try {
                    mapRef.current.destroy();
                } catch (e) {}
                mapRef.current = null;
            }
        };
    }, [ymapsLoaded, themeId]);

    useEffect(() => {
        if (mapRef.current && !window.__exportActive) {
            mapRef.current.setLocation({ center: [center[0], center[1]], zoom, duration: 0 });
        }
    }, [center, zoom]);

    return (
        <div
            className="yandex-v3-container"
            style={{
                visibility: 'visible',
                opacity: 1,
                background: themeId === 'bw' ? '#000' : '#f0f0f0'
            }}
        >
            {loadError && (
                <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', background: '#222', color: '#fff', padding: '20px', borderRadius: '8px', zIndex: 2000 }}>
                    <p>Ошибка загрузки Яндекс Карт (V3)</p>
                    <button onClick={() => window.location.reload()} style={{ marginTop: '10px', background: '#ff6600', border: 'none', padding: '5px 10px', color: '#fff' }}>Обновить</button>
                </div>
            )}
            <div
                ref={containerRef}
                style={{ width: '100%', height: '100%', visibility: ymapsLoaded ? 'visible' : 'hidden' }}
                id={`yandex-v3-container-${themeId}`}
            />
        </div>
    );
};

export default YandexV3Base;
