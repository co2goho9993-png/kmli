import { useEffect, useMemo, useRef, useState } from 'react';
import {
    ChevronUp,
    Download,
    FolderOpen,
    Layers3,
    RotateCcw,
    Save,
    Search,
    Trash2
} from 'lucide-react';
import Uploader from './Uploader';
import { exportToSVG } from '../utils/export';
import { loadProject, saveProject } from '../utils/project';
import compassSrc from '../../custom/compass.svg';
import russiaBorderIcon from '../../custom/russia_border.svg?raw';
import bordersIcon from '../../custom/borders.svg?raw';
import darkingIcon from '../../custom/darking.svg?raw';
import roadsIcon from '../../custom/roads.svg?raw';
import coatOfArmsSrc from '../assets/coat_of_arms.png';

const SWATCHES = ['#ff66d6', '#ff5f7a', '#ff8f3d', '#ffd24d', '#63d98a', '#4ec8b8', '#53b6ff', '#9a77ff', '#d86bff', '#ff79c7'];

const MAP_TYPES = [
    { key: 'yandex', label: 'Базовая' },
    { key: 'yandex_vector', label: 'Чистая' },
    { key: 'bw', label: 'Ночная' },
    { key: 'gray', label: 'Серая' }
];

const layersLabel = (layer) => (layer.category === 'region' ? 'Регион' : 'Объект');

const normalizeRotation = (value) => {
    const next = Number(value) || 0;
    return ((next % 360) + 360) % 360;
};

const hexToRgb = (hex) => {
    const value = hex.replace('#', '').trim();
    const expanded = value.length === 3
        ? value.split('').map((char) => char + char).join('')
        : value;
    const parsed = Number.parseInt(expanded, 16);
    if (Number.isNaN(parsed)) return [255, 102, 214];
    return [
        (parsed >> 16) & 255,
        (parsed >> 8) & 255,
        parsed & 255
    ];
};

const mixWithWhite = (hex, ratio = 0.14) => {
    const [r, g, b] = hexToRgb(hex);
    const mix = (channel) => Math.round(channel + (255 - channel) * ratio);
    return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
};

const prepareInlineSvg = (markup) => markup
    .replace(/<\?xml[\s\S]*?\?>/g, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/stroke:\s*#16191b/gi, 'stroke: currentColor')
    .replace(/fill:\s*#16191b/gi, 'fill: currentColor')
    .replace(/stroke="#16191b"/gi, 'stroke="currentColor"')
    .replace(/fill="#16191b"/gi, 'fill="currentColor"');

const SvgIcon = ({ markup, className = '' }) => (
    <span
        className={className}
        aria-hidden="true"
        dangerouslySetInnerHTML={{ __html: prepareInlineSvg(markup) }}
    />
);

const UIOverlay = ({
    basemap,
    setBasemap,
    showRfborders,
    setShowRfborders,
    showDarkening,
    setShowDarkening,
    layers,
    setLayers,
    mapCenter,
    setMapCenter,
    mapZoom,
    setMapZoom,
    mapRotation,
    setMapRotation,
    setViewportVersion,
    onSearchRegion,
    setActiveBounds,
    useKmlColors,
    setUseKmlColors,
    showNeighborBorders,
    setShowNeighborBorders,
    showHighways,
    setShowHighways,
    accentColor,
    setAccentColor
}) => {
    const [searchValue, setSearchValue] = useState('');
    const [searchSuggestions, setSearchSuggestions] = useState([]);
    const [isSearching, setIsSearching] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [isDraggingDial, setIsDraggingDial] = useState(false);
    const [isEditingRotation, setIsEditingRotation] = useState(false);
    const [rotationDraft, setRotationDraft] = useState('');
    const dialRef = useRef(null);
    const rotationPointerRef = useRef({ startAngle: 0, startRotation: 0 });
    const loadInputRef = useRef(null);
    const suppressSuggestionFetchRef = useRef(false);

    useEffect(() => {
        const root = document.documentElement;
        root.style.setProperty('--accent-color', accentColor);
        const [r, g, b] = hexToRgb(accentColor);
        root.style.setProperty('--accent-rgb', `${r}, ${g}, ${b}`);
        root.style.setProperty('--accent-hover', mixWithWhite(accentColor, 0.14));
        root.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.34)`);
        root.style.setProperty('--accent-glow-strong', `rgba(${r}, ${g}, ${b}, 0.55)`);
    }, [accentColor]);

    const isRotationLocked = basemap === 'yandex';

    useEffect(() => {
        if (isRotationLocked && mapRotation !== 0) {
            setMapRotation(0);
        }
    }, [isRotationLocked, mapRotation, setMapRotation]);

    const activeLayers = useMemo(() => layers || [], [layers]);

    const applyLoadedProject = (data) => {
        if (!data || typeof data !== 'object') return;
        if (data.basemap) setBasemap(data.basemap);
        if (Array.isArray(data.mapCenter) && data.mapCenter.length === 2) setMapCenter(data.mapCenter);
        if (typeof data.mapZoom === 'number') setMapZoom(data.mapZoom);
        setShowRfborders(Boolean(data.showRfborders));
        setShowDarkening(data.showDarkening !== false);
        setMapRotation(normalizeRotation(data.mapRotation));
        setUseKmlColors(data.useKmlColors !== false);
        setShowNeighborBorders(Boolean(data.showNeighborBorders));
        setShowHighways(Boolean(data.showHighways));
        if (typeof data.accentColor === 'string' && data.accentColor.trim()) setAccentColor(data.accentColor);
        if (Array.isArray(data.layers)) setLayers(data.layers);
        setViewportVersion((v) => v + 1);

        const firstBoundsLayer = (data.layers || []).find((layer) => Array.isArray(layer?.bounds) && layer.bounds.length === 2);
        if (firstBoundsLayer?.bounds) {
            setActiveBounds({ bounds: firstBoundsLayer.bounds, time: Date.now() });
        }
    };

    const handleSearch = () => {
        const value = searchValue.trim();
        if (!value) return;
        suppressSuggestionFetchRef.current = true;
        setSearchSuggestions([]);
        onSearchRegion(value);
    };

    useEffect(() => {
        if (suppressSuggestionFetchRef.current) {
            suppressSuggestionFetchRef.current = false;
            setSearchSuggestions([]);
            return undefined;
        }

        const value = searchValue.trim();
        if (value.length < 2) {
            setSearchSuggestions([]);
            return undefined;
        }

        const controller = new AbortController();
        const timer = window.setTimeout(async () => {
            try {
                setIsSearching(true);
                const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(value)}&format=jsonv2&addressdetails=1&limit=6&accept-language=ru`;
                const res = await fetch(url, { signal: controller.signal });
                const data = await res.json();
                if (!Array.isArray(data)) return;

                const suggestions = data
                    .filter((item) => item?.display_name)
                    .map((item) => ({
                        label: item.display_name.split(',')[0],
                        fullName: item.display_name
                    }))
                    .filter((item, index, arr) => arr.findIndex((candidate) => candidate.label === item.label) === index)
                    .slice(0, 5);

                setSearchSuggestions(suggestions);
            } catch (error) {
                if (error?.name !== 'AbortError') {
                    console.error('Search suggestions failed:', error);
                }
            } finally {
                setIsSearching(false);
            }
        }, 250);

        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [searchValue]);

    const handleSearchKeyDown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleSearch();
        }
    };

    const handleSave = () => {
        saveProject({
            basemap,
            mapCenter,
            mapZoom,
            layers,
            showRfborders,
            showDarkening,
            mapRotation,
            useKmlColors,
            showNeighborBorders,
            showHighways,
            accentColor
        });
    };

    const handleLoad = async (file) => {
        if (!file) return;
        try {
            await loadProject(file, applyLoadedProject);
        } catch (error) {
            console.error('Failed to load project:', error);
            alert('Не удалось загрузить проект.');
        } finally {
            if (loadInputRef.current) loadInputRef.current.value = '';
        }
    };

    const handleExport = async () => {
        const map = window.__leafletMap;
        if (!map) {
            alert('Карта ещё не готова.');
            return;
        }

        await exportToSVG(
            map,
            layers,
            showRfborders,
            showNeighborBorders,
            showHighways,
            showDarkening,
            window.__activeLayers?.rfData || null,
            window.__activeLayers?.neighborsData || null,
            mapRotation,
            useKmlColors,
            accentColor
        );
    };

    const getDialAngle = (clientX, clientY) => {
        const dial = dialRef.current;
        if (!dial) return 0;
        const rect = dial.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        return Math.atan2(dy, dx) * (180 / Math.PI);
    };

    const startDialDrag = (e) => {
        e.preventDefault();
        setIsEditingRotation(false);
        setIsDraggingDial(true);
        rotationPointerRef.current = {
            startAngle: getDialAngle(e.clientX, e.clientY),
            startRotation: normalizeRotation(mapRotation)
        };
    };

    useEffect(() => {
        const onMove = (e) => {
            if (!isDraggingDial) return;
            const currentAngle = getDialAngle(e.clientX, e.clientY);
            const rawDelta = currentAngle - rotationPointerRef.current.startAngle;
            const delta = ((rawDelta + 540) % 360) - 180;
            setMapRotation(normalizeRotation(rotationPointerRef.current.startRotation + delta));
        };
        const onUp = () => setIsDraggingDial(false);
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
        window.addEventListener('pointercancel', onUp);
        return () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
            window.removeEventListener('pointercancel', onUp);
        };
    }, [isDraggingDial]);

    const openRotationEditor = () => {
        setRotationDraft(String(Math.round(mapRotation)));
        setIsEditingRotation(true);
    };

    const commitRotationDraft = () => {
        const parsed = Number(rotationDraft);
        if (!Number.isNaN(parsed)) {
            setMapRotation(normalizeRotation(parsed));
        }
        setIsEditingRotation(false);
    };

    return (
        <>
        <aside className={`controls-panel ${collapsed ? 'collapsed' : ''}`}>
            {collapsed && (
                <>
                    <div className="controls-panel__collapsed-top">
                        <img className="brand-lockup__logo" src={coatOfArmsSrc} alt="" />
                        <Uploader setLayers={setLayers} layers={layers} setActiveBounds={setActiveBounds} compact />
                        <button
                            className="header-toggle-btn"
                            type="button"
                            onClick={() => setCollapsed((value) => !value)}
                            aria-label="Развернуть панель"
                        >
                            <ChevronUp size={18} style={{ transform: 'rotate(180deg)' }} />
                        </button>
                    </div>
                    <button className="export-btn export-btn--compact" type="button" onClick={handleExport}>
                        <Download size={18} />
                        <span>Экспорт карты</span>
                    </button>
                </>
            )}
            <div className="controls-panel__header">
                <div className="brand-lockup">
                    <img className="brand-lockup__logo" src={coatOfArmsSrc} alt="" />
                    <div className="brand-lockup__text">
                        <div className="brand-lockup__title">KML-ИНФОРМ</div>
                        <div className="accent-swatches">
                            {SWATCHES.map((swatch) => (
                                <button
                                    key={swatch}
                                    className={`accent-swatch ${accentColor === swatch ? 'active' : ''}`}
                                    style={{ backgroundColor: swatch }}
                                    onClick={() => setAccentColor(swatch)}
                                    aria-label={`Акцент ${swatch}`}
                                    type="button"
                                />
                            ))}
                        </div>
                    </div>
                </div>
                <button
                    className="header-toggle-btn"
                    type="button"
                    onClick={() => setCollapsed((value) => !value)}
                    aria-label={collapsed ? 'Развернуть панель' : 'Свернуть панель'}
                >
                    <ChevronUp size={18} style={{ transform: collapsed ? 'rotate(180deg)' : 'none' }} />
                </button>
            </div>

            {!collapsed && (
                <>
                    <Uploader setLayers={setLayers} layers={layers} setActiveBounds={setActiveBounds} compact />

                    <div className="mode-toggle">
                        <span className={`mode-toggle__label ${!useKmlColors ? 'is-active' : ''}`}>Монохром</span>
                        <button
                            type="button"
                            className={`mode-toggle__switch ${useKmlColors ? 'is-active' : ''}`}
                            onClick={() => setUseKmlColors((value) => !value)}
                            aria-label="Переключить цветность"
                        >
                            <span className="mode-toggle__thumb" />
                        </button>
                        <span className={`mode-toggle__label ${useKmlColors ? 'is-active' : ''}`}>Цветной</span>
                    </div>

                    <section className="panel-section panel-section--spaced panel-section--dashed">
                        <div className="section-title">Тип карты</div>
                        <div className="map-type-grid">
                            {MAP_TYPES.map((type) => (
                                <button
                                    key={type.key}
                                    type="button"
                                    className={`map-type-pill ${basemap === type.key ? 'active' : ''}`}
                                    onClick={() => {
                                        setBasemap(type.key);
                                        if (type.key === 'yandex') setMapRotation(0);
                                    }}
                                >
                                    {type.label}
                                </button>
                            ))}
                        </div>
                    </section>

                    <section className="panel-section panel-section--spaced panel-section--dashed">
                        <div className="section-title">Поиск на карте</div>
                        <div className="search-card">
                            <input
                                className="search-input"
                                value={searchValue}
                                onChange={(e) => setSearchValue(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Поиск области или города"
                                autoComplete="off"
                            />
                            <button className="search-btn" type="button" onClick={handleSearch} aria-label="Поиск">
                                <Search size={19} />
                            </button>
                            {searchSuggestions.length > 0 && (
                                <div className="search-suggestions" role="listbox" aria-label="Варианты поиска">
                                    {searchSuggestions.map((item) => (
                                        <button
                                            key={item.fullName}
                                            type="button"
                                            className="search-suggestions__item"
                                            onClick={() => {
                                                suppressSuggestionFetchRef.current = true;
                                                setSearchValue(item.label);
                                                setSearchSuggestions([]);
                                                onSearchRegion(item.label);
                                            }}
                                        >
                                            {item.label}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </section>

                    <section className="panel-section panel-section--controls">
                        <div className="controls-split">
                            <div className="controls-split__left">
                                <div className="icon-grid">
                                    <button
                                        type="button"
                                        className={`icon-toggle ${showRfborders ? 'active' : ''}`}
                                        onClick={() => setShowRfborders((value) => !value)}
                                        aria-label="Границы РФ"
                                        title="Границы РФ"
                                    >
                                        <SvgIcon className="icon-toggle__icon" markup={russiaBorderIcon} />
                                        <span className="icon-toggle__tooltip">Граница РФ</span>
                                    </button>
                                    <button
                                        type="button"
                                        className={`icon-toggle ${showNeighborBorders ? 'active' : ''}`}
                                        onClick={() => setShowNeighborBorders((value) => !value)}
                                        aria-label="Страны-соседи"
                                        title="Страны-соседи"
                                    >
                                        <SvgIcon className="icon-toggle__icon" markup={bordersIcon} />
                                        <span className="icon-toggle__tooltip">Страны</span>
                                    </button>
                                    <button
                                        type="button"
                                        className={`icon-toggle ${showDarkening ? 'active' : ''}`}
                                        onClick={() => setShowDarkening((value) => !value)}
                                        aria-label="Затемнение"
                                        title="Затемнение"
                                    >
                                        <SvgIcon className="icon-toggle__icon" markup={darkingIcon} />
                                        <span className="icon-toggle__tooltip">Затемнение</span>
                                    </button>
                                    <button
                                        type="button"
                                        className={`icon-toggle ${showHighways ? 'active' : ''}`}
                                        onClick={() => setShowHighways((value) => !value)}
                                        aria-label="Фед трассы"
                                        title="Фед трассы"
                                    >
                                        <SvgIcon className="icon-toggle__icon" markup={roadsIcon} />
                                        <span className="icon-toggle__tooltip">Трассы</span>
                                    </button>
                                </div>
                            </div>

                            <div className="controls-split__right">
                                <button
                                    ref={dialRef}
                                    type="button"
                                    className={`rotation-compass ${isRotationLocked ? 'rotation-compass--locked' : ''}`}
                                    onPointerDown={isRotationLocked ? undefined : startDialDrag}
                                    aria-label="Установить поворот карты"
                                    aria-disabled={isRotationLocked}
                                >
                                    <span
                                        className="rotation-compass__star"
                                        style={{
                                            transform: `translate(-50%, -50%) rotate(${mapRotation}deg)`,
                                            WebkitMaskImage: `url(${compassSrc})`,
                                        maskImage: `url(${compassSrc})`
                                        }}
                                    />
                                </button>
                            </div>
                        </div>
                        <div className="rotation-reset-row rotation-reset-row--centered">
                            <button
                                className="rotation-reset rotation-reset--bottom"
                                type="button"
                                onClick={() => setMapRotation(0)}
                                disabled={isRotationLocked}
                            >
                                <RotateCcw size={14} />
                                <span>Сброс</span>
                            </button>
                            {isEditingRotation ? (
                                <input
                                    className="rotation-reset__input"
                                    type="number"
                                    value={rotationDraft}
                                    autoFocus
                                    disabled={isRotationLocked}
                                    onChange={(e) => setRotationDraft(e.target.value)}
                                    onBlur={commitRotationDraft}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitRotationDraft();
                                        if (e.key === 'Escape') setIsEditingRotation(false);
                                    }}
                                />
                            ) : (
                                <button
                                    className="rotation-reset__value"
                                    type="button"
                                    onClick={openRotationEditor}
                                    disabled={isRotationLocked}
                                >
                                    {Math.round(mapRotation)}°
                                </button>
                            )}
                        </div>
                    </section>

                    {activeLayers.length > 0 && (
                        <section className="panel-section layers-section">
                            <div className="section-title">Слои</div>
                            <div className="layer-list">
                                {activeLayers.map((layer) => (
                                    <div key={layer.id || layer.name} className="layer-row">
                                        <button
                                            type="button"
                                            className="layer-row__body"
                                            onClick={() => layer.bounds && setActiveBounds({ bounds: layer.bounds, time: Date.now() })}
                                        >
                                            <Layers3 size={14} />
                                            <span className="layer-row__name">{layer.name}</span>
                                            <span className="layer-row__badge">{layersLabel(layer)}</span>
                                        </button>
                                        <button
                                            type="button"
                                            className="layer-row__remove"
                                            onClick={() => setLayers((prev) => prev.filter((item) => (item.id || item.name) !== (layer.id || layer.name)))}
                                            aria-label={`Удалить ${layer.name}`}
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    <button className="export-btn" type="button" onClick={handleExport}>
                        <Download size={18} />
                        <span>Экспорт карты</span>
                    </button>

                    <div className="save-load-row">
                        <button className="ghost-btn" type="button" onClick={handleSave}>
                            <Save size={16} />
                            <span>Сохранить</span>
                        </button>
                        <button className="ghost-btn" type="button" onClick={() => loadInputRef.current?.click()}>
                            <FolderOpen size={16} />
                            <span>Загрузить</span>
                        </button>
                        <input
                            ref={loadInputRef}
                            type="file"
                            accept="application/json,.json"
                            onChange={(e) => handleLoad(e.target.files?.[0])}
                            style={{ display: 'none' }}
                        />
                    </div>
                </>
            )}
        </aside>
            <button className="compass-widget" type="button" aria-label="Компас" onClick={() => setMapRotation(0)}>
                <img
                    src={compassSrc}
                    alt=""
                    style={{ transform: `rotate(${mapRotation}deg)` }}
                />
            </button>
        </>
    );
};

export default UIOverlay;
