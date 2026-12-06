import {pioneerAudio} from './pioneerAudio.js';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createDepartureState, findPortForShip } from './navigation.js';
import { clampMapView, getDockedShipScreenOffset, relaxVisibleMapPoints, zoomMapViewAt } from './mapView.js';
import { getCargoSaleHints } from './mapHints.js';
import { clampTradeQuantity, getBuyTotal, getSellTotal, getTradePreview } from './trade.js';
import { getFleetTradeFlow } from './fleetTradeFlow.js';
import { getNextUnlockProgress } from './unlockProgress.js';
import { createPredictionIdGenerator, getPredictionConflict, orderPredictionsForDecision } from './predictionSignals.js';
import { createDecisionEntry, reviewDecision, applyPredictionMarketTick, recordPredictionObservations, attachSaleReceipt, describePredictionEvidence } from './decisionReview.js';
import { BEGINNER_QUESTS, trackBeginnerVoyage, updateBeginnerQuest, restoreBeginnerQuest, getBeginnerInfoScope } from './beginnerQuest.js';
import { getVoyagePreview } from './voyagePreview.js';
import { getNearestPortKey, getNewArrivals, getVoyageSoundCues } from './harborPresentation.js';
import { createPioneerTelemetry } from './telemetry/observe.js';
import ShipGallery from './ShipGallery.jsx';
import HarborArrival from './HarborArrival.jsx';
import TradePracticePanel from './TradePracticePanel.jsx';
import HarborScene from './HarborScene.jsx';
import HarborDialog from './HarborDialog.jsx';
import VoyageControlIcon from './VoyageControlIcon.jsx';
import VoyageAtmosphere from './VoyageAtmosphere.jsx';
import { ShipSprite, CrewSprite, SpriteVisibility } from './AnimatedSprite.jsx';
import { easeCamera, FOLLOW_ZOOM } from './voyageMotion.js';
import './voyage-refinement.css';
import './harbor-refinement.css';
import BeginnerQuestCard, { BeginnerQuestHint } from './BeginnerQuestCard.jsx';
import { advanceTradePractice } from './tradePractice.js';
import {
  MARKET_EVENT_INTERVAL_SECONDS,
  SMALL_PRICE_INTERVAL_SECONDS,
  appendPriceHistorySnapshot,
  applyMajorMarketEvent,
  applyPlayerTradeImpact,
  getInformationAge,
  applySmallMarketDrift,
} from './marketPrices.js';
import worldLandmassesUrl from './assets/map/world-landmasses.png';
import paintedTerrainUrl from './assets/painted/world-terrain-v1.png';
import { getLandTerrainSurface } from './landTerrain.js';
import terrainMaterialsUrl from './assets/painted/terrain-detail-materials-v1.png';
import terrainFeaturesUrl from './assets/painted/terrain-detail-features-v2.png';
import { drawTerrainDetail, terrainDetailReady } from './terrainDetail.js';
import { terrainDetailOpacity } from './terrainDetailGeometry.js';
import PioneerLobby from './PioneerLobby.jsx';
import { readLobbySave } from './lobbySave.js';
import paintedAtlasUrl from './assets/painted/nautical-icons-v1.webp';
import paintedGoodsUrl from './assets/painted/trade-goods-v1.webp';
import paintedFleetUrl from './assets/painted/fleet-events-v1.webp';
import paintedFleetHarborUrl from './assets/painted/fleet-harbor-v2.webp';
import paintedOceanUrl from './assets/painted/ocean-surface-v3.webp';
import pioneerWordmarkUrl from './assets/pioneer-wordmark.png';
import pioneerSubtitleUrl from './assets/pioneer-subtitle.png';

const RESOURCE_ICON_FILES = import.meta.glob('./assets/icons/resources/*.png', { eager: true, query: '?url', import: 'default' });
const SHIP_ICON_FILES = import.meta.glob('./assets/icons/ships/*.png', { eager: true, query: '?url', import: 'default' });
const UI_ICON_FILES = import.meta.glob('./assets/icons/ui/*.png', { eager: true, query: '?url', import: 'default' });

const DEMO_MODE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('demo') === '1';
const DEMO_SPEED_MULT = 10;

const RESOURCE_ICON_KEY = {
  '향신료': 'spice',
  '도자기': 'ceramics',
  '비단': 'silk',
  '와인': 'wine',
  '다이아몬드': 'diamond',
  '해산물': 'seafood',
  '면직물': 'cotton',
  '양털': 'wool',
  '계피': 'cinnamon',
  '쌀': 'rice',
};
const assetUrl = (files, folder, key) => files[`./assets/icons/${folder}/${key}.png`];
const resourceIconUrl = (res) => assetUrl(RESOURCE_ICON_FILES, 'resources', RESOURCE_ICON_KEY[res]);
const shipIconUrl = (type) => assetUrl(SHIP_ICON_FILES, 'ships', type);
const uiIconUrl = (name) => assetUrl(UI_ICON_FILES, 'ui', name);

const AssetIcon = ({ src, fallback, alt = '', className = '', imgClassName = '', fallbackClassName = '' }) => (
  src
    ? <img src={src} alt={alt} draggable="false" className={`asset-icon ${className} ${imgClassName}`} />
    : <span className={`${className} ${fallbackClassName}`}>{fallback}</span>
);
const PaintedIcon = ({ index, alt, className = '', atlas = paintedAtlasUrl, grid = 4 }) => (
  <span role="img" aria-label={alt} className={`painted-nautical-icon ${className}`}
    style={{ backgroundImage: `url(${atlas})`, backgroundSize: `${grid * 100}% ${grid * 100}%`, backgroundPosition: `${(index % grid) * 100 / (grid - 1)}% ${Math.floor(index / grid) * 100 / (grid - 1)}%` }} />
);
const PAINTED_UI_INDEX = { 'gold-coin': 8, 'gem-blue': 9, 'anchor': 12, 'compass': 14, 'market-stall': 15 };
const PAINTED_PORT_INDEX = { europe: 0, mediterranean: 1, arabian: 2, south_asia: 3, east_asia: 4, americas: 5 };
const PAINTED_GOODS_INDEX = { '향신료': 0, '도자기': 1, '비단': 2, '와인': 3, '다이아몬드': 4, '해산물': 5, '면직물': 6, '쌀': 7, '양털': 8, '계피': 9 };
const PAINTED_SUPPLY_INDEX = { 'fuel-barrel': 10, 'repair-hammer': 11, 'cargo-crate': 12 };
const PAINTED_SHIP_INDEX = { rowboat: 0, sloop: 1, caravel: 2, brigantine: 3, galley: 4, dhow: 5, merchant: 6, fluyt: 7, junk: 8, galleon: 9, frigate: 10 };
const PAINTED_SHIP_V2_INDEX = { rowboat: 0, caravel: 1, galleon: 2 };
const PAINTED_EVENT_INDEX = { treasure: 11, storm: 12, pirate: 13, wreck: 14, whale: 15 };
const ResourceIcon = ({ res, className = 'w-6 h-6', fallbackClassName = '' }) => (
  PAINTED_GOODS_INDEX[res] != null
    ? <PaintedIcon index={PAINTED_GOODS_INDEX[res]} alt={res} className={className} atlas={paintedGoodsUrl} />
    : <AssetIcon src={resourceIconUrl(res)} fallback={RESOURCES[res]?.icon || '□'} alt={res} className={className} imgClassName="resource-asset-icon" fallbackClassName={fallbackClassName} />
);
const ShipIcon = ({ type, className = 'w-7 h-7', fallbackClassName = '' }) => (
  PAINTED_SHIP_V2_INDEX[type] != null
    ? <PaintedIcon index={PAINTED_SHIP_V2_INDEX[type]} alt={SHIP_TYPES[type]?.name || type} className={`${className} painted-fleet-v2`} atlas={paintedFleetHarborUrl} grid={2} />
    : PAINTED_SHIP_INDEX[type] != null
    ? <PaintedIcon index={PAINTED_SHIP_INDEX[type]} alt={SHIP_TYPES[type]?.name || type} className={className} atlas={paintedFleetUrl} />
    : <AssetIcon src={shipIconUrl(type)} fallback={SHIP_TYPES[type]?.icon || '⛵'} alt={SHIP_TYPES[type]?.name || type} className={className} imgClassName="ship-asset-icon" fallbackClassName={fallbackClassName} />
);
const PortIcon = ({ portKey, region, className }) => portKey === 'lisbon'
  ? <PaintedIcon index={3} alt="리스본 항구" className={className} atlas={paintedFleetHarborUrl} grid={2} />
  : <PaintedIcon index={PAINTED_PORT_INDEX[region]} alt={REGION_STYLE[region].label} className={className} />;
const UiIcon = ({ name, className = 'w-5 h-5', alt = '' }) => (
  PAINTED_UI_INDEX[name] != null
    ? <PaintedIcon index={PAINTED_UI_INDEX[name]} alt={alt || name} className={className} />
    : PAINTED_SUPPLY_INDEX[name] != null
      ? <PaintedIcon index={PAINTED_SUPPLY_INDEX[name]} alt={alt || name} className={className} atlas={paintedGoodsUrl} />
      : <AssetIcon src={uiIconUrl(name)} fallback="" alt={alt || name} className={className} imgClassName="ui-asset-icon" />
);

const canvasImageCache = new Map();
const cachedCanvasImage = url => {
  if (!canvasImageCache.has(url)) { const image = new Image(); image.src = url; canvasImageCache.set(url, image); }
  return canvasImageCache.get(url);
};
const scaleCanvas = (canvas, width, height) => {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(width * dpr));
  canvas.height = Math.max(1, Math.floor(height * dpr));
  canvas.style.width = '100%';
  canvas.style.height = `${height}px`;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.imageSmoothingQuality = 'high';
  return ctx;
};

const drawCanvasPath = (ctx, points) => {
  if (!points.length) return;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
};

const PriceChartCanvas = ({ values, min, max, lineColor, fillColor, glowColor, width, height, showDot = true }) => {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = scaleCanvas(canvas, width, height);
    ctx.clearRect(0, 0, width, height);
    const range = (max - min) || 1;
    const pts = values.length > 1 ? values : [values[0] ?? min, values[0] ?? min];
    const toPoint = (v, i) => ({
      x: (i / (pts.length - 1 || 1)) * width,
      y: max === min ? height / 2 : height - ((v - min) / range) * (height - 8) - 4,
    });
    const points = pts.map(toPoint);
    const gradient = ctx.createLinearGradient(0, 0, 0, height);
    gradient.addColorStop(0, fillColor);
    gradient.addColorStop(1, 'rgba(0,0,0,0.02)');
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (const point of points) ctx.lineTo(point.x, point.y);
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fillStyle = gradient;
    ctx.fill();
    drawCanvasPath(ctx, points);
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
    if (showDot) {
      const last = points[points.length - 1];
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lineColor;
      ctx.strokeStyle = '#0b1623';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [values, min, max, lineColor, fillColor, glowColor, width, height, showDot]);
  return <canvas ref={ref} className="block" aria-hidden="true" />;
};

const MapSeaCanvas = ({ width, height, zoom, vx, vy, ws, imageUrl, currents, seaLanes }) => {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let alive = true;
    const img = cachedCanvasImage(imageUrl);
    const sea = cachedCanvasImage(paintedOceanUrl);
    const terrain = cachedCanvasImage(paintedTerrainUrl);
    const materials = cachedCanvasImage(terrainMaterialsUrl);
    const features = cachedCanvasImage(terrainFeaturesUrl);
    const render = () => {
      if (!alive) return;
      const ctx = scaleCanvas(canvas, width, height);
      ctx.fillStyle = '#12313c';
      ctx.fillRect(0, 0, width, height);
      if (sea.complete && sea.naturalWidth) ctx.drawImage(sea, 0, 0, width, height);
      const detailAlpha=terrainDetailReady(img,terrain,materials,features)?terrainDetailOpacity(zoom):0;
      if (img.complete && img.naturalWidth && detailAlpha<1) {
        ctx.save();ctx.globalAlpha=.55*(1-detailAlpha);ctx.shadowColor='#45d0c6';ctx.shadowBlur=18;
        ctx.drawImage(img,vx,vy,width*zoom,height*zoom);ctx.restore();
      }
      const land = getLandTerrainSurface(img,terrain);
      ctx.globalAlpha = 1-detailAlpha;
      if (img.complete && img.naturalWidth && detailAlpha<1) ctx.drawImage(land||img, vx, vy, width * zoom, height * zoom);
      ctx.globalAlpha = 1;
      const detail=drawTerrainDetail(ctx,{mask:img,art:terrain,materials,features,width,height,zoom,vx,vy});
      canvas.dataset.terrainDetail=String(detail.opacity);
      canvas.dataset.terrainFeatures=String(detail.drawn);
      ctx.setLineDash([]);
    };
    img.onload = render;
    img.onerror = render;
    sea.onload = render;
    sea.onerror = render;
    terrain.onload = render;
    terrain.onerror = render;
    materials.onload=render;materials.onerror=render;
    features.onload=render;features.onerror=render;
    render();
    return () => { alive = false; };
  }, [width, height, zoom, vx, vy, ws, imageUrl, currents, seaLanes]);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }} aria-hidden="true" />;
};

const MapGridCanvas = ({ width, height, ws }) => {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = scaleCanvas(canvas, width, height);
    ctx.clearRect(0, 0, width, height);
    ctx.strokeStyle = 'rgba(212,165,116,0.06)';
    ctx.lineWidth = 1;
    for (let i = 0; i <= 20; i += 1) {
      const pct = i * 5;
      const { sx: lx } = ws(pct, 0);
      const { sy: ly } = ws(0, pct);
      ctx.beginPath();
      ctx.moveTo(lx, 0);
      ctx.lineTo(lx, height);
      ctx.moveTo(0, ly);
      ctx.lineTo(width, ly);
      ctx.stroke();
    }
  }, [width, height, ws]);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 1 }} aria-hidden="true" />;
};

const MapRouteCanvas = ({ width, height, ws, cur, routeMode, gs, ports, getPortAccessState, portOf, portHarbor }) => {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = scaleCanvas(canvas, width, height);
    ctx.clearRect(0, 0, width, height);
    const routeToPoints = (route) => route.map((p) => {
      const s = ws(p.x, p.y);
      return { x: s.sx, y: s.sy };
    });
    const strokeRoute = (points, color, lineWidth, alpha = 1, dash = []) => {
      if (points.length < 2) return;
      ctx.globalAlpha = alpha;
      drawCanvasPath(ctx, points);
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.setLineDash(dash);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    };
    if (cur?.isMoving && cur.startX != null) {
      const route = cur.route?.length ? cur.route : [{ x: cur.startX, y: cur.startY }, { x: cur.targetX, y: cur.targetY }];
      const currentIndex = Math.max(1, cur.routeIndex || 1);
      const traveled = [...route.slice(0, currentIndex), { x: cur.x, y: cur.y }];
      const traveledPoints = routeToPoints(traveled);
      strokeRoute(traveledPoints, '#d8e3ce', 1, 0.22);
    }
    if (cur?.isMoving) {
      const route = cur.route?.length ? cur.route : [{ x: cur.x, y: cur.y }, { x: cur.targetX, y: cur.targetY }];
      const currentIndex = Math.max(1, cur.routeIndex || 1);
      const future = [{ x: cur.x, y: cur.y }, ...route.slice(currentIndex)];
      const futurePoints = routeToPoints(future);
      strokeRoute(futurePoints, '#dfc58d', 1.5, 0.62, [5, 8]);
      if (futurePoints.length > 1) {
        const a = futurePoints[futurePoints.length - 2];
        const b = futurePoints[futurePoints.length - 1];
        const angle = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.fillStyle = '#d4a574';
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - Math.cos(angle - 0.45) * 12, b.y - Math.sin(angle - 0.45) * 12);
        ctx.lineTo(b.x - Math.cos(angle + 0.45) * 12, b.y - Math.sin(angle + 0.45) * 12);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (routeMode && cur) {
      const candidates = Object.entries(ports)
        .map(([k, p]) => ({ k, p, access: getPortAccessState(k, gs.totalEarned), dist: Math.hypot(p.x - cur.x, p.y - cur.y) }))
        .filter((item) => item.dist >= 0.5 && item.access.unlocked)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 10);
      const curAnchorKey = !cur.isMoving ? portOf(cur) : null;
      const curAnchor = curAnchorKey ? portHarbor(curAnchorKey) : cur;
      const a = ws(curAnchor.x, curAnchor.y);
      candidates.forEach(({ k }, idx) => {
        const h = portHarbor(k);
        const b = ws(h.x, h.y);
        ctx.beginPath();
        ctx.moveTo(a.sx, a.sy);
        ctx.lineTo(b.sx, b.sy);
        ctx.strokeStyle = idx < 4 ? 'rgba(255,224,138,0.38)' : 'rgba(255,224,138,0.2)';
        ctx.lineWidth = idx < 4 ? 1.8 : 1.2;
        ctx.stroke();
      });
    }
  }, [width, height, ws, cur, routeMode, gs, ports, getPortAccessState, portOf, portHarbor]);
  return <canvas ref={ref} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 5 }} aria-hidden="true" />;
};

// ==================== 모듈 레벨 상수 ====================
const SHIP_TYPES = {
  rowboat:    { name: '통통배',   icon: '🚤',   desc: '초소형 쾌속선. 단거리 전용.',       baseSpeed: 0.014, baseCapacity: 25,  maxCrew: 2,  cost: 1000  },
  sloop:      { name: '슬루프',   icon: '⛵',    desc: '경쾌한 소형 쾌속선.',               baseSpeed: 0.010, baseCapacity: 55,  maxCrew: 4,  cost: 3000  },
  caravel:    { name: '카라벨',   icon: '🛥️',  desc: '탐험용 중형 쾌속선.',               baseSpeed: 0.009, baseCapacity: 80,  maxCrew: 6,  cost: 8000  },
  brigantine: { name: '브리간틴', icon: '⛴️',  desc: '쾌속 중형 상인선.',                 baseSpeed: 0.008, baseCapacity: 100, maxCrew: 7,  cost: 12000 },
  galley:     { name: '갤리',     icon: '🚣',   desc: '지중해 특화. 노+돛 복합.',           baseSpeed: 0.006, baseCapacity: 90,  maxCrew: 12, cost: 14000 },
  dhow:       { name: '다우',     icon: '🛶',   desc: '인도양·아라비아해 최적 범선.',       baseSpeed: 0.009, baseCapacity: 85,  maxCrew: 6,  cost: 16000 },
  merchant:   { name: '상인선',   icon: '🚢',   desc: '균형 잡힌 표준 대형 상인선.',       baseSpeed: 0.006, baseCapacity: 140, maxCrew: 9,  cost: 20000 },
  fluyt:      { name: '플루트',   icon: '🛳️',  desc: '화물 특화 네덜란드 대형선.',        baseSpeed: 0.004, baseCapacity: 200, maxCrew: 8,  cost: 28000 },
  junk:       { name: '정크선',   icon: '🏮',   desc: '동아시아 대형 화물선.',              baseSpeed: 0.005, baseCapacity: 220, maxCrew: 10, cost: 32000 },
  galleon:    { name: '갤리온',   icon: '⚓',   desc: '대양 항해 서양 대형 범선. 장거리.',  baseSpeed: 0.002, baseCapacity: 280, maxCrew: 12, cost: 45000 },
  frigate:    { name: '프리깃',   icon: '🏴‍☠️', desc: '최고급 전투 쾌속함.',             baseSpeed: 0.013, baseCapacity: 120, maxCrew: 12, cost: 65000 },
};

const PORTS = {
  london:    { name: '런던',         region: 'europe',        country: '🇬🇧', x: 47.0, y: 32.0 },
  bristol:   { name: '브리스톨',     region: 'europe',        country: '🇬🇧', x: 46.0, y: 34.0 },
  lisbon:    { name: '리스본',       region: 'europe',        country: '🇵🇹', x: 43.2, y: 43.5 },
  hamburg:   { name: '함부르크',     region: 'europe',        country: '🇩🇪', x: 50.7, y: 32.2 },
  antwerp:   { name: '앤트워프',     region: 'europe',        country: '🇧🇪', x: 48.5, y: 34.2 },
  marseille: { name: '마르세유',     region: 'mediterranean', country: '🇫🇷', x: 49.0, y: 41.0 },
  genoa:     { name: '제노바',       region: 'mediterranean', country: '🇮🇹', x: 50.8, y: 40.4 },
  venice:    { name: '베니스',       region: 'mediterranean', country: '🇮🇹', x: 52.1, y: 39.3 },
  tripoli:   { name: '트리폴리',     region: 'mediterranean', country: '🇱🇾', x: 51.0, y: 51.5 },
  istanbul:  { name: '이스탄불',     region: 'mediterranean', country: '🇹🇷', x: 56.8, y: 40.6 },
  alexandria:{ name: '알렉산드리아', region: 'arabian',       country: '🇪🇬', x: 55.0, y: 49.0 },
  aden:      { name: '아덴',         region: 'arabian',       country: '🇾🇪', x: 62.7, y: 60.0 },
  dubai:     { name: '두바이',       region: 'arabian',       country: '🇦🇪', x: 65.5, y: 52.4 },
  mumbai:    { name: '뭄바이',       region: 'south_asia',    country: '🇮🇳', x: 69.8, y: 58.4 },
  goa:       { name: '고아',         region: 'south_asia',    country: '🇮🇳', x: 69.8, y: 62.0 },
  calicut:   { name: '칼리컷',       region: 'south_asia',    country: '🇮🇳', x: 70.6, y: 65.0 },
  colombo:   { name: '콜롬보',       region: 'south_asia',    country: '🇱🇰', x: 72.3, y: 70.8 },
  malacca:   { name: '말라카',       region: 'east_asia',     country: '🇲🇾', x: 81.5, y: 68.5 },
  singapore: { name: '싱가포르',     region: 'east_asia',     country: '🇸🇬', x: 82.4, y: 70.8 },
  bangkok:   { name: '방콕',         region: 'east_asia',     country: '🇹🇭', x: 80.0, y: 62.0 },
  guangzhou: { name: '광저우',       region: 'east_asia',     country: '🇨🇳', x: 84.6, y: 52.3 },
  shanghai:  { name: '상하이',       region: 'east_asia',     country: '🇨🇳', x: 87.0, y: 44.0 },
  yokohama:  { name: '요코하마',     region: 'east_asia',     country: '🇯🇵', x: 92.0, y: 42.0 },
  busan:     { name: '부산',         region: 'east_asia',     country: '🇰🇷', x: 89.6, y: 43.5 },
  incheon:   { name: '인천',         region: 'east_asia',     country: '🇰🇷', x: 88.8, y: 42.4 },
  boston:    { name: '보스턴',       region: 'americas',      country: '🇺🇸', x: 26.0, y: 39.2 },
  newyork:   { name: '뉴욕',         region: 'americas',      country: '🇺🇸', x: 24.5, y: 41.8 },
  neworleans:{ name: '뉴올리언스',   region: 'americas',      country: '🇺🇸', x: 22.0, y: 52.5 },
  havana:    { name: '하바나',       region: 'americas',      country: '🇨🇺', x: 24.8, y: 56.2 },
};

const START_UNLOCKED_PORTS = ['lisbon', 'bristol', 'london', 'hamburg', 'antwerp', 'marseille'];
const PORT_HARBORS = {
  london: { x: 46.5, y: 34.8 }, bristol: { x: 43.8, y: 35.7 }, lisbon: { x: 40.6, y: 42.1 },
  hamburg: { x: 52.8, y: 30.3 }, antwerp: { x: 47.5, y: 31.6 }, marseille: { x: 48.8, y: 44.0 },
  genoa: { x: 48.27, y: 41.66 }, venice: { x: 54.5, y: 40.8 }, tripoli: { x: 50.2, y: 48.8 },
  istanbul: { x: 59.6, y: 41.1 }, alexandria: { x: 52.2, y: 48.5 }, aden: { x: 65.3, y: 59.0 },
  dubai: { x: 64.11, y: 54.84 }, mumbai: { x: 69.8, y: 61.2 }, goa: { x: 69.1, y: 64.7 },
  calicut: { x: 70.5, y: 62.2 }, colombo: { x: 70.0, y: 72.4 }, malacca: { x: 83.3, y: 66.3 },
  singapore: { x: 79.7, y: 71.4 }, bangkok: { x: 80.7, y: 59.3 }, guangzhou: { x: 81.8, y: 52.0 },
  shanghai: { x: 84.7, y: 45.6 }, yokohama: { x: 91.7, y: 39.2 }, busan: { x: 86.8, y: 44.0 },
  incheon: { x: 86.3, y: 41.1 }, boston: { x: 28.5, y: 37.9 }, newyork: { x: 27.3, y: 42.4 },
  neworleans: { x: 19.2, y: 52.6 }, havana: { x: 23.9, y: 53.6 },
};
const portHarbor = (portKey) => PORT_HARBORS[portKey] || PORTS[portKey];
const portWithHarbor = (portKey) => {
  const port = PORTS[portKey];
  const harbor = portHarbor(portKey);
  return { ...port, harborX: harbor.x, harborY: harbor.y };
};
const REGION_PORT_UNLOCK_GOLD_REQ = {
  europe: 0,
  mediterranean: 1500,
  arabian: 8000,
  americas: 12000,
  south_asia: 20000,
  east_asia: 45000,
};
const getInitialVisitedPorts = () => [...START_UNLOCKED_PORTS];
const getPortUnlockReq = (portKey) => {
  if (START_UNLOCKED_PORTS.includes(portKey)) return 0;
  return REGION_PORT_UNLOCK_GOLD_REQ[PORTS[portKey]?.region] ?? 0;
};
const getPortAccessState = (portKey, totalEarned = 0) => {
  const required = getPortUnlockReq(portKey);
  const unlocked = required <= (totalEarned || 0);
  const shortReq = required >= 1000 ? `${Math.round(required / 1000)}k금 필요` : `${required}금 필요`;
  return {
    unlocked,
    required,
    shortLabel: unlocked ? '항해 가능' : shortReq,
    label: unlocked ? '항해 가능' : `누적 판매 ${required.toLocaleString()}금`,
  };
};

const RESOURCES = {
  '향신료': { icon: '🌶️' }, '도자기': { icon: '🏺' }, '비단':   { icon: '🧣' },
  '와인':   { icon: '🍷' }, '다이아몬드': { icon: '💎' }, '해산물': { icon: '🦐' },
  '면직물': { icon: '📦' }, '양털':   { icon: '🧶' }, '계피':   { icon: '🌰' }, '쌀':  { icon: '🍚' },
};
// 자원 해금 티어 (1=기본, 2=초급, 3=중급, 4=고급)
const RESOURCE_TIER = {
  '양털': 1, '쌀': 1,
  '와인': 2, '면직물': 2, '해산물': 2,
  '향신료': 3, '도자기': 3, '비단': 3, '계피': 3,
  '다이아몬드': 4,
};
const TIER_GOLD_REQ = { 1: 0, 2: 1000, 3: 8000, 4: 30000 };
const TIER_LABEL    = { 2: '1,000금', 3: '8,000금', 4: '30,000금' };
// 지역별 기본 자원 — 항상 해금 상태
const REGION_NATIVE_RES = {
  europe: '양털', mediterranean: '와인', arabian: '계피',
  south_asia: '면직물', east_asia: '쌀', americas: '해산물',
};

// ==================== 날씨 시스템 ====================
const WEATHER_TYPES = {
  sunny:     { icon: '☀️',  name: '맑음',      desc: '항해하기 좋은 날씨',            speedMult: 1.05,  fuelMult: 1.00, hullDmg: 0.000 },
  cloudy:    { icon: '🌤️', name: '흐림',      desc: '무난한 날씨',                   speedMult: 1.00,  fuelMult: 1.00, hullDmg: 0.000 },
  rainy:     { icon: '🌧️', name: '비',        desc: '속도↓ 연료소모↑',              speedMult: 0.90,  fuelMult: 1.10, hullDmg: 0.001 },
  windy:     { icon: '💨',  name: '강풍',      desc: '속도↑ 내구도 소모',             speedMult: 1.12,  fuelMult: 0.90, hullDmg: 0.002 },
  foggy:     { icon: '🌫️', name: '안개',      desc: '시야 불량, 속도↓↓',            speedMult: 0.78,  fuelMult: 1.00, hullDmg: 0.000 },
  fairwind:  { icon: '🌈',  name: '순풍',      desc: '최적 항해 조건, 연료 절감',     speedMult: 1.22,  fuelMult: 0.82, hullDmg: 0.000 },
  roughsea:  { icon: '🌊',  name: '거친 바다', desc: '파도 심함, 속도↓ 내구도↓↓',   speedMult: 0.73,  fuelMult: 1.22, hullDmg: 0.004 },
  blizzard:  { icon: '❄️',  name: '눈보라',    desc: '극한 악천후, 모든 능력↓↓',     speedMult: 0.58,  fuelMult: 1.32, hullDmg: 0.005 },
  tradewind: { icon: '🌴',  name: '무역풍',    desc: '열대 순풍, 연료↓↓ 속도↑',      speedMult: 1.18,  fuelMult: 0.78, hullDmg: 0.000 },
  heatwave:  { icon: '🌵',  name: '열파',      desc: '고온 건조, 연료 과소모',        speedMult: 0.85,  fuelMult: 1.28, hullDmg: 0.002 },
};
// 위도(Y좌표)별 날씨 풀 — Y가 낮을수록 북쪽(한랭), 높을수록 적도(열대)
const WEATHER_POOL = (y) => {
  if (y < 15) return ['blizzard','blizzard','foggy','cloudy','rainy','windy'];
  if (y < 30) return ['cloudy','rainy','windy','sunny','foggy','cloudy'];
  if (y < 50) return ['sunny','windy','fairwind','cloudy','rainy','sunny'];
  if (y < 65) return ['sunny','tradewind','roughsea','rainy','heatwave','fairwind'];
  return ['tradewind','tradewind','rainy','roughsea','sunny','heatwave'];
};
const WEATHER_CHANGE_INTERVAL = 15 * 60 * 1000; // 15분 단위로만 날씨가 바뀐다.
// 배 위치 + 느린 주기 시드로 날씨 결정. 항해 중에는 항로 중간 위도를 사용해 이동 중 잦은 흔들림을 줄인다.
const getShipWeather = (ship) => {
  const timeSeed = Math.floor(Date.now() / WEATHER_CHANGE_INTERVAL);
  const routeY = ship.isMoving && ship.destinationY != null
    ? (((ship.startY ?? ship.y) + ship.destinationY) / 2)
    : ship.isMoving && ship.targetY != null
    ? (((ship.startY ?? ship.y) + ship.targetY) / 2)
    : ship.y;
  const weatherBand = Math.floor(routeY / 15);
  const pool = WEATHER_POOL(routeY);
  const hash = Math.abs(Math.round(Math.sin(ship.id * 1.7 + weatherBand * 2.91 + timeSeed * 2.13) * 10000)) % pool.length;
  return pool[hash];
};

const EVENT_SPAWN_INTERVAL = 45 * 1000;
const EVENT_SPAWN_CHANCE = 0.1;
const EVENT_SHIP_COOLDOWN = 180 * 1000;
const MAX_ACTIVE_MAP_EVENTS = 2;
const SAILING_PACE_MULT = 0.55;
const BOOSTER_SPEED_MULT = 1.2;
const BOOSTER_FUEL_COST_MULT = 1.5;
const DEFAULT_MAP_VIEW = { x: -260, y: -70, zoom: 1.35 };
const PORT_SHIPS = {
  london:['sloop','brigantine','merchant','galleon'], bristol:['rowboat','sloop'],
  lisbon:['sloop','caravel','merchant','galleon'], hamburg:['rowboat','sloop','brigantine'],
  antwerp:['sloop','brigantine','fluyt'], marseille:['rowboat','sloop','galley'],
  genoa:['sloop','galley','merchant'], venice:['galley','merchant','fluyt'],
  tripoli:['galley','dhow'], istanbul:['galley','merchant','brigantine'],
  alexandria:['galley','dhow','merchant'], aden:['dhow','merchant'],
  dubai:['dhow','merchant','galleon'], mumbai:['dhow','merchant','galleon'],
  goa:['dhow','merchant'], calicut:['dhow','junk'], colombo:['dhow','merchant'],
  malacca:['dhow','junk','merchant'], singapore:['junk','merchant','galleon'],
  bangkok:['junk','merchant'], guangzhou:['junk','galleon','merchant'],
  shanghai:['junk','galleon','frigate'], yokohama:['junk','galleon','frigate'],
};

const REGION_STYLE = {
  europe:       { icon: '🏰', color: '#60a5fa', border: 'border-blue-400',   label: '유럽'    },
  mediterranean:{ icon: '⛪', color: '#a78bfa', border: 'border-purple-400', label: '지중해'  },
  arabian:      { icon: '🕌', color: '#fb923c', border: 'border-orange-400', label: '아라비아' },
  south_asia:   { icon: '🛕', color: '#34d399', border: 'border-green-400',  label: '남아시아' },
  east_asia:    { icon: '🏯', color: '#f87171', border: 'border-red-400',    label: '동아시아' },
  americas:     { icon: '🗽', color: '#38bdf8', border: 'border-sky-400',    label: '아메리카' },
};

const RESOURCE_REGIONS = {
  '양털':      { cheap: ['europe'],                    expensive: ['east_asia', 'arabian']           },
  '와인':      { cheap: ['europe', 'mediterranean'],   expensive: ['east_asia', 'south_asia']        },
  '다이아몬드':{ cheap: ['mediterranean'],             expensive: ['east_asia', 'south_asia']        },
  '향신료':    { cheap: ['south_asia', 'east_asia'],   expensive: ['europe', 'mediterranean']        },
  '도자기':    { cheap: ['east_asia'],                 expensive: ['europe', 'mediterranean']        },
  '비단':      { cheap: ['east_asia'],                 expensive: ['europe', 'arabian']              },
  '해산물':    { cheap: ['mediterranean', 'europe'],   expensive: ['east_asia', 'arabian']           },
  '면직물':    { cheap: ['south_asia', 'americas'],    expensive: ['europe', 'east_asia']            },
  '계피':      { cheap: ['south_asia'],                expensive: ['europe', 'arabian', 'mediterranean'] },
  '쌀':        { cheap: ['east_asia', 'south_asia'],   expensive: ['europe', 'arabian', 'americas']  },
};

const TRADE_FEE_PCT = 10; // 판매 수수료 10% (구매 수수료 없음)
const calcPrice     = (base) => Math.max(1, base); // 매입=판매=기준가
const calcBuyPrice  = (base, tradePct) => calcPrice(base);
const calcSellPrice = (base, tradePct) => calcPrice(base);
const getFeeRate    = () => TRADE_FEE_PCT;

// 세금: 하루에 한 번 징수, 구간 돌파 시 급격한 상승
// 레벨 상승 조건: 배 추가 구매(+1) / 누적 거래금액 마일스톤 돌파(+1)
const TAX_INTERVAL = 24 * 60 * 60; // 86400초 = 1일
const EARN_MILESTONES = [10000, 50000, 200000, 800000, 3000000]; // 누적 판매금 마일스톤
const TAX_TABLE = [200, 600, 1000, 3000, 7000, 20000, 50000, 120000, 300000, 750000];
const calcTax = (_shipCount, taxLevel) => {
  return TAX_TABLE[Math.min(taxLevel - 1, TAX_TABLE.length - 1)];
};

const PORT_INFO = [
  { id: 'rumor',    tier: 'basic',   baseCost: 300,  name: '거리 소문',        desc: '귀동냥 시세 동향.',            accuracy: 0.30, magMin: 15,  magMax: 45,  repeat: true  },
  { id: 'hint',     tier: 'basic',   baseCost: 700,  name: '상인 귀띔',        desc: '상인에게 들은 시세 동향.',      accuracy: 0.40, magMin: 25,  magMax: 65,  repeat: true  },
  { id: 'analysis', tier: 'premium', baseCost: 3000, name: '상업 분석 보고서', desc: '전문 분석가 예측. (1회)',       accuracy: 0.58, magMin: 60,  magMax: 130, repeat: false },
  { id: 'route',    tier: 'premium', baseCost: 8000, name: '내부 정보',        desc: '항구 관리인 내부 정보. (1회)', accuracy: 0.72, magMin: 100, magMax: 200, repeat: false },
];
const infoCurrentCost = (info, bc, taxLevel = 1) =>
  Math.floor(info.baseCost * Math.pow(1.12, Math.max(0, taxLevel - 1)) * Math.pow(1.5, bc[info.id] || 0));

const SPECIAL_CREW_POOL = [
  { name: '이순신',       specialty: 'east_asia',     navBonus: 55, tradeBonus: 25, rarity: 'legendary', label: '🌟전설의 장군'     },
  { name: '정화 제독',    specialty: 'any',           navBonus: 45, tradeBonus: 45, rarity: 'legendary', label: '🌟대항해 제독'     },
  { name: '바스코',       specialty: 'south_asia',    navBonus: 50, tradeBonus: 20, rarity: 'rare',      label: '💜인도항로 개척자' },
  { name: '마르코',       specialty: 'any',           navBonus: 20, tradeBonus: 55, rarity: 'rare',      label: '💜실크로드 상인'   },
  { name: '지중해 뱃사람',specialty: 'mediterranean', navBonus: 40, tradeBonus: 15, rarity: 'uncommon',  label: '💙지중해 전문가'   },
  { name: '아라비아 상인',specialty: 'arabian',       navBonus: 15, tradeBonus: 45, rarity: 'uncommon',  label: '💙아라비아 상인'   },
  { name: '동아시아 항법',specialty: 'east_asia',     navBonus: 45, tradeBonus: 10, rarity: 'uncommon',  label: '💙동아시아 항법사' },
  { name: '인도 중개인',  specialty: 'south_asia',    navBonus: 10, tradeBonus: 45, rarity: 'uncommon',  label: '💙인도 중개인'     },
  { name: '유럽 선장',    specialty: 'europe',        navBonus: 35, tradeBonus: 35, rarity: 'uncommon',  label: '💙유럽 선장'       },
];


// ── 모듈 레벨 헬퍼 ──
const PORT_LOCATIONS = Object.fromEntries(Object.keys(PORTS).map(key => [key, portWithHarbor(key)]));
const portOf = ship => getNearestPortKey(ship, PORT_LOCATIONS);
const routeRegionOf = (s) => {
  if (s.targetX !== null && s.targetY !== null) {
    if (s.destinationX != null && s.destinationY != null) {
      const best = Object.entries(PORTS).reduce((b, [, p]) => {
        const d = Math.hypot(s.destinationX - p.x, s.destinationY - p.y);
        return d < b.d ? { d, region: p.region } : b;
      }, { d: Infinity, region: null });
      if (best.region) return best.region;
    }
    const best = Object.entries(PORTS).reduce((b, [, p]) => {
      const d = Math.hypot(s.targetX - p.x, s.targetY - p.y);
      return d < b.d ? { d, region: p.region } : b;
    }, { d: Infinity, region: null });
    if (best.region) return best.region;
  }
  const pk = portOf(s);
  return pk ? PORTS[pk]?.region : null;
};
const calcStats = (s, crew) => {
  const t = SHIP_TYPES[s.type];
  const crewOnShip = crew.filter(c => c.shipId === s.id);
  const region = routeRegionOf(s);
  // 날씨 — 배 위치 기반, 선원 선호 날씨 매칭 시 +40% 보너스
  const weatherId  = getShipWeather(s);
  const weather    = WEATHER_TYPES[weatherId];
  const wm = (c) => (c.favoriteWeather && c.favoriteWeather === weatherId) ? 1.4 : 1.0;
  let navSum = 0, trSum = 0;
  crewOnShip.forEach(c => {
    const w = wm(c);
    let nav = c.navigation, tr = c.trading;
    if (c.specialty && (c.specialty === 'any' || c.specialty === region)) {
      nav = Math.min(100, c.navigation + (c.navBonus  || 0));
      tr  = Math.min(100, c.trading   + (c.tradeBonus || 0));
    }
    navSum += Math.min(100, nav * w); trSum += Math.min(100, tr * w);
  });
  const n  = crewOnShip.length ? navSum / crewOnShip.length : 50;
  const tr = crewOnShip.length ? trSum  / crewOnShip.length : 50;
  const fuel = s.fuel ?? 100, hull = s.hull ?? 100;
  const fuelMult = fuel < 30 ? 0.5 : fuel < 60 ? 0.75 : 1.0;
  const hullMult = hull < 30 ? 0.6 : hull < 60 ? 0.8 : 1.0;
  const totalRepair  = crewOnShip.reduce((a, c) => a + (c.repair || 0) * wm(c), 0);
  const avgMorale    = crewOnShip.length ? crewOnShip.reduce((a, c) => a + Math.min(100, (c.morale    || 50) * wm(c)), 0) / crewOnShip.length : 50;
  const avgCombat    = crewOnShip.length ? crewOnShip.reduce((a, c) => a + Math.min(100, (c.combat    || 30) * wm(c)), 0) / crewOnShip.length : 30;
  const avgFuelEff   = crewOnShip.length ? crewOnShip.reduce((a, c) => a + Math.min(100, (c.fuelEff   || 30) * wm(c)), 0) / crewOnShip.length : 30;
  const avgHullEff   = crewOnShip.length ? crewOnShip.reduce((a, c) => a + Math.min(100, (c.hullEff   || 30) * wm(c)), 0) / crewOnShip.length : 30;
  const avgLogistics = crewOnShip.length ? crewOnShip.reduce((a, c) => a + Math.min(100, (c.logistics || 30) * wm(c)), 0) / crewOnShip.length : 30;
  const fuelEffMult  = 1 - avgFuelEff * 0.002;
  const hullEffBonus = avgHullEff * 0.003;
  const hullDmgMult  = 1 - avgHullEff * 0.002;
  const extraCargo   = Math.floor(avgLogistics * 0.2);
  return {
    speed:        Math.max(0.0005, t.baseSpeed * SAILING_PACE_MULT * (1 + (n-50)/200 + s.upgrades.speed*0.15) * fuelMult),
    capacity:     t.baseCapacity + s.upgrades.cargo * 25 + extraCargo,
    maxCrew:      Math.min(14, t.maxCrew + s.upgrades.crew),
    tradePct:     Math.round((tr - 50) / 2 * hullMult),
    crewCnt:      crewOnShip.length,
    fuelMult, hullMult, totalRepair,
    avgMorale:    Math.round(avgMorale),
    avgCombat:    Math.round(avgCombat),
    fuelEffMult, hullEffBonus, hullDmgMult,
    avgFuelEff:   Math.round(avgFuelEff),
    avgHullEff:   Math.round(avgHullEff),
    avgLogistics: Math.round(avgLogistics),
    extraCargo,
    weatherId, weather,
  };
};

const predictionIds = createPredictionIdGenerator();
const makePrediction = (infoId, tier, portKey, portName, accuracy, magMin, magMax, turnsUntil = 1, scope = null) => {
  const resources = scope?.resources?.length ? scope.resources : Object.keys(RESOURCES);
  const portKeys  = scope?.portKeys?.length ? scope.portKeys : Object.keys(PORTS);
  const resource  = resources[Math.floor(Math.random() * resources.length)];
  const targetPort= portKeys[Math.floor(Math.random() * portKeys.length)];
  const direction = Math.random() < 0.5 ? 'up' : 'down';
  const mag = Math.floor(magMin + Math.random() * (magMax - magMin));
  const source = PORT_INFO.find(info => info.id === infoId);
  return { id: predictionIds.next(), infoId, tier, resource, targetPort,
    targetPortName: PORTS[targetPort].name, direction, accuracy, mag,
    turnsUntil, turnsRemaining: turnsUntil,
    applied: false, hit: null, boughtAt: portName,
    sourceName: source?.name || '출처 불명',
    confidenceLabel: accuracy >= 0.7 ? '높음' : accuracy >= 0.5 ? '보통' : '낮음' };
};

const CREW_NAMES = ['김해룡','이바람','박정현','최강석','정승호','장민우','오선장','신무적','한파도','윤청해','임항해','서무역','조상인','강탐험','백용사','류대항','문원양','권북해','노선비','채항도'];
// 지역별 승무원 스탯 보정
const REGION_CREW_BIAS = {
  europe:        { navigation: 5,  trading: 10, stamina: 5,  repair: 0,  morale: 5,  combat: 0,  fuelEff: 0,  hullEff: 5,  logistics: 10 },
  mediterranean: { navigation: 0,  trading: 5,  stamina: 5,  repair: 5,  morale: 15, combat: 5,  fuelEff: 5,  hullEff: 10, logistics: 0  },
  arabian:       { navigation: -5, trading: 15, stamina: 10, repair: 0,  morale: 5,  combat: 10, fuelEff: 15, hullEff: 0,  logistics: 5  },
  south_asia:    { navigation: 5,  trading: 5,  stamina: 15, repair: 15, morale: 5,  combat: 0,  fuelEff: 5,  hullEff: 10, logistics: 5  },
  east_asia:     { navigation: 15, trading: 5,  stamina: 5,  repair: 5,  morale: 0,  combat: 10, fuelEff: 10, hullEff: 0,  logistics: 10 },
  americas:      { navigation: 10, trading: 10, stamina: 10, repair: 5,  morale: 10, combat: 5,  fuelEff: 5,  hullEff: 5,  logistics: 5  },
};
const MAJOR_PORTS = new Set(['london','lisbon','venice','istanbul','alexandria','dubai','mumbai','guangzhou','shanghai','singapore']);
let _crewSeed = 100;
const makeCrew = (region = null) => {
  const id = _crewSeed++;
  const roll = Math.random();
  let special = null;
  if (roll < 0.03)       special = SPECIAL_CREW_POOL.filter(c => c.rarity === 'legendary')[Math.floor(Math.random() * 2)];
  else if (roll < 0.12)  special = SPECIAL_CREW_POOL.filter(c => c.rarity === 'rare')[Math.floor(Math.random() * 2)];
  else if (roll < 0.35)  special = SPECIAL_CREW_POOL.filter(c => c.rarity === 'uncommon')[Math.floor(Math.random() * 5)];
  const bias = REGION_CREW_BIAS[region] || { navigation: 0, trading: 0, stamina: 0, repair: 0, morale: 0, combat: 0 };
  const clamp = (v) => Math.min(100, Math.max(0, v));
  return {
    id, name: special ? special.name : CREW_NAMES[id % CREW_NAMES.length],
    navigation: clamp(Math.floor(30 + Math.random() * 70) + bias.navigation),
    trading:    clamp(Math.floor(30 + Math.random() * 70) + bias.trading),
    stamina:    clamp(Math.floor(20 + Math.random() * 60) + bias.stamina),
    repair:     clamp(Math.floor(10 + Math.random() * 60) + bias.repair),
    morale:     clamp(Math.floor(20 + Math.random() * 60) + bias.morale),
    combat:     clamp(Math.floor(10 + Math.random() * 60) + bias.combat),
    fuelEff:    clamp(Math.floor(10 + Math.random() * 60) + (bias.fuelEff  || 0)),
    hullEff:    clamp(Math.floor(10 + Math.random() * 60) + (bias.hullEff  || 0)),
    logistics:  clamp(Math.floor(10 + Math.random() * 60) + (bias.logistics|| 0)),
    hireCost:        special ? Math.floor(1500 + Math.random() * 5000) : Math.floor(500 + Math.random() * 1500),
    favoriteWeather: Object.keys(WEATHER_TYPES)[Math.floor(Math.random() * Object.keys(WEATHER_TYPES).length)],
    shipId: null,
    specialty: special?.specialty || null, navBonus: special?.navBonus || 0,
    tradeBonus: special?.tradeBonus || 0, rarity: special?.rarity || 'common', label: special?.label || null,
  };
};

let _questId = 1, _evtId = 1;
const generateQuests = () => {
  const portKeys = Object.keys(PORTS), resKeys = Object.keys(RESOURCES);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const res = pick(resKeys);
  const tPort = pick(portKeys);
  const amt = 5 + Math.floor(Math.random() * 25);
  const visitAmt = 2 + Math.floor(Math.random() * 4);
  const tradeAmt = 1000 + Math.floor(Math.random() * 5000);
  return [
    { id: _questId++, type: 'deliver', title: `${RESOURCES[res].icon} ${res} 운송`,
      desc: `${res} ${amt}개를 구매한 뒤 📍 ${PORTS[tPort].name}에서 판매하세요.`, resource: res, targetPort: tPort,
      targetPortName: PORTS[tPort].name, target: amt, progress: 0,
      rewardGold: amt * 70 + 300 + Math.floor(Math.random() * 800), rewardGems: 0, completed: false },
    { id: _questId++, type: 'visit', title: '📍 항구 탐험',
      desc: `미개척 항구 ${visitAmt}곳을 새로 방문하세요. (지도에서 🔒 자물쇠 항구로 이동)`, target: visitAmt, progress: 0, visitedPorts: [],
      rewardGold: visitAmt * 400 + Math.floor(Math.random() * 500), rewardGems: 1, completed: false },
    { id: _questId++, type: 'trade', title: '💰 무역 목표',
      desc: `어느 항구에서든 총 ${tradeAmt.toLocaleString()}금 어치 화물을 판매하세요.`, target: tradeAmt, progress: 0,
      rewardGold: Math.floor(tradeAmt * 0.25) + 300, rewardGems: 0, completed: false },
  ];
};

// ── 일일 목표 생성 ──
const DAILY_RESET_INTERVAL = 24 * 60 * 60 * 1000; // 24시간
const generateDailyGoals = (taxLevel = 1) => {
  const portKeys = Object.keys(PORTS), resKeys = Object.keys(RESOURCES);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const scale = Math.max(1, 1 + (taxLevel - 1) * 0.4);
  const res = pick(resKeys);
  const tPort = pick(portKeys);
  const deliverAmt = Math.floor((8 + Math.floor(Math.random() * 15)) * scale);
  const visitAmt  = Math.min(8, 2 + Math.floor(taxLevel / 3));
  const goldAmt   = Math.floor((2000 + Math.floor(Math.random() * 3000)) * scale);
  const tradesCnt = Math.min(10, 3 + Math.floor(taxLevel / 4));
  return [
    { id: 'dg_deliver', type: 'dg_deliver', title: `${RESOURCES[res].icon} ${res} 일일 운송`,
      desc: `📍 ${PORTS[tPort].name}에서 ${res} ${deliverAmt}개를 오늘 안에 판매하세요.`,
      resource: res, targetPort: tPort, targetPortName: PORTS[tPort].name,
      target: deliverAmt, progress: 0,
      rewardGold: Math.floor(deliverAmt * 80 * scale), rewardGems: 1, completed: false },
    { id: 'dg_visit', type: 'dg_visit', title: '🧭 일일 항구 순례',
      desc: `오늘 새 항구 ${visitAmt}곳을 발견하세요. (지도 🔒 자물쇠 항구 진입)`,
      target: visitAmt, progress: 0, visitedToday: [],
      rewardGold: Math.floor(600 * scale), rewardGems: 1, completed: false },
    { id: 'dg_gold', type: 'dg_gold', title: '💰 일일 매출 목표',
      desc: `오늘 화물 판매로 총 ${goldAmt.toLocaleString()}금 달성하세요.`,
      target: goldAmt, progress: 0,
      rewardGold: Math.floor(goldAmt * 0.3), rewardGems: 0, completed: false },
    { id: 'dg_trades', type: 'dg_trades', title: '🔄 일일 거래 횟수',
      desc: `오늘 판매 거래를 ${tradesCnt}회 완료하세요. (종류·수량 무관)`,
      target: tradesCnt, progress: 0,
      rewardGold: Math.floor(400 * scale), rewardGems: 0, completed: false },
  ];
};

// ── 배달 의뢰 시스템 ──
const NPC_NAMES = {
  europe:        ['토마스 그레이', '마르셀 뒤퐁', '한스 바우어', '윌리엄 드레이크', '피에르 모로'],
  mediterranean: ['조반니 파올로', '카를로스 메디나', '알렉소스 파파스', '마르코 비스콘티'],
  arabian:       ['아흐메드 알카심', '유수프 이브라힘', '파루크 알라시드', '오마르 하산'],
  south_asia:    ['라제시 굽타', '아누프 싱', '비말 차우다리', '크리쉬나 무르티'],
  east_asia:     ['왕광명', '다나카 켄지', '리우 웨이', '박명수', '야마모토 히로'],
  americas:      ['존 스미스', '토마스 제퍼슨', '제임스 무어', '헨리 클레이', '윌리엄 애덤스'],
};
let _deliveryId = 1;
const generatePortDeliveries = (portKey) => {
  const port = PORTS[portKey];
  const region = port.region;
  const names = NPC_NAMES[region] || NPC_NAMES.europe;
  const portKeys = Object.keys(PORTS).filter(k => k !== portKey);
  const resKeys = Object.keys(RESOURCES);
  const pick = arr => arr[Math.floor(Math.random() * arr.length)];
  const count = MAJOR_PORTS.has(portKey) ? 3 : 2;
  return Array.from({ length: count }, () => {
    const toPort = pick(portKeys);
    const res = pick(resKeys);
    const qty = 5 + Math.floor(Math.random() * 20);
    const dist = Math.hypot(port.x - PORTS[toPort].x, port.y - PORTS[toPort].y);
    const reward = Math.floor(qty * 60 * (1 + dist / 30) + Math.random() * 500);
    return { id: _deliveryId++, npc: pick(names), resource: res, qty,
      fromPort: portKey, fromPortName: port.name, toPort, toPortName: PORTS[toPort].name,
      reward, progress: 0, completed: false };
  });
};

// ==================== 튜토리얼 단계 ====================
const TUTORIAL_STEPS = {
  select:  { step: 1, total: 6, icon: '👆', title: '첫 배 고르기', goal: '배를 선택해 항해 준비를 시작하세요.', text: '지도의 배나 오른쪽 함대 카드가 출발점입니다. 선택하면 목적지 후보가 보입니다.' },
  depart:  { step: 2, total: 6, icon: '🧭', title: '시세 보고 목적지 고르기', goal: '가까운 항구의 시세를 확인하세요.', text: '런던이나 앤트워프를 눌러 양털 가격을 비교한 뒤, 좋은 항구라면 시세창의 [목적지 확정]을 누르세요.' },
  confirm: { step: 3, total: 6, icon: '📈', title: '항구 정보 읽기', goal: '시세창에서 목적지 확정 버튼을 누르세요.', text: '가격 추이, 보유 화물의 예상 판매가, 해금 조건을 확인하세요. 출항은 항구 클릭이 아니라 [목적지 확정]으로 결정됩니다.' },
  sailing: { step: 4, total: 6, icon: '⛵', title: '항해 관찰하기', goal: '배가 이동하는 동안 항로와 이벤트를 지켜보세요.', text: '추적 버튼을 켜면 배를 가까이 따라갑니다. 항해 중에는 다음 항구 시세를 천천히 살펴보세요.' },
  sell:    { step: 5, total: 6, icon: '💰', title: '도착 후 판매하기', goal: '시장 창에서 보유 화물을 판매하세요.', text: '정박 항구의 시장에서 보유 화물을 팔아 첫 수익을 만드세요. 판매할 때만 수수료가 붙습니다.' },
  buy:     { step: 6, total: 6, icon: '📦', title: '다음 항해 준비하기', goal: '싼 상품을 조금 매입하고 다시 출항하세요.', text: '화물칸을 비워두지 말고 가격이 낮은 상품을 조금 싣고 다음 항구를 골라보세요. 다시 배를 선택해 출항하면 튜토리얼이 끝납니다.' },
  done:    { step: 6, total: 6, icon: '🧭', title: '자유 항해', goal: '시세와 항로를 보고 스스로 무역 루프를 이어가세요.', text: '이제 배 선택, 시세 확인, 출항, 판매, 매입 흐름을 반복하면 됩니다.' },
};

const CurrencyPill = ({ type = 'gold', value, label, compact = false, className = '' }) => {
  const isGem = type === 'gem';
  const formatted = typeof value === 'number' ? value.toLocaleString() : value;
  return (
    <span className={`currency-pill ${isGem ? 'currency-pill-gem' : ''} ${compact ? 'min-h-0 px-2 py-1 text-xs' : ''} ${className}`}>
      <UiIcon name={isGem ? 'gem-blue' : 'gold-coin'} className="currency-mark" alt={isGem ? '보석' : '금'} />
      <span>
        <span className={`currency-value ${isGem ? 'text-sky-200' : 'text-gold'}`}>{formatted}</span>
        {label && <span className="ml-1 text-[10px] font-bold text-gray-400">{label}</span>}
      </span>
    </span>
  );
};

// ==================== 컴포넌트 ====================
const OceanTycoon = ({ initialSave=null }) => {
  const gsRef = useRef(null);
  const telemetryRef = useRef(null);
  if (!telemetryRef.current) telemetryRef.current = createPioneerTelemetry(PORT_LOCATIONS, initialSave ? 'resume' : 'fresh');
  const [gs, setGsRaw] = useState(() => {
    const firstCrew = { ...makeCrew(), shipId: 1, specialty: null, navBonus: 0, tradeBonus: 0, rarity: 'common', label: null, repair: 10 };
    const v = {
      gold: DEMO_MODE ? 80000 : 0, gems: 3,
      ships: [{ id: 1, type: 'rowboat', name: '황금 수호자호',
        x: portHarbor('lisbon').x, y: portHarbor('lisbon').y, targetX: null, targetY: null, destinationX: null, destinationY: null, route: null, routeIndex: 0, startX: null, startY: null,
        isMoving: false, booster: false, stormUntil: null,
        cargo: DEMO_MODE ? { '양털': 20, '비단': 8 } : { '양털': 8 }, fuel: 100, hull: 100,
        upgrades: { speed: 0, cargo: 0, crew: 0 }, morale: 100 }],
      crew: [firstCrew],
      availableCrew: Array.from({ length: 6 }, () => makeCrew('europe')),
      purchasedInfo: {}, predictions: [], decisionJournal: [],
      beginnerQuest: { step: DEMO_MODE ? 7 : 0 },
      infoBuyCounts: { rumor: 0, hint: 0, analysis: 0, route: 0 },
      taxLevel: 1,
      totalEarned: 0,
      availableQuests: generateQuests(), activeQuests: [],
      visitedPorts: getInitialVisitedPorts(),
      portDeliveries: { lisbon: generatePortDeliveries('lisbon') },
      activeDeliveries: [],
      taxExemptNext: false,
      taxExemptCount: 0,
    };
    gsRef.current = v;
    return v;
  });
  const setGs = useCallback((updater) => {
    setGsRaw(prev => {
      const updated = typeof updater === 'function' ? updater(prev) : updater;
      const next = trackBeginnerVoyage(prev, updated);
      gsRef.current = next;
      return next;
    });
  }, []);

  // Drain accepted actions only after the game state is committed; StrictMode replays drain an empty queue.
  useEffect(() => { telemetryRef.current.observe(gs); }, [gs]);

  const [marcoTalkRequest, setMarcoTalkRequest] = useState(0);
  // 'depart' → 'sailing' → 'sell' → 'buy' → 'done'
  const [tutorialPhase, setTutorialPhase] = useState(DEMO_MODE ? 'done' : 'select');
  const [selShip,       setSelShipRaw]    = useState(1);
  const [tab,           setTab]           = useState('info');
  const [showBuy,       setShowBuy]       = useState(false);
  const [shipGalleryMode, setShipGalleryMode] = useState(null);
  const [arrival, setArrival] = useState(null);
  const arrivalBaseline = useRef(gs.ships);
  const [log,           setLog]           = useState([`⚓ 리스본 항구. 양털 ${DEMO_MODE ? 20 : 8}개가 적재되어 있습니다.`]);
  const [prices,        setPrices]        = useState({});
  const [pricesReady,   setPricesReady]   = useState(false);
  const [priceHistory,  setPriceHistory]  = useState({});
  const [showPortPrice, setShowPortPrice] = useState(null);
  const [selectedPortRes, setSelectedPortRes] = useState(null);
  const [paused,        setPaused]        = useState(false);
  const [lastPrice,     setLastPrice]     = useState(Date.now());
  const [nextUpd,       setNextUpd]       = useState(SMALL_PRICE_INTERVAL_SECONDS);
  const [lastMarketEvent, setLastMarketEvent] = useState(Date.now());
  const [nextMarketEvent, setNextMarketEvent] = useState(MARKET_EVENT_INTERVAL_SECONDS);
  const [lastTax,       setLastTax]       = useState(Date.now());
  const [nextTax,       setNextTax]       = useState(TAX_INTERVAL);
  const [showMarket,    setShowMarket]    = useState(false);
  const [showSellModal, setShowSellModal] = useState(false);
  const [tradeQty,      setTradeQty]      = useState(1);
  const [showInfo,      setShowInfo]      = useState(false);
  const [tradeThesis,   setTradeThesis]   = useState('');
  const [showAllCrew,   setShowAllCrew]   = useState(false);
  const [showLedger, setShowLedger] = useState(false);
  const [showVoyageLog, setShowVoyageLog] = useState(false);
  useEffect(() => {
    const closePanels = event => {
      if (event.key !== 'Escape') return;
      setShowLedger(false); setShowVoyageLog(false);
      document.querySelectorAll('.beginner-details[open]').forEach(details => { details.open = false; });
    };
    window.addEventListener('keydown', closePanels);
    return () => window.removeEventListener('keydown', closePanels);
  }, []);
  const [showQuests,    setShowQuests]    = useState(false);
  const [dailyGoals,    setDailyGoals]    = useState([]);
  const [dailyResetAt,  setDailyResetAt]  = useState(0);
  const [dailyCountdown,setDailyCountdown]= useState('');
  const [showDailyGoals,setShowDailyGoals]= useState(false);
  const [taxCrisisInfo, setTaxCrisisInfo] = useState(null); // { tax, exemptCost } | null
  const [missionSubTab, setMissionSubTab] = useState('daily');
  const [mapEvents,     setMapEvents]     = useState([]);
  const [saveDecided,   setSaveDecided]   = useState(!initialSave);
  const [lastSaved,     setLastSaved]     = useState(null);
  const [tradeDone,     setTradeDone]     = useState(null); // { type: 'buy'|'sell', ts: number } — 0.8s 완료 피드백
  const [bigTradePopup, setBigTradePopup] = useState(null); // { amount: number, id: number } — 큰 거래 보상 연출

  const routeModeRef = useRef(false);
  const [routeMode, setRouteModeRaw] = useState(false);
  const selShipRef = useRef(1);
  const setRouteMode = useCallback((v) => { routeModeRef.current = v; setRouteModeRaw(v); }, []);
  const setSelShip   = useCallback((id) => {
    selShipRef.current = id; setSelShipRaw(id);
    if (id != null) setGs(prev => updateBeginnerQuest(prev, { type: 'select' }));
  }, [setGs]);

  useEffect(() => {
    const events = getNewArrivals(arrivalBaseline.current, gs.ships, PORT_LOCATIONS);
    const voyageCues = DEMO_MODE ? [] : getVoyageSoundCues(arrivalBaseline.current, gs.ships, PORT_LOCATIONS);
    arrivalBaseline.current = gs.ships;
    for (const voyageCue of voyageCues) pioneerAudio.play(voyageCue.cue);
    if (!DEMO_MODE && events.length) setArrival({ ...(events.find(event => event.shipId === selShip) || events[0]), time: Date.now() });
  }, [gs.ships, selShip]);
  useEffect(() => () => pioneerAudio.stop(), []);
  useEffect(() => {
    if (!arrival) return;
    const timer = setTimeout(() => setArrival(null), 8000);
    return () => clearTimeout(timer);
  }, [arrival]);

  useEffect(() => {
    if (gs.beginnerQuest?.step >= BEGINNER_QUESTS.length) setTutorialPhase('done');
  }, [gs.beginnerQuest?.step]);

  const mapViewRef = useRef(DEFAULT_MAP_VIEW);
  const [mapView, setMapViewRaw] = useState(DEFAULT_MAP_VIEW);
  const setMapView = useCallback((v) => {
    const next = typeof v === 'function' ? v(mapViewRef.current) : v;
    mapViewRef.current = next;
    setMapViewRaw(next);
  }, []);

  const [grabbing, setGrabbing] = useState(false);
  const [followShip, setFollowShip] = useState(false);
  const mapRef   = useRef(null);
  const [mapSize, setMapSize] = useState({ width: 600, height: 400 });
  useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const width = element.clientWidth, height = element.clientHeight;
      setMapSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [saveDecided]);
  const dragRef  = useRef({ active: false, sx: 0, sy: 0, px: 0, py: 0, moved: false });
  const ptrsRef    = useRef({});
  const pinchRef   = useRef({ dist: 0 });
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const zoomDragRef= useRef({ active: false, startY: 0, startZoom: 1, cx: 0, cy: 0 });
  const shipEventCooldownRef = useRef({});

  const clampXY = useCallback((x, y, zoom) => {
    const el = mapRef.current; if (!el) return { x, y };
    return clampMapView({ x, y, zoom, width: el.clientWidth, height: el.clientHeight });
  }, []);

  const zoomAt = useCallback((factor, centerX = null, centerY = null) => {
    const el = mapRef.current; if (!el) return;
    setFollowShip(false);
    const cx = centerX ?? el.clientWidth / 2;
    const cy = centerY ?? el.clientHeight / 2;
    setMapView(prev => zoomMapViewAt({
      view: prev,
      factor,
      centerX: cx,
      centerY: cy,
      width: el.clientWidth,
      height: el.clientHeight,
    }));
  }, [setMapView]);

  const handleWheel = useCallback((e) => {
    e.preventDefault();
    const rect = mapRef.current.getBoundingClientRect();
    const cx = e.clientX - rect.left, cy = e.clientY - rect.top;
    const factor = e.deltaY > 0 ? 0.88 : 1.14;
    zoomAt(factor, cx, cy);
  }, [zoomAt]);

  useEffect(() => {
    const el = mapRef.current; if (!el) return;
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, [handleWheel,saveDecided]);

  // Follow presentation uses a wider view and eases toward a look-ahead point.
  useEffect(() => {
    if (!followShip) return;
    let frame, last=0;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const tick=now=>{
      frame=requestAnimationFrame(tick);
      if(now-last<48)return;
      const elapsed=last?now-last:50;last=now;
      const ship=gsRef.current?.ships.find(s=>s.id===selShip), el=mapRef.current;
      if(!ship?.isMoving||!el)return;
      const W=el.clientWidth,H=el.clientHeight,zoom=FOLLOW_ZOOM;
      const angle=Math.atan2((ship.targetY-ship.y)*H,(ship.targetX-ship.x)*W);
      const target=clampXY(W*(.5-Math.cos(angle)*.1)-(ship.x/100)*W*zoom,H*(.5-Math.sin(angle)*.08)-(ship.y/100)*H*zoom,zoom);
      const next=reduced.matches?{...target,zoom}:easeCamera(mapViewRef.current,{...target,zoom},elapsed);
      const before=mapViewRef.current;
      if(Math.abs(next.x-before.x)+Math.abs(next.y-before.y)+Math.abs(next.zoom-before.zoom)>.025)setMapView(next);
    };
    frame=requestAnimationFrame(tick);
    return()=>cancelAnimationFrame(frame);
  }, [followShip, selShip, clampXY, setMapView]);

  // 배가 정박하면 추적 모드 자동 해제
  useEffect(() => {
    if (!followShip) return;
    const ship = gs.ships.find(s => s.id === selShip);
    if (!ship?.isMoving) setFollowShip(false);
  }, [followShip, gs.ships, selShip]);

  const onPtrDown = useCallback((e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    ptrsRef.current[e.pointerId] = { x: e.clientX, y: e.clientY };
    const n = Object.keys(ptrsRef.current).length;
    if (n === 1) {
      const now = Date.now();
      const dt  = now - lastTapRef.current.time;
      const dd  = Math.hypot(e.clientX - lastTapRef.current.x, e.clientY - lastTapRef.current.y);
      const isDoubleTap = e.pointerType !== 'mouse' && dt < 300 && dd < 50;
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      if (isDoubleTap) {
        // 더블탭: 즉시 zoomDrag 모드 — 위로 드래그=줌인, 아래=줌아웃
        const rect = mapRef.current.getBoundingClientRect();
        zoomDragRef.current = {
          active: true,
          startY: e.clientY,
          startZoom: mapViewRef.current.zoom,
          cx: e.clientX - rect.left,
          cy: e.clientY - rect.top,
        };
        dragRef.current.active = false;
        lastTapRef.current.time = 0; // 다음 탭이 다시 더블탭 트리거하지 않도록 리셋
      } else {
        zoomDragRef.current.active = false;
        dragRef.current = { active: true, sx: e.clientX, sy: e.clientY, px: mapViewRef.current.x, py: mapViewRef.current.y, moved: false };
      }
      setGrabbing(true);
      setFollowShip(false);
    } else if (n === 2) {
      zoomDragRef.current.active = false;
      dragRef.current.active = false;
      const ids = Object.keys(ptrsRef.current);
      pinchRef.current.dist = Math.hypot(ptrsRef.current[ids[1]].x - ptrsRef.current[ids[0]].x, ptrsRef.current[ids[1]].y - ptrsRef.current[ids[0]].y);
    }
  }, [setFollowShip]);

  const onPtrMove = useCallback((e) => {
    if (!ptrsRef.current[e.pointerId]) return;
    ptrsRef.current[e.pointerId] = { x: e.clientX, y: e.clientY };
    const n = Object.keys(ptrsRef.current).length;
    if (n === 1 && zoomDragRef.current.active) {
      // 더블탭 드래그 줌: 위=줌인, 아래=줌아웃
      const dy = zoomDragRef.current.startY - e.clientY;
      const factor = Math.pow(1.012, dy);
      const { cx, cy } = zoomDragRef.current;
      setMapView(prev => {
        const el = mapRef.current;
        if (!el) return prev;
        return zoomMapViewAt({
          view: { ...prev, zoom: zoomDragRef.current.startZoom },
          factor,
          centerX: cx,
          centerY: cy,
          width: el.clientWidth,
          height: el.clientHeight,
        });
      });
      dragRef.current.moved = true;
    } else if (n === 1 && dragRef.current.active) {
      const dx = e.clientX - dragRef.current.sx, dy = e.clientY - dragRef.current.sy;
      if (Math.abs(dx) > 5 || Math.abs(dy) > 5) dragRef.current.moved = true;
      setMapView(prev => { const { x, y } = clampXY(dragRef.current.px + dx, dragRef.current.py + dy, prev.zoom); return { ...prev, x, y }; });
    } else if (n === 2) {
      const ids = Object.keys(ptrsRef.current);
      const nd = Math.hypot(ptrsRef.current[ids[1]].x - ptrsRef.current[ids[0]].x, ptrsRef.current[ids[1]].y - ptrsRef.current[ids[0]].y);
      const ratio = nd / (pinchRef.current.dist || nd);
      pinchRef.current.dist = nd;
      const rect = mapRef.current.getBoundingClientRect();
      const cx = (ptrsRef.current[ids[0]].x + ptrsRef.current[ids[1]].x) / 2 - rect.left;
      const cy = (ptrsRef.current[ids[0]].y + ptrsRef.current[ids[1]].y) / 2 - rect.top;
      setMapView(prev => zoomMapViewAt({
        view: prev,
        factor: ratio,
        centerX: cx,
        centerY: cy,
        width: rect.width,
        height: rect.height,
      }));
    }
  }, [clampXY, setMapView]);

  const addLog = useCallback((m) => setLog(p => [m, ...p.slice(0, 29)]), []);

  const chooseDestinationPort = useCallback((pk) => {
    const sid = selShipRef.current;
    const p = PORTS[pk];
    if (!p) return;
    setShowPortPrice(null);
    setSelectedPortRes(null);
    // Reviewing the displayed comparison or confirming a route is an action;
    // merely opening a port window is not a completed comparison.
    setGs(prev => updateBeginnerQuest(prev, { type: 'inspect' }));
    setGs(prev => {
      const s = prev.ships.find(x => x.id === sid); if (!s) return prev;
      if (prev.crew.filter(c => c.shipId === sid).length < 1) { addLog('🚫 출항하려면 승무원이 최소 1명 필요!'); return prev; }
      const access = getPortAccessState(pk, prev.totalEarned);
      if (!access.unlocked) { addLog(`🔒 ${p.name} 항로는 잠겨 있습니다. 해금 조건: ${access.label}`); return prev; }
      if (portOf(s) === pk) return prev;
      addLog(`${s.name}이(가) ${p.name}으로 ${s.isMoving ? '항로 변경' : '항해 중'}...`);
      const sourcePortKey = portOf(s);
      const sourcePort = sourcePortKey ? portWithHarbor(sourcePortKey) : findPortForShip(s, PORTS);
      const destinationWithHarbor = portWithHarbor(pk);
      return { ...prev, ships: prev.ships.map(s2 => s2.id === sid
        ? createDepartureState(s2, destinationWithHarbor, sourcePort) : s2) };
    });
    setRouteMode(false);
    if (tutorialPhase === 'depart' || tutorialPhase === 'confirm') setTutorialPhase('sailing');
  }, [addLog, setGs, setRouteMode, tutorialPhase, setTutorialPhase]);

  const onPtrUp = useCallback((e) => {
    // Opening an overlay can emit pointerleave without a preceding map press.
    if (!ptrsRef.current[e.pointerId]) return;
    const wasMoved = dragRef.current.moved || zoomDragRef.current.active;
    delete ptrsRef.current[e.pointerId];
    if (Object.keys(ptrsRef.current).length === 0) {
      dragRef.current.active = false; dragRef.current.moved = false;
      zoomDragRef.current.active = false;
      setGrabbing(false);
      if (!wasMoved) {
        const rect = mapRef.current.getBoundingClientRect();
        const { x: vx, y: vy, zoom } = mapViewRef.current;
        const mx = (e.clientX - rect.left - vx) / (rect.width  * zoom) * 100;
        const my = (e.clientY - rect.top  - vy) / (rect.height * zoom) * 100;
        const curGs = gsRef.current;
        const portEntry = Object.entries(PORTS).find(([, p]) => Math.hypot(p.x - mx, p.y - my) < 5);

        // 배 클릭 감지: 정박 배는 화면에 그려진 오프셋 위치 기준으로 판정
        const dockGroups = {};
        curGs.ships.forEach(s => {
          if (s.isMoving) return;
          const pk = portOf(s);
          if (!pk) return;
          if (!dockGroups[pk]) dockGroups[pk] = [];
          dockGroups[pk].push(s.id);
        });
        const dockOffsetWorld = (shipId) => {
          const { ox, oy } = getDockedShipScreenOffset({ shipId, dockGroups });
          return {
            x: ox / (rect.width * zoom) * 100,
            y: oy / (rect.height * zoom) * 100,
          };
        };
        const dockedHits  = curGs.ships.filter(s => {
          if (s.isMoving) return false;
          const o = dockOffsetWorld(s.id);
          const pk = portOf(s);
          const anchor = pk ? portHarbor(pk) : s;
          return Math.hypot((anchor.x + o.x) - mx, (anchor.y + o.y) - my) < 2.5;
        });
        const movingHits  = curGs.ships.filter(s =>  s.isMoving && Math.hypot(s.x - mx, s.y - my) < 2.5 && !portEntry);
        const hits = [...dockedHits, ...movingHits];

        // 1순위: 항구 정보 (항로 모드 아닐 때, 배 아이콘 직접 클릭이 아닐 때)
        if (!routeModeRef.current && portEntry && dockedHits.length === 0) {
          const [pk] = portEntry;
          const selected = curGs.ships.find(s => s.id === selShipRef.current);
          if (selected && !selected.isMoving && portOf(selected) === pk) {
            setShowPortPrice(null);
            setSelectedPortRes(null);
            setShowMarket(true);
            return;
          }
          setShowMarket(false);
          setSelectedPortRes(null);
          setShowPortPrice(pk);
          return;
        }

        // 2순위: 정박 배 아이콘 직접 클릭
        if (!routeModeRef.current && dockedHits.length > 0) {
          const curIdx = dockedHits.findIndex(s => s.id === selShipRef.current);
          const hit = dockedHits.length === 1 ? dockedHits[0] : dockedHits[(curIdx + 1) % dockedHits.length];
          if (hit.id === selShipRef.current && routeModeRef.current) { setRouteMode(false); return; }
          setSelShip(hit.id); setRouteMode(true);
          if (tutorialPhase === 'select') setTutorialPhase('depart');
          return;
        }

        // 3순위: 이동 중인 배 (항구 근처가 아닐 때)
        if (!routeModeRef.current && movingHits.length > 0) {
          const curIdx = movingHits.findIndex(s => s.id === selShipRef.current);
          const hit = movingHits.length === 1 ? movingHits[0] : movingHits[(curIdx + 1) % movingHits.length];
          setSelShip(hit.id); setRouteMode(true);
          if (tutorialPhase === 'select') setTutorialPhase('depart');
          return;
        }

        // 항로 모드: 항구 클릭 → 시세 확인 / 빈 곳 클릭 → 취소
        if (routeModeRef.current) {
          if (portEntry) {
            const [pk] = portEntry;
            setShowMarket(false);
            setSelectedPortRes(null);
            setShowPortPrice(pk);
            return;
          } else {
            setRouteMode(false); // 빈 곳 클릭 → 항로 모드 취소
          }
          return;
        }

        // 항로 모드가 아닐 때 빈 곳 클릭 → 항해 중인 배면 선택 해제
        const movingSelected = curGs.ships.find(s => s.id === selShipRef.current && s.isMoving);
        if (movingSelected && !portEntry && hits.length === 0) {
          setRouteMode(false);
        }
      }
    }
  }, [setGs, setSelShip, setRouteMode, tutorialPhase, setTutorialPhase, addLog, setShowPortPrice, setShowMarket, chooseDestinationPort]);

  // ── 저장/불러오기 ──
  const saveGame = useCallback(() => {
    const data = {
      saveVersion: '1.2',
      savedAt: new Date().toISOString(),
      gs: gsRef.current,
      dailyGoals: dailyGoals,
      dailyResetAt: dailyResetAt,
      lastTaxAt: lastTax,
    };
    localStorage.setItem('pioneer_save', JSON.stringify(data));
    setLastSaved(new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    addLog('💾 게임이 저장되었습니다.');
  }, [addLog, dailyGoals, dailyResetAt]);

  const handleLoad = useCallback(() => {
    try {
      const data = initialSave;
      if (!data) return;
      if (!['1.1','1.2'].includes(data.saveVersion)) { addLog('⚠️ 저장 버전 불일치. 새 게임을 시작합니다.'); setSaveDecided(true); return; }
      const loadedGs = { ...gsRef.current, ...data.gs, beginnerQuest: restoreBeginnerQuest(data.gs),
        ships:data.gs.ships.map(ship=>({...gsRef.current.ships[0],...ship,cargo:ship.cargo||{},upgrades:{speed:0,cargo:0,crew:0,...ship.upgrades}})) };
      arrivalBaseline.current = loadedGs.ships;
      telemetryRef.current.reset(loadedGs);
      setArrival(null);
      loadedGs.visitedPorts = [...new Set([...getInitialVisitedPorts(), ...(loadedGs.visitedPorts || [])])];
      predictionIds.restore(loadedGs);
      setGs(loadedGs);
      if (data.dailyGoals && data.dailyResetAt) {
        const now = Date.now();
        if (now < data.dailyResetAt) {
          setDailyGoals(data.dailyGoals);
          setDailyResetAt(data.dailyResetAt);
        } else {
          setDailyGoals(generateDailyGoals(data.gs?.taxLevel || 1));
          setDailyResetAt(now + DAILY_RESET_INTERVAL);
        }
      }
      if (data.lastTaxAt) setLastTax(data.lastTaxAt);
      const t = new Date(data.savedAt).toLocaleString('ko-KR');
      addLog(`📂 저장된 게임을 불러왔습니다. (${t})`);
    } catch { addLog('⚠️ 저장 파일 손상. 새 게임을 시작합니다.'); }
    setSaveDecided(true);
  }, [addLog, setGs, initialSave]);

  // 초기화 — 가격 + 퀘스트 생성
  useEffect(() => {
    const p = {};
    Object.entries(PORTS).forEach(([k, port]) => {
      p[k] = {};
      Object.keys(RESOURCES).forEach(r => {
        const base = 80 + Math.random() * 120;
        const rr = RESOURCE_REGIONS[r];
        let mult = 0.95 + Math.random() * 0.1;
        if (rr?.cheap.includes(port.region))     mult = 0.4 + Math.random() * 0.2;
        if (rr?.expensive.includes(port.region)) mult = 1.8 + Math.random() * 0.6;
        p[k][r] = Math.max(20, Math.floor(base * mult));
      });
    });
    setPrices(p);
    setPricesReady(true);
    const h = {};
    Object.entries(p).forEach(([k, r]) => { h[k] = {}; Object.keys(r).forEach(res => { h[k][res] = [p[k][res]]; }); });
    setPriceHistory(h);
    setGs(prev => ({ ...prev, availableQuests: generateQuests() }));
    // 일일 목표 초기화 (로드 시 덮어씌워짐)
    setDailyGoals(generateDailyGoals(1));
    const nextMidnight = new Date(); nextMidnight.setHours(24, 0, 0, 0);
    setDailyResetAt(nextMidnight.getTime());
  }, []);

  // The game is mounted only after a lobby choice. Restore after price/quest
  // initialization so the initial reset cannot overwrite the saved voyage.
  useEffect(() => { if(initialSave)handleLoad(); },[initialSave,handleLoad]);

  // ── 일일 목표 카운트다운 & 자동 리셋 ──
  useEffect(() => {
    if (!dailyResetAt) return;
    const id = setInterval(() => {
      const now = Date.now();
      if (now >= dailyResetAt) {
        const goals = generateDailyGoals(gsRef.current?.taxLevel || 1);
        setDailyGoals(goals);
        const next = now + DAILY_RESET_INTERVAL;
        setDailyResetAt(next);
        addLog('🌅 일일 목표가 초기화되었습니다!');
        return;
      }
      const rem = dailyResetAt - now;
      const h = Math.floor(rem / 3600000);
      const m = Math.floor((rem % 3600000) / 60000);
      const s = Math.floor((rem % 60000) / 1000);
      setDailyCountdown(`${h}시간 ${m}분 ${s}초`);
    }, 1000);
    return () => clearInterval(id);
  }, [dailyResetAt, addLog]);

  // ── 이동 루프 ──
  useEffect(() => {
    if (paused || !pricesReady) return;
    const id = setInterval(() => {
      let arrivedPorts = []; // scope outside setGs so we can read it after
      setGs(prev => {
        const ap = [];
        const ships = prev.ships.map(s => {
          const st = calcStats(s, prev.crew);
          const hullRepairBase = st.totalRepair * 0.0002 * (1 + st.hullEffBonus);
          if (!s.isMoving || s.targetX === null) {
            return hullRepairBase > 0 ? { ...s, hull: Math.min(100, (s.hull ?? 100) + hullRepairBase) } : s;
          }
          const dx = s.targetX - s.x, dy = s.targetY - s.y;
          const d  = Math.hypot(dx, dy);
          if (d < 1.0) {
            const route = s.route || [];
            const nextRouteIndex = (s.routeIndex || 0) + 1;
            if (route.length > nextRouteIndex) {
              const nextPoint = route[nextRouteIndex];
              return { ...s, x: s.targetX, y: s.targetY, targetX: nextPoint.x, targetY: nextPoint.y, routeIndex: nextRouteIndex,
                hull: Math.min(100, (s.hull ?? 100) + hullRepairBase) };
            }
            addLog(`✅ ${s.name}이(가) 도착했습니다!`);
            const finalX = s.destinationX ?? s.targetX;
            const finalY = s.destinationY ?? s.targetY;
            const arrivedPk = getNearestPortKey({ x: finalX, y: finalY }, PORT_LOCATIONS);
            if (arrivedPk) ap.push({ shipId: s.id, portKey: arrivedPk });
            return { ...s, x: finalX, y: finalY, isMoving: false, targetX: null, targetY: null,
              destinationX: null, destinationY: null, route: null, routeIndex: 0,
              startX: null, startY: null, booster: false, stormUntil: null,
              hull: Math.min(100, (s.hull ?? 100) + hullRepairBase) };
          }
          const isStormed = s.stormUntil && Date.now() < s.stormUntil;
          const effectiveBooster = s.booster && (s.fuel ?? 100) > 5;
          const sp = st.speed * (effectiveBooster ? BOOSTER_SPEED_MULT : 1.0) * (isStormed ? 0.4 : 1.0) * st.weather.speedMult * (DEMO_MODE ? DEMO_SPEED_MULT : 1);
          const baseFuel = effectiveBooster ? 0.015 * BOOSTER_FUEL_COST_MULT : 0.015;
          const fuelCost = baseFuel * st.fuelEffMult * st.weather.fuelMult;
          const a  = Math.atan2(dy, dx);
          const newFuel = Math.max(0, (s.fuel ?? 100) - fuelCost);
          const hullDmg = 0.005 * st.hullDmgMult + st.weather.hullDmg;
          const newHull = Math.min(100, Math.max(0, (s.hull ?? 100) - hullDmg + hullRepairBase));
          return { ...s, x: s.x + sp * Math.cos(a), y: s.y + sp * Math.sin(a),
            fuel: newFuel, hull: newHull, booster: effectiveBooster && newFuel > 5 };
        });

        arrivedPorts = ap; // expose to outer scope for daily goal tracking
        // 방문 퀘스트 + visitedPorts 업데이트
        let goldBonus = 0, gemBonus = 0;
        let activeQuests = prev.activeQuests;
        let visitedPorts = prev.visitedPorts || getInitialVisitedPorts();
        if (ap.length > 0) {
          visitedPorts = [...new Set([...visitedPorts, ...ap.map(a => a.portKey)])];
          activeQuests = prev.activeQuests.map(q => {
            if (q.type !== 'visit' || q.completed) return q;
            let updated = q;
            ap.forEach(({ portKey: pk }) => {
              if (!(updated.visitedPorts || []).includes(pk)) {
                const newVisited = [...(updated.visitedPorts || []), pk];
                const newProg = newVisited.length;
                const done = newProg >= updated.target;
                if (done) { goldBonus += updated.rewardGold; gemBonus += updated.rewardGems || 0; addLog(`✅ 퀘스트 완료: ${updated.title} +${updated.rewardGold.toLocaleString()}금!`); }
                updated = { ...updated, progress: newProg, visitedPorts: newVisited, completed: done };
              }
            });
            return updated;
          });
        }
        // 새 항구 도착 시 20% 확률로 시장 소문 1개 입수
        let newRumors = [];
        if (ap.length > 0) {
          ap.forEach(({ portKey: pk }) => {
            const isNew = !(prev.visitedPorts || getInitialVisitedPorts()).includes(pk);
            if (isNew && Math.random() < 0.2) {
              const ri = PORT_INFO[0];
              const scope = (prev.beginnerQuest?.step ?? 7) < 7 ? getBeginnerInfoScope({ ports: PORTS, unlocked: key => getPortAccessState(key, prev.totalEarned).unlocked, resources: Object.keys(RESOURCES), tradeable: resource => (RESOURCE_TIER[resource] || 1) === 1 || (prev.totalEarned || 0) >= (TIER_GOLD_REQ[RESOURCE_TIER[resource]] || 0) }) : null;
              newRumors.push({ ...makePrediction('rumor', 'basic', pk, PORTS[pk].name, ri.accuracy, ri.magMin, ri.magMax, 1 + Math.floor(Math.random() * 3), scope), paidCost: 0 });
              addLog(`📰 ${PORTS[pk].name}에서 시장 소문을 입수했습니다!`);
            }
          });
        }
        // 항구 도착 시: 승무원 풀 갱신 + 배달 의뢰 생성
        let newAvailableCrew = prev.availableCrew;
        let newPortDeliveries = { ...(prev.portDeliveries || {}) };
        if (ap.length > 0) {
          const lastPort = ap[ap.length - 1].portKey;
          const region = PORTS[lastPort].region;
          const poolSize = MAJOR_PORTS.has(lastPort) ? 6 : 4;
          newAvailableCrew = Array.from({ length: poolSize }, () => makeCrew(region));
          if (!newPortDeliveries[lastPort]) {
            newPortDeliveries[lastPort] = generatePortDeliveries(lastPort);
          }
        }
        return { ...prev, ships, activeQuests, visitedPorts, gold: prev.gold + goldBonus, gems: prev.gems + gemBonus,
          availableCrew: newAvailableCrew, portDeliveries: newPortDeliveries,
          ...(newRumors.length > 0 && { predictions: [...prev.predictions, ...newRumors].slice(-30) }) };
      });
      // 일일 방문 목표 추적 (setGs 밖에서 처리 — arrivedPorts는 위에서 할당됨)
      if (arrivedPorts.length > 0) {
        setDailyGoals(goals => goals.map(g => {
          if (g.type !== 'dg_visit' || g.completed) return g;
          let updated = g;
          arrivedPorts.forEach(({ portKey: pk }) => {
            if (!(updated.visitedToday || []).includes(pk)) {
              const newVisited = [...(updated.visitedToday || []), pk];
              const np = newVisited.length;
              const done = np >= updated.target;
              if (done && !updated.completed) {
                addLog(`🌟 일일 목표 완료: ${updated.title} +${updated.rewardGold.toLocaleString()}금 +${updated.rewardGems}💎`);
                setGsRaw(prev => ({ ...prev, gold: prev.gold + updated.rewardGold, gems: prev.gems + updated.rewardGems }));
              }
              updated = { ...updated, progress: np, visitedToday: newVisited, completed: done };
            }
          });
          return updated;
        }));
      }
    }, 300);
    return () => clearInterval(id);
  }, [paused, pricesReady, addLog]);

  // ── 이벤트 생성 (느린 간격 + 선박별 쿨다운) ──
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const now = Date.now();
      let activeEventCount = 0;
      setMapEvents(prev => {
        const alive = prev.filter(e => now - e.createdAt < e.duration);
        activeEventCount = alive.filter(e => !e.claimed).length;
        return alive;
      });
      const ships = gsRef.current.ships.filter(s => s.isMoving);
      ships.forEach(s => {
        if (activeEventCount >= MAX_ACTIVE_MAP_EVENTS) return;
        const lastAt = shipEventCooldownRef.current[s.id] || 0;
        if (now - lastAt < EVENT_SHIP_COOLDOWN) return;
        if (Math.random() > EVENT_SPAWN_CHANCE) return;
        const types  = ['wreck', 'storm', 'pirate', 'whale', 'treasure', 'current'];
        const icons  = ['🪵',    '⛈️',   '🏴‍☠️', '🐋',    '💰',       '🌊'    ];
        const labels = ['난파선 발견!', '폭풍우 접근!', '해적 출몰!', '고래 출몰!', '보물 발견!', '순조로운 해류!'];
        const weights   = [22, 4, 3, 8, 14, 20];
        const durations = [70000, 42000, 22000, 50000, 70000, 50000];
        const clickable = [true, false, false, false, true, false];
        const total = weights.reduce((a, b) => a + b, 0);
        let r = Math.random() * total, idx = 0;
        for (let i = 0; i < weights.length; i++) { r -= weights[i]; if (r <= 0) { idx = i; break; } }
        const type = types[idx];
        const angle = Math.random() * Math.PI * 2, dist = 1.5 + Math.random() * 3;
        const ex = Math.max(2, Math.min(97, s.x + Math.cos(angle) * dist));
        const ey = Math.max(2, Math.min(97, s.y + Math.sin(angle) * dist));
        const reward = type === 'wreck' ? 100 + Math.floor(Math.random() * 500)
                     : type === 'treasure' ? 300 + Math.floor(Math.random() * 800) : 0;
        const evt = { id: _evtId++, type, icon: icons[idx], label: labels[idx], x: ex, y: ey,
          shipId: s.id, createdAt: now, duration: durations[idx], clickable: clickable[idx],
          claimed: false, reward };
        // 즉각 효과
        if (type === 'storm') {
          const stormDur = 30000 + Math.floor(Math.random() * 30000); // 30~60초 랜덤
          setGs(prev => ({ ...prev, ships: prev.ships.map(x => x.id === s.id ? { ...x, stormUntil: now + stormDur } : x) }));
          addLog(`⛈️ ${s.name}에 폭풍우! ${Math.round(stormDur/1000)}초간 속도 60% 감소.`);
        } else if (type === 'pirate') {
          setGs(prev => {
            const ship = prev.ships.find(x => x.id === s.id);
            if (!ship || Object.keys(ship.cargo).length === 0) return prev;
            const newCargo = {};
            Object.entries(ship.cargo).forEach(([rr, n]) => {
              const lost = Math.ceil(n * (0.03 + Math.random() * 0.05)); // 3~8% 약탈
              const remain = Math.max(0, n - lost);
              if (remain > 0) newCargo[rr] = remain;
            });
            return { ...prev, ships: prev.ships.map(x => x.id === s.id ? { ...x, cargo: newCargo } : x) };
          });
          addLog(`🏴‍☠️ ${s.name}이 해적에게 습격! 화물 일부 약탈.`);
        } else if (type === 'whale') {
          // 고래: 작은 금화 보상 (고래유 판매)
          const whaleGold = 80 + Math.floor(Math.random() * 120);
          setGs(prev => ({ ...prev, gold: prev.gold + whaleGold }));
          addLog(`🐋 ${s.name} 고래 포획! +${whaleGold}금`);
        } else if (type === 'current') {
          // 해류: 연료 회복
          const fuelGain = 8 + Math.floor(Math.random() * 10);
          setGs(prev => ({ ...prev, ships: prev.ships.map(x => x.id === s.id ? { ...x, fuel: Math.min(100, (x.fuel ?? 100) + fuelGain) } : x) }));
          addLog(`🌊 ${s.name}에 순조로운 해류! 연료 +${fuelGain}% 회복.`);
        }
        shipEventCooldownRef.current[s.id] = now;
        activeEventCount += 1;
        setMapEvents(prev => [...prev, evt].slice(-MAX_ACTIVE_MAP_EVENTS));
      });
    }, EVENT_SPAWN_INTERVAL);
    return () => clearInterval(id);
  }, [paused, addLog]);

  // 3-minute small market drift and 1-hour external market event.
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastPrice) / 1000);
      if (elapsed >= SMALL_PRICE_INTERVAL_SECONDS) {
        setPrices(prevPrices => {
          const result = applySmallMarketDrift(prevPrices);
          setPriceHistory(history => appendPriceHistorySnapshot(history, result.prices));
          return result.prices;
        });
        setLastPrice(Date.now());
        setNextUpd(SMALL_PRICE_INTERVAL_SECONDS);
        addLog('📈 시장 시세가 소폭 변동했습니다.');
        saveGame();
      } else {
        setNextUpd(SMALL_PRICE_INTERVAL_SECONDS - elapsed);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [paused, lastPrice, addLog]);

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - lastMarketEvent) / 1000);
      if (elapsed >= MARKET_EVENT_INTERVAL_SECONDS) {
        const appliedAt = Date.now();
        setPrices(prevPrices => {
          const eventResult = applyMajorMarketEvent(prevPrices);
          const tick = applyPredictionMarketTick(eventResult.prices, gsRef.current?.predictions || [], { appliedAt });
          const nextPrices = tick.prices;
          setGs(prev => ({
            ...prev,
            availableQuests: generateQuests(),
            predictions: tick.predictions.slice(-30),
            ...(Array.isArray(prev.decisionJournal) ? { decisionJournal: recordPredictionObservations(prev.decisionJournal, tick.observations) } : {}),
          }));
          setPriceHistory(history => appendPriceHistorySnapshot(history, nextPrices));
          const firstImpact = eventResult.impacts[0];
          if (firstImpact) {
            const directionText = firstImpact.direction > 0 ? '급등' : '급락';
            addLog('🌐 대형 시장 사건! ' + firstImpact.resource + ' 가격이 ' + eventResult.impacts.length + '개 항구에서 ' + directionText + '했습니다.');
          } else {
            addLog('🌐 대형 시장 사건이 지나갔지만 가격 충격은 제한적이었습니다.');
          }
          return nextPrices;
        });
        setLastMarketEvent(Date.now());
        setNextMarketEvent(MARKET_EVENT_INTERVAL_SECONDS);
        saveGame();
      } else {
        setNextMarketEvent(MARKET_EVENT_INTERVAL_SECONDS - elapsed);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [paused, lastMarketEvent, addLog]);

  // ── 세금 (하루 1회 징수, 급격한 지수 성장) ──
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      const el = Math.floor((Date.now() - lastTax) / 1000);
      if (el >= TAX_INTERVAL) {
        setGs(prev => {
          if (prev.taxExemptNext) {
            addLog(`🛡️ 세금 면제 적용! 이번 세금 ${calcTax(prev.ships.length, prev.taxLevel).toLocaleString()}금 면제.`);
            return { ...prev, taxExemptNext: false, taxExemptCount: (prev.taxExemptCount || 0) + 1 };
          }
          const tax = calcTax(prev.ships.length, prev.taxLevel);
          if (prev.gold >= tax) {
            addLog(`🏛️ 일일 세금 ${tax.toLocaleString()}금 납부 (Lv.${prev.taxLevel})`);
            return { ...prev, gold: prev.gold - tax };
          } else if (prev.gems >= 1) {
            addLog(`💎 금 부족! 다이아몬드 1개로 세금 대납 (Lv.${prev.taxLevel})`);
            return { ...prev, gems: prev.gems - 1 };
          } else {
            addLog(`🚨 세금 납부 불가! 세무관이 찾아옵니다... (Lv.${prev.taxLevel})`);
            const exemptCost = 2 + (prev.taxExemptCount || 0);
            setTaxCrisisInfo({ tax, exemptCost, canExempt: prev.gems >= exemptCost });
            return prev;
          }
        });
        setLastTax(Date.now());
      } else setNextTax(TAX_INTERVAL - el);
    }, 1000);
    return () => clearInterval(id);
  }, [paused, lastTax, addLog]);

  // 파생값
  const cur     = gs.ships.find(s => s.id === selShip) || null;
  const portKey = cur ? portOf(cur) : null;
  const atPort  = !!portKey && !cur?.isMoving;
  const st      = cur ? calcStats(cur, gs.crew) : null;
  const nextTaxAmount = calcTax(gs.ships.length, gs.taxLevel);
  const nextUnlockProgress = getNextUnlockProgress({
    ports: PORTS,
    totalEarned: gs.totalEarned,
    getPortAccessState,
  });
  const cargoN  = (s) => Object.values(s?.cargo || {}).reduce((a, v) => a + v, 0);
  const cargoSaleHints = getCargoSaleHints({
    ports: PORTS,
    prices,
    cargo: cur?.cargo,
    currentPortKey: portKey,
    totalEarned: gs.totalEarned,
    getPortAccessState,
    limit: 3,
  });
  const fleetTradeFlow = getFleetTradeFlow({
    ship: cur ? {
      id: cur.id,
      name: cur.name,
      cargoUsed: cargoN(cur),
      cargoCapacity: st?.capacity || 0,
      isMoving: cur.isMoving || false,
    } : null,
    atPort,
    marketOpen: showMarket,
    routeMode,
  });
  const journeyProgress = (s) => {
    if (!s?.isMoving || s.startX == null) return 0;
    const route = s.route?.length ? s.route : [{ x: s.startX, y: s.startY }, { x: s.targetX, y: s.targetY }];
    const total = route.slice(1).reduce((sum, pt, i) => sum + Math.hypot(pt.x - route[i].x, pt.y - route[i].y), 0);
    const currentIndex = Math.max(1, s.routeIndex || 1);
    const doneBefore = route.slice(1, currentIndex).reduce((sum, pt, i) => sum + Math.hypot(pt.x - route[i].x, pt.y - route[i].y), 0);
    const legStart = route[currentIndex - 1] || { x: s.startX, y: s.startY };
    const done = doneBefore + Math.hypot(s.x - legStart.x, s.y - legStart.y);
    return total > 0 ? Math.min(100, (done / total) * 100) : 0;
  };
  const eta = (s) => {
    if (!s?.isMoving || s.targetX === null) return null;
    const route = s.route?.length ? s.route : [{ x: s.x, y: s.y }, { x: s.targetX, y: s.targetY }];
    const currentIndex = Math.max(1, s.routeIndex || 1);
    const legRemaining = Math.max(0, Math.hypot(s.targetX - s.x, s.targetY - s.y) - 1.0);
    const laterRemaining = route.slice(currentIndex + 1).reduce((sum, pt, i) => {
      const prev = route[currentIndex + i];
      return sum + Math.hypot(pt.x - prev.x, pt.y - prev.y);
    }, 0);
    const remaining = legRemaining + laterRemaining;
    const isStormed = s.stormUntil && Date.now() < s.stormUntil;
    const sp = calcStats(s, gs.crew).speed * (s.booster ? BOOSTER_SPEED_MULT : 1.0) * (isStormed ? 0.4 : 1.0);
    const secs = Math.round(remaining / (sp / 0.3));
    if (secs >= 3600) return `${Math.floor(secs/3600)}h ${String(Math.floor((secs%3600)/60)).padStart(2,'0')}m`;
    return `${String(Math.floor(secs/60)).padStart(2,'0')}:${String(secs%60).padStart(2,'0')}`;
  };
  const fmt = (s) => {
    if (s >= 3600) return `${Math.floor(s/3600)}h ${String(Math.floor((s%3600)/60)).padStart(2,'0')}m`;
    return `${String(Math.floor(s/60)).padStart(2,'0')}:${String(s%60).padStart(2,'0')}`;
  };
  const advisor = (() => {
    const cargoCount = cur ? cargoN(cur) : 0;
    const nextUnlock = Object.entries(PORTS)
      .map(([key, port]) => ({ key, port, access: getPortAccessState(key, gs.totalEarned) }))
      .filter(x => !x.access.unlocked)
      .sort((a, b) => a.access.required - b.access.required)[0];
    if (!cur) return { icon: '👆', title: '배를 선택하세요', text: '왼쪽 함대 목록이나 지도 위 배를 누르면 항로와 상태를 관리할 수 있습니다.', tone: 'blue' };
    if (tutorialPhase !== 'done' && TUTORIAL_STEPS[tutorialPhase]) {
      const step = TUTORIAL_STEPS[tutorialPhase];
      return { icon: step.icon, title: `${step.step}/${step.total} ${step.title}`, text: step.text, goal: step.goal, step: step.step, total: step.total, tone: tutorialPhase };
    }
    if (routeMode) return { icon: '🧭', title: '목적지 선택 중', text: '항구를 눌러 시세를 확인한 뒤 시세창의 [목적지 확정]으로 출항하세요. 잠긴 항구는 해금 조건이 표시됩니다.', goal: '시세를 먼저 보고 목적지를 확정하세요.', tone: 'depart' };
    if (cur.isMoving) return { icon: '⛵', title: '항해 관찰 중', text: `도착 예정 ${eta(cur) || '--:--'} · 항로와 날씨를 지켜보며 다음 항구의 시세를 천천히 비교해보세요.`, goal: '항해 중에는 다음 매매 후보를 살펴보세요.', tone: 'sailing' };
    if (atPort && cargoCount > 0) return { icon: '💰', title: '시세 확인', text: `${PORTS[portKey].name}에 정박 중입니다. 보유 화물을 바로 팔기보다 주변 항구 흐름과 비교해도 좋습니다.`, tone: 'sell' };
    if (atPort && cargoCount === 0) return { icon: '📦', title: '화물 적재', text: '화물칸이 비었습니다. 거래소에서 가격이 낮은 상품을 고르고, 목적지 후보의 시세를 확인해보세요.', tone: 'buy' };
    if (nextUnlock) return { icon: '🔓', title: '다음 항로 해금', text: `${nextUnlock.port.name} 항로는 ${nextUnlock.access.label} 달성 후 열립니다.`, tone: 'unlock' };
    return { icon: '🧭', title: '자유 항해', text: '바다를 지켜보며 가격 흐름이 좋은 항구를 기다리고, 여유 있을 때 선박과 승무원을 정비하세요.', tone: 'done' };
  })();

  // 'sailing' → 'sell': 배 도착 시
  useEffect(() => {
    if (tutorialPhase === 'sailing' && atPort) setTutorialPhase('sell');
  }, [tutorialPhase, atPort]);
  useEffect(() => {
    if (tutorialPhase === 'depart' && routeMode && showPortPrice) setTutorialPhase('confirm');
  }, [tutorialPhase, routeMode, showPortPrice]);
  // 'sell' → 'buy': 화물 전부 팔았을 때
  useEffect(() => {
    if (tutorialPhase === 'sell' && atPort && cur && Object.keys(cur.cargo).length === 0) {
      setTutorialPhase('buy'); addLog('💰 잘했어요! 이제 여기서 싸게 사서 다른 항구에서 파세요.');
    }
  }, [tutorialPhase, atPort, cur, addLog]);
  // 'buy' → 'done': 구매 후 다시 출발하면 완료
  useEffect(() => {
    if (tutorialPhase === 'buy' && cur?.isMoving) {
      setTutorialPhase('done'); addLog('🎉 무역의 기본을 익혔습니다! 자유롭게 항해하세요!');
    }
  }, [tutorialPhase, cur?.isMoving, addLog]);
  useEffect(() => {
    if (atPort && !cur?.isMoving) {
      setShowPortPrice(null);
      setSelectedPortRes(null);
      setShowMarket((gsRef.current?.beginnerQuest?.step ?? 7) >= 3);
    }
    else { setShowMarket(false); setShowSellModal(false); }
  }, [atPort, cur?.isMoving]);

  // ── 거래 ──
  const getBuy  = (res) => calcBuyPrice(prices[portKey]?.[res] || 0, st?.tradePct || 0);
  const getSell = (res) => calcSellPrice(prices[portKey]?.[res] || 0, st?.tradePct || 0);
  const cargoSellTotal = (ship, pk) => {
    if (!pk || !prices[pk]) return 0;
    const tp = calcStats(ship, gs.crew).tradePct;
    const fr = getFeeRate(tp);
    return Object.entries(ship.cargo).reduce((sum, [r, n]) => sum + Math.floor(calcSellPrice(prices[pk][r] || 0, tp) * n * (1 - fr / 100)), 0);
  };
  const renderCargoInventory = (ship, capacity, { compact = false } = {}) => {
    const entries = Object.entries(ship.cargo);
    const used = cargoN(ship);
    const visibleSlots = Math.max(compact ? 8 : 12, Math.min(compact ? 8 : 16, entries.length + Math.min(6, Math.max(0, capacity - used))));
    const cells = [
      ...entries.map(([res, qty]) => ({ type: 'item', res, qty })),
      ...Array.from({ length: Math.max(0, visibleSlots - entries.length) }, () => ({ type: 'empty' })),
    ];
    return (
      <div className={`grid ${compact ? 'grid-cols-4 gap-1.5' : 'grid-cols-5 gap-1.5'}`}>
        {cells.map((cell, idx) => {
          if (cell.type === 'empty') {
            return <div key={`empty-${idx}`} className={`${compact ? 'h-12' : 'h-14'} inventory-slot-frame rounded-lg border border-dashed border-slate-700 bg-slate-950/45 opacity-70`} />;
          }
          const sellP = atPort ? getSellTotal(getSell(cell.res), 1, getFeeRate(st?.tradePct)) : null;
          return (
            <div key={cell.res} title={`${cell.res} ×${cell.qty}${sellP ? ` - ${(sellP * cell.qty).toLocaleString()}금` : ''}`}
              className={`${compact ? 'h-12' : 'h-14'} inventory-slot-frame relative rounded-lg border border-gold/35 bg-gradient-to-b from-slate-800 to-slate-950 p-1.5 flex flex-col items-center justify-center shadow-inner group`}>
              <ResourceIcon res={cell.res} className={compact ? 'w-7 h-7' : 'w-8 h-8'} />
              <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 text-[10px] font-black text-gold">×{cell.qty}</span>
              {sellP && <span className="absolute -top-1 -right-1 rounded bg-emerald-900 px-1 text-[9px] font-bold text-emerald-100">{(sellP * cell.qty / 1000).toFixed(1)}k</span>}
              <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-1 bg-black text-white text-xs px-2 py-1 rounded whitespace-nowrap opacity-0 group-hover:opacity-100 pointer-events-none z-30 transition-opacity">
                {cell.res} ×{cell.qty}{sellP ? ` = ${(sellP * cell.qty).toLocaleString()}금` : ''}
              </span>
            </div>
          );
        })}
      </div>
    );
  };

  const doBuy = useCallback((res, n) => {
    if (!cur || !portKey || n < 1 || cur.isMoving) return;
    const tradePct = calcStats(cur, gs.crew).tradePct;
    const price = calcBuyPrice(prices[portKey]?.[res] || 0, tradePct);
    const total = getBuyTotal(price, n);
    const requestId = telemetryRef.current.request('buy', res, portKey, cur, n);
    if (gsRef.current.gold < total) { telemetryRef.current.reject(requestId, 'insufficient_gold'); addLog(`❌ 금 부족! 필요: ${total.toLocaleString()}금`); return; }
    const cap = calcStats(cur, gs.crew).capacity;
    if (cargoN(cur) + n > cap) { telemetryRef.current.reject(requestId, 'insufficient_capacity'); addLog(`❌ 화물 공간 부족! 여유: ${cap - cargoN(cur)}개`); return; }
    telemetryRef.current.trade('buy', res, portKey, cur, n, -total, requestId);
    setGs(prev => updateBeginnerQuest({ ...prev, gold: prev.gold - total,
      ships: prev.ships.map(s => s.id === cur.id ? { ...s, cargo: { ...s.cargo, [res]: (s.cargo[res] || 0) + n } } : s) }, { type: 'buy', shipId: cur.id }));
    setPrices(prevPrices => {
      const nextPrices = applyPlayerTradeImpact(prevPrices, portKey, res, n, 'buy');
      setPriceHistory(history => appendPriceHistorySnapshot(history, nextPrices));
      return nextPrices;
    });
    addLog(`✅ ${RESOURCES[res].icon} ${res} ×${n} 구매 -${total.toLocaleString()}금 (구매 수수료 없음)`);
    pioneerAudio.play('trade');
    setTradeDone({ type: 'buy', ts: Date.now() });
    setTimeout(() => setTradeDone(null), 800);
  }, [cur, portKey, prices, setGs, gs.crew, addLog, setPrices]);

  const doSell = useCallback((res, n) => {
    if (!cur || !portKey || n < 1 || cur.isMoving) return;
    const have = cur.cargo[res] || 0;
    const qty = Math.min(n, have);
    const requestId = telemetryRef.current.request('sell', res, portKey, cur, n);
    if (qty < 1) { telemetryRef.current.reject(requestId, 'insufficient_cargo'); addLog('❌ 화물 없음!'); return; }
    const tradePct = calcStats(cur, gs.crew).tradePct;
    const price = calcSellPrice(prices[portKey]?.[res] || 0, tradePct);
    const feeRate = getFeeRate(tradePct);
    const total = getSellTotal(price, qty, feeRate);
    const prevEarned = gsRef.current?.totalEarned || 0;
    const newEarned = prevEarned + total;
    const milestoneCrossed = EARN_MILESTONES.filter(m => m > prevEarned && m <= newEarned).length;
    const acceptedAt = Date.now();
    telemetryRef.current.trade('sell', res, portKey, cur, qty, total, requestId);
    setGs(prev => {
      const soldShip = prev.ships.find(s => s.id === cur.id);
      const cargo = { ...soldShip.cargo };
      const saleProof = !soldShip.isMoving && portOf(soldShip) === portKey && (soldShip.cargo[res] || 0) >= qty
        ? { shipId: cur.id, portKey, resource: res, quantity: qty, quote: prices[portKey]?.[res], unitPrice: price, feeRate, netProceeds: total, requestId, acceptedAt }
        : null;
      cargo[res] = (cargo[res] || 0) - qty;
      if (cargo[res] <= 0) delete cargo[res];
      let goldBonus = 0, gemBonus = 0;
      const updatedQuests = prev.activeQuests.map(q => {
        if (q.completed) return q;
        if (q.type === 'deliver' && q.resource === res && portKey === q.targetPort) {
          const np = Math.min(q.target, q.progress + qty);
          const done = np >= q.target;
          if (done) { goldBonus += q.rewardGold; addLog(`✅ 퀘스트 완료: ${q.title} +${q.rewardGold.toLocaleString()}금!`); }
          return { ...q, progress: np, completed: done };
        }
        if (q.type === 'trade') {
          const np = q.progress + total;
          const done = np >= q.target;
          if (done && !q.completed) { goldBonus += q.rewardGold; gemBonus += q.rewardGems || 0; addLog(`✅ 퀘스트 완료: ${q.title} +${q.rewardGold.toLocaleString()}금!`); }
          return { ...q, progress: np, completed: done };
        }
        return q;
      });
      // 배달 의뢰 완료 체크
      const updatedDeliveries = (prev.activeDeliveries || []).map(d => {
        if (d.completed || d.resource !== res || d.toPort !== portKey) return d;
        const np = Math.min(d.qty, (d.progress || 0) + qty);
        const done = np >= d.qty;
        if (done) { goldBonus += d.reward; addLog(`📦 배달 완료! ${d.npc}: ${RESOURCES[res].icon} ${res} → ${d.toPortName} +${d.reward.toLocaleString()}금!`); }
        return { ...d, progress: np, completed: done };
      });
      return attachSaleReceipt(updateBeginnerQuest({ ...prev, gold: prev.gold + total + goldBonus, gems: prev.gems + gemBonus,
        totalEarned: (prev.totalEarned || 0) + total,
        taxLevel: prev.taxLevel + milestoneCrossed,
        ships: prev.ships.map(s => s.id === cur.id ? { ...s, cargo } : s),
        activeQuests: updatedQuests, activeDeliveries: updatedDeliveries }, { type: 'sell', shipId: cur.id, total, feeRate }), saleProof, gs.decisionJournal);
    });
    addLog(`💰 ${RESOURCES[res].icon} ${res} ×${qty} 판매 +${total.toLocaleString()}금 (수수료 ${feeRate}%)`);
    if (milestoneCrossed > 0) addLog(`📊 무역 규모 성장! 세금 레벨 상승 (${EARN_MILESTONES.find(m => m > prevEarned && m <= newEarned)?.toLocaleString()}금 돌파)`);
    setPrices(prevPrices => {
      const nextPrices = applyPlayerTradeImpact(prevPrices, portKey, res, qty, 'sell');
      setPriceHistory(history => appendPriceHistorySnapshot(history, nextPrices));
      return nextPrices;
    });
    pioneerAudio.play('trade');
    setTradeDone({ type: 'sell', ts: Date.now() });
    setTimeout(() => setTradeDone(null), 800);
    if (total >= 1000) {
      const popupId = Date.now();
      setBigTradePopup({ amount: total, id: popupId });
      setTimeout(() => setBigTradePopup(prev => prev?.id === popupId ? null : prev), 1600);
    }
    // 일일 목표 진행 추적
    setDailyGoals(goals => {
      let bonusGold = 0, bonusGems = 0;
      const next = goals.map(g => {
        if (g.completed) return g;
        let np = g.progress, done = false;
        if (g.type === 'dg_gold') { np = g.progress + total; done = np >= g.target; }
        else if (g.type === 'dg_trades') { np = g.progress + 1; done = np >= g.target; }
        else if (g.type === 'dg_deliver' && g.resource === res && portKey === g.targetPort) { np = Math.min(g.target, g.progress + qty); done = np >= g.target; }
        else return g;
        if (done && !g.completed) {
          bonusGold += g.rewardGold; bonusGems += g.rewardGems || 0;
          addLog(`🌟 일일 목표 완료: ${g.title} +${g.rewardGold.toLocaleString()}금${g.rewardGems ? ` +${g.rewardGems}💎` : ''}`);
        }
        return { ...g, progress: np, completed: done };
      });
      if (bonusGold > 0 || bonusGems > 0) setGsRaw(prev => ({ ...prev, gold: prev.gold + bonusGold, gems: prev.gems + bonusGems }));
      return next;
    });
  }, [cur, portKey, prices, setGs, gs.crew, gs.decisionJournal, addLog]);

  const refuel = () => {
    if (!cur || !portKey) return;
    const need = 100 - (cur.fuel ?? 100);
    if (need < 1) { addLog('⛽ 연료가 이미 가득합니다!'); return; }
    const cost = Math.floor(need * 2);
    if (gs.gold < cost) { addLog(`❌ 금 부족! 보충 비용: ${cost}금`); return; }
    setGs(prev => ({ ...prev, gold: prev.gold - cost, ships: prev.ships.map(s => s.id === cur.id ? { ...s, fuel: 100 } : s) }));
    addLog(`⛽ 연료 완전 보충 -${cost}금`);
  };
  const doRepair = () => {
    if (!cur || !portKey) return;
    const need = 100 - (cur.hull ?? 100);
    if (need < 1) { addLog('🔧 내구도가 이미 최대입니다!'); return; }
    const cost = Math.floor(need * 5);
    if (gs.gold < cost) { addLog(`❌ 금 부족! 수리 비용: ${cost}금`); return; }
    setGs(prev => ({ ...prev, gold: prev.gold - cost, ships: prev.ships.map(s => s.id === cur.id ? { ...s, hull: 100 } : s) }));
    addLog(`🔧 선체 수리 완료 -${cost}금`);
  };

  const hireCrew  = (cid) => {
    const c = gs.availableCrew.find(x => x.id === cid); if (!c) return;
    if (gs.gold < c.hireCost) { addLog('❌ 금 부족!'); return; }
    setGs(prev => ({ ...prev, gold: prev.gold - c.hireCost, crew: [...prev.crew, c], availableCrew: prev.availableCrew.filter(x => x.id !== cid) }));
    addLog(`✅ ${c.name} 고용${c.label ? ` [${c.label}]` : ''}! -${c.hireCost}금`);
  };
  const assign    = (cid, sid) => {
    const s = gs.ships.find(x => x.id === sid); if (!s) return;
    if (gs.crew.filter(c => c.shipId === sid).length >= calcStats(s, gs.crew).maxCrew) { addLog('❌ 최대 승무원 초과!'); return; }
    setGs(prev => ({ ...prev, crew: prev.crew.map(x => x.id === cid ? { ...x, shipId: sid } : x) }));
  };
  const unassign  = (cid) => setGs(prev => ({ ...prev, crew: prev.crew.map(x => x.id === cid ? { ...x, shipId: null } : x) }));
  const dismiss   = (cid) => setGs(prev => ({ ...prev, crew: prev.crew.filter(x => x.id !== cid) }));
  const refreshCrew = () => {
    if (gs.gold < 500) { addLog('❌ 금 부족!'); return; }
    const region = portKey ? PORTS[portKey]?.region : null;
    const poolSize = portKey && MAJOR_PORTS.has(portKey) ? 6 : 4;
    setGs(prev => ({ ...prev, gold: prev.gold - 500, availableCrew: Array.from({ length: poolSize }, () => makeCrew(region)) }));
    addLog('🔄 승무원 새로고침 -500금');
  };

  const buySh = (tk) => {
    const t = SHIP_TYPES[tk];
    if (!t || !atPort || !(PORT_SHIPS[portKey] || []).includes(tk)) { addLog('❌ 정박한 항구의 조선소에서만 건조할 수 있습니다.'); return false; }
    if (gs.gold < t.cost) { addLog('❌ 금 부족!'); return; }
    const nid = Math.max(...gs.ships.map(s => s.id), 0) + 1;
    const ns = { id: nid, type: tk, name: `${t.name} ${nid}호`,
      x: portHarbor(portKey).x, y: portHarbor(portKey).y,
      targetX: null, targetY: null, destinationX: null, destinationY: null, route: null, routeIndex: 0, startX: null, startY: null,
      isMoving: false, booster: false, stormUntil: null,
      cargo: {}, fuel: 100, hull: 100, upgrades: { speed: 0, cargo: 0, crew: 0 }, morale: 100 };
    setGs(prev => ({ ...prev, gold: prev.gold - t.cost, ships: [...prev.ships, ns], taxLevel: prev.taxLevel + 1 }));
    setSelShip(nid); setShowBuy(false);
    addLog(`⚓ ${t.icon} ${ns.name} 건조! 세금 레벨 상승. -${t.cost}금`);
    return true;
  };
  const upgrade = (sid, key) => {
    const s = gs.ships.find(x => x.id === sid); if (!s) return;
    const lv = s.upgrades[key]; if (lv >= 5) { addLog('❌ 최대 레벨!'); return; }
    const cost = { speed: 2000, cargo: 1500, crew: 1000 }[key] * (lv + 1);
    if (gs.gold < cost) { addLog('❌ 금 부족!'); return; }
    setGs(prev => ({ ...prev, gold: prev.gold - cost, ships: prev.ships.map(s2 => s2.id === sid ? { ...s2, upgrades: { ...s2.upgrades, [key]: lv + 1 } } : s2) }));
    addLog(`🔧 ${{ speed:'돛', cargo:'화물칸', crew:'선원숙소' }[key]} Lv.${lv+1} -${cost}금`);
  };
  const buyInfo = (info) => {
    const hitCount = gs.predictions.filter(p => p.applied && p.hit).length;
    const networkLevel = Math.min(5, 1 + Math.floor(hitCount / 3));
    const cost = Math.max(1, Math.round(infoCurrentCost(info, gs.infoBuyCounts, gs.taxLevel) * (1 - (networkLevel - 1) * 0.05)));
    if (gs.gold < cost) { addLog(`❌ 금 부족! 필요: ${cost.toLocaleString()}금`); return; }
    const premKey = !info.repeat ? info.id : null;
    if (premKey && gs.purchasedInfo[premKey]) { addLog('❌ 이미 구매한 정보!'); return; }
    const portKeys = Object.keys(PORTS);
    const fromKey  = portKey || portKeys[Math.floor(Math.random() * portKeys.length)];
    const turnsUntil = info.id === 'rumor' ? 1 + Math.floor(Math.random() * 3)
                     : info.id === 'hint'   ? 1 + Math.floor(Math.random() * 2)
                     : 1;
    const scope = (gs.beginnerQuest?.step ?? 7) < 7 ? getBeginnerInfoScope({
      ports: PORTS,
      unlocked: key => getPortAccessState(key, gs.totalEarned).unlocked,
      resources: Object.keys(RESOURCES),
      tradeable: resource => (RESOURCE_TIER[resource] || 1) === 1 || (gs.totalEarned || 0) >= (TIER_GOLD_REQ[RESOURCE_TIER[resource]] || 0),
    }) : null;
    const pred = { ...makePrediction(info.id, info.tier, fromKey, PORTS[fromKey].name, info.accuracy, info.magMin, info.magMax, turnsUntil, scope), paidCost: cost };
    setGs(prev => ({
      ...updateBeginnerQuest(prev, { type: 'info' }), gold: prev.gold - cost,
      purchasedInfo: premKey ? { ...prev.purchasedInfo, [premKey]: true } : prev.purchasedInfo,
      predictions: [...prev.predictions, pred],
      infoBuyCounts: info.repeat ? { ...prev.infoBuyCounts, [info.id]: (prev.infoBuyCounts[info.id] || 0) + 1 } : prev.infoBuyCounts,
    }));
    addLog(`${info.tier==='premium'?'⭐':'💬'} [${pred.turnsUntil}턴 후] ${pred.resource} ${pred.targetPortName} ${pred.direction==='up'?'📈 상승':'📉 하락'} 예상 -${cost.toLocaleString()}금`);
  };
  const toggleBooster = useCallback((sid) => {
    const shipId = sid ?? cur?.id;
    setGs(prev => {
      const s = prev.ships.find(x => x.id === shipId); if (!s?.isMoving) return prev;
    if (!s.booster && (s.fuel ?? 100) < 20) { addLog('❌ 연료 부족! 순항 보조는 연료 20% 이상 필요.'); return prev; }
      const nb = !s.booster;
      addLog(nb ? '⚡ 순항 보조 가동. 연료 소모 +50%, 속도 +20%' : '⚡ 순항 보조 해제');
      return { ...prev, ships: prev.ships.map(x => x.id === shipId ? { ...x, booster: nb } : x) };
    });
  }, [cur, setGs, addLog]);
  // 퀘스트
  const acceptQuest = (qid) => {
    if (gs.activeQuests.length >= 3) { addLog('❌ 퀘스트 슬롯 가득! (최대 3개)'); return; }
    setGs(prev => {
      const q = prev.availableQuests.find(x => x.id === qid); if (!q) return prev;
      const remaining = prev.availableQuests.filter(x => x.id !== qid);
      return { ...prev,
        availableQuests: remaining.length > 0 ? remaining : generateQuests(),
        activeQuests: [...prev.activeQuests, q],
      };
    });
    addLog('📋 퀘스트 수주!');
  };
  const dismissQuest = (qid) => setGs(prev => ({ ...prev, activeQuests: prev.activeQuests.filter(q => q.id !== qid) }));

  const exemptTax = () => {
    if (gsRef.current.taxExemptNext) { addLog('🛡️ 이미 세금 면제가 예약되어 있습니다!'); return; }
    const cost = 2 + (gsRef.current.taxExemptCount || 0);
    if (gsRef.current.gems < cost) { addLog(`❌ 보석 부족! (💎${cost} 필요)`); return; }
    setGs(prev => ({ ...prev, gems: prev.gems - cost, taxExemptNext: true }));
    addLog(`🛡️ 다음 세금 1회 면제 예약! (💎${cost} 소비)`);
  };

  const RARITY_ORDER = ['common', 'uncommon', 'rare', 'legendary'];
  const UPGRADE_GEM_COST = { common: 1, uncommon: 2, rare: 3 };
  const upgradeCrew = (crewId) => {
    const c = gsRef.current.crew.find(x => x.id === crewId);
    if (!c) return;
    const idx = RARITY_ORDER.indexOf(c.rarity);
    if (idx < 0 || idx >= RARITY_ORDER.length - 1) { addLog('❌ 이미 최고 등급입니다!'); return; }
    const cost = UPGRADE_GEM_COST[c.rarity] || 1;
    if (gsRef.current.gems < cost) { addLog(`❌ 보석 부족! (💎${cost} 필요)`); return; }
    const nextRarity = RARITY_ORDER[idx + 1];
    const clamp = v => Math.min(100, v + 10);
    setGs(prev => ({
      ...prev, gems: prev.gems - cost,
      crew: prev.crew.map(x => x.id === crewId ? {
        ...x, rarity: nextRarity,
        navigation: clamp(x.navigation), trading: clamp(x.trading),
        stamina: clamp(x.stamina), repair: clamp(x.repair),
        morale: clamp(x.morale), combat: clamp(x.combat),
        fuelEff: clamp(x.fuelEff||0), hullEff: clamp(x.hullEff||0), logistics: clamp(x.logistics||0),
      } : x),
    }));
    addLog(`💎 ${c.name} 등급 업그레이드! ${c.rarity} → ${nextRarity} (+전 스탯 10)`);
  };

  const acceptDelivery = (delivId, dPortKey) => {
    const delivery = gsRef.current.portDeliveries?.[dPortKey]?.find(d => d.id === delivId);
    if (!delivery) return;
    const ship = gsRef.current.ships.find(s => s.id === selShip);
    if (!ship) return;
    const st = calcStats(ship, gsRef.current.crew);
    const used = Object.values(ship.cargo).reduce((a, n) => a + n, 0);
    if (used + delivery.qty > st.capacity) { addLog(`❌ 화물 공간 부족! (배달 화물 ${delivery.qty}개 필요)`); return; }
    setGs(prev => {
      const ship2 = prev.ships.find(s => s.id === selShip);
      if (!ship2) return prev;
      const newCargo = { ...ship2.cargo, [delivery.resource]: (ship2.cargo[delivery.resource] || 0) + delivery.qty };
      const newPortDel = { ...prev.portDeliveries };
      newPortDel[dPortKey] = (newPortDel[dPortKey] || []).filter(d => d.id !== delivId);
      return { ...prev,
        ships: prev.ships.map(s => s.id === selShip ? { ...s, cargo: newCargo } : s),
        portDeliveries: newPortDel,
        activeDeliveries: [...(prev.activeDeliveries || []), { ...delivery, progress: 0, completed: false }],
      };
    });
    addLog(`📦 배달 수락! ${delivery.npc}: ${RESOURCES[delivery.resource].icon} ${delivery.resource} ×${delivery.qty} → ${delivery.toPortName}`);
  };
  const claimEvent = useCallback((evtId) => {
    const evt = mapEvents.find(e => e.id === evtId); if (!evt || evt.claimed || evt.reward <= 0) return;
    setGs(prev => ({ ...prev, gold: prev.gold + evt.reward }));
    setMapEvents(prev => prev.map(e => e.id === evtId ? { ...e, claimed: true } : e));
    addLog(`${evt.icon} ${evt.label.replace('!', '')} — ${evt.reward.toLocaleString()}금 획득!`);
  }, [mapEvents, setGs, addLog]);

  // ── Demo auto-pilot ──
  useEffect(() => {
    if (!DEMO_MODE || !pricesReady) return;

    // 배별 항구 처리 완료 기록 (같은 항구에서 중복 처리 방지)
    const processedAt = new Map(); // shipId → portKey
    let buyShipCooldown = 0;
    let buyInfoCooldown = 0;
    let tickCount = 0;
    const TABS = ['cargo', 'info', 'crew', 'mission'];
    let tabIdx = 0;

    // ── 직접 판매 (setGs 기반, 모든 배 독립 처리)
    const demoSell = (shipId, cargo, portK) => {
      let earned = 0;
      Object.entries(cargo).forEach(([res, qty]) => {
        const base = prices[portK]?.[res] || 0;
        if (base > 0 && qty > 0) earned += Math.floor(base * qty * (1 - TRADE_FEE_PCT / 100));
      });
      if (earned <= 0) return;
      setGs(prev => ({
        ...prev, gold: prev.gold + earned,
        totalEarned: (prev.totalEarned || 0) + earned,
        ships: prev.ships.map(s => s.id === shipId ? { ...s, cargo: {} } : s),
      }));
      addLog(`💰 화물 판매 +${earned.toLocaleString()}금`);
    };

    // ── 직접 구매 (setGs 기반)
    const demoBuy = (shipId, portK, res, qty) => {
      const base = prices[portK]?.[res] || 0;
      if (!base || qty < 1) return;
      const cost = base * qty;
      setGs(prev => {
        if (prev.gold < cost) return prev;
        return {
          ...prev, gold: prev.gold - cost,
          ships: prev.ships.map(s => s.id === shipId
            ? { ...s, cargo: { ...s.cargo, [res]: (s.cargo[res] || 0) + qty } } : s),
        };
      });
      addLog(`✅ ${RESOURCES[res]?.icon || ''} ${res} ×${qty} 구매 -${cost.toLocaleString()}금`);
    };

    // ── 배 구입 (setGs 기반)
    const demoAddShip = (portK, shipType) => {
      const t = SHIP_TYPES[shipType];
      setGs(prev => {
        if (prev.gold < t.cost) return prev;
        const nid = Math.max(...prev.ships.map(s => s.id), 0) + 1;
        const ns = {
          id: nid, type: shipType, name: `${t.name} ${nid}호`,
          x: portHarbor(portK).x, y: portHarbor(portK).y,
          targetX: null, targetY: null, destinationX: null, destinationY: null,
          route: null, routeIndex: 0, startX: null, startY: null,
          isMoving: false, booster: false, stormUntil: null,
          cargo: {}, fuel: 100, hull: 100, upgrades: { speed: 0, cargo: 0, crew: 0 }, morale: 100,
        };
        // 새 배에 승무원 1명 자동 배치
        const poolCrew = prev.availableCrew[0];
        const newCrew = poolCrew
          ? { ...poolCrew, shipId: nid }
          : { ...makeCrew(), shipId: nid };
        addLog(`⚓ ${t.icon} ${ns.name} 건조! -${t.cost.toLocaleString()}금`);
        return {
          ...prev, gold: prev.gold - t.cost,
          ships: [...prev.ships, ns],
          crew: [...prev.crew, newCrew],
          availableCrew: poolCrew ? prev.availableCrew.slice(1) : prev.availableCrew,
          taxLevel: prev.taxLevel + 1,
        };
      });
    };

    // ── 선원 고용 (setGs 기반)
    const demoHireCrew = (shipId, portK) => {
      setGs(prev => {
        const ship = prev.ships.find(s => s.id === shipId);
        if (!ship) return prev;
        const stats = calcStats(ship, prev.crew);
        const assigned = prev.crew.filter(c => c.shipId === shipId).length;
        const slots = stats.maxCrew - assigned;
        if (slots <= 0) return prev;

        // 고용 가능한 풀에서 최대 slots명까지 고용
        const region = PORTS[portK]?.region || null;
        const toHire = Math.min(slots, Math.floor(slots / 2) + 1); // 빈 슬롯 절반+1 채움
        let newGold = prev.gold;
        const newCrew = [...prev.crew];
        let newPool = [...prev.availableCrew];
        let hired = 0;

        for (let i = 0; i < toHire; i++) {
          if (newPool.length === 0) {
            // 풀이 비면 새로 생성
            newPool = Array.from({ length: 4 }, () => makeCrew(region));
          }
          const c = newPool[0];
          if (newGold < c.hireCost) break;
          newGold -= c.hireCost;
          newCrew.push({ ...c, shipId });
          newPool = newPool.slice(1);
          hired++;
        }

        if (hired === 0) return prev;
        addLog(`👥 선원 ${hired}명 고용! -${(prev.gold - newGold).toLocaleString()}금`);
        return { ...prev, gold: newGold, crew: newCrew, availableCrew: newPool };
      });
    };

    // ── 정보 구매 (setGs 기반)
    const demoBuyInfo = (portK) => {
      const snap = gsRef.current;
      const infoIdx = snap.gold > 15000 && Math.random() < 0.4 ? 1 : 0; // hint or rumor
      const info = PORT_INFO[infoIdx];
      const cost = infoCurrentCost(info, snap.infoBuyCounts, snap.taxLevel);
      if (snap.gold < cost + 3000) return;
      const pred = { ...makePrediction(info.id, info.tier, portK, PORTS[portK].name, info.accuracy, info.magMin, info.magMax, 1 + Math.floor(Math.random() * 2)), paidCost: cost };
      setGs(prev => ({
        ...prev, gold: prev.gold - cost,
        predictions: [...prev.predictions, pred],
        infoBuyCounts: { ...prev.infoBuyCounts, [info.id]: (prev.infoBuyCounts[info.id] || 0) + 1 },
      }));
      addLog(`${info.tier === 'premium' ? '⭐' : '💬'} [${pred.turnsUntil}턴 후] ${pred.resource} ${pred.targetPortName} ${pred.direction === 'up' ? '📈 상승' : '📉 하락'} 예상 -${cost}금`);
    };

    // ── 최적 거래 탐색 (배별 독립)
    const findBestTrade = (snap, ship, portK) => {
      const stats = calcStats(ship, snap.crew);
      const used = Object.values(ship.cargo || {}).reduce((a, v) => a + v, 0);
      const available = Math.max(1, stats.capacity - used);
      const portCount = Math.max(1, snap.ships.filter(s => !s.isMoving).length);
      const spendable = Math.max(500, (snap.gold * 0.5) / portCount);
      const visited = (snap.visitedPorts || []).filter(k => k !== portK && prices[k]);
      if (!visited.length) return null;

      let best = null, bestProfit = 0;
      Object.keys(RESOURCES).forEach(res => {
        const buyBase = prices[portK]?.[res];
        if (!buyBase || buyBase <= 0) return;
        visited.forEach(destPk => {
          const sellBase = prices[destPk]?.[res];
          if (!sellBase || sellBase <= buyBase) return;
          const qty = Math.min(available, Math.max(1, Math.floor(spendable / buyBase)), 35);
          if (qty < 1) return;
          const profit = (sellBase * (1 - TRADE_FEE_PCT / 100) - buyBase) * qty;
          if (profit > bestProfit) { bestProfit = profit; best = { res, destPk, qty }; }
        });
      });
      return best;
    };

    const tick = () => {
      const snap = gsRef.current;
      tickCount++;
      buyShipCooldown = Math.max(0, buyShipCooldown - 1);
      buyInfoCooldown = Math.max(0, buyInfoCooldown - 1);

      // ── 정보 구매
      if (buyInfoCooldown === 0 && snap.gold > 5000) {
        const portShips = snap.ships.filter(s => !s.isMoving && portOf(s));
        if (portShips.length > 0) {
          const portK = portOf(portShips[0]);
          if (portK) {
            setTab('info');
            setTimeout(() => { demoBuyInfo(portK); setTab('cargo'); }, 500);
            buyInfoCooldown = 5 + Math.floor(Math.random() * 5);
          }
        }
      }

      // ── 배 구입
      if (buyShipCooldown === 0) {
        const portShips = snap.ships.filter(s => !s.isMoving && portOf(s));
        let shipType = null;
        if (snap.ships.length < 3 && snap.gold > 12000) shipType = 'sloop';
        else if (snap.ships.length < 4 && snap.gold > 25000) shipType = 'caravel';
        else if (snap.ships.length < 5 && snap.gold > 50000) shipType = 'brigantine';
        else if (snap.ships.length < 6 && snap.gold > 90000) shipType = 'merchant';

        if (shipType && portShips.length > 0) {
          const portK = portOf(portShips[0]);
          if (portK) {
            setShowBuy(true);
            setTimeout(() => { demoAddShip(portK, shipType); }, 700);
            setTimeout(() => setShowBuy(false), 2000);
            buyShipCooldown = 25;
          }
        }
      }

      // ── 정박 중인 배 처리 (각 배 독립)
      const portShips = snap.ships.filter(s => !s.isMoving && portOf(s));
      portShips.forEach((ship, idx) => {
        const portK = portOf(ship);
        if (!portK || !prices[portK]) return;
        if (processedAt.get(ship.id) === portK) return; // 이미 처리
        processedAt.set(ship.id, portK);

        const delay = idx * 3000; // 배 간 처리 시차 3초

        setTimeout(() => {
          const snap2 = gsRef.current;
          const shipNow = snap2.ships.find(s => s.id === ship.id);
          if (!shipNow || shipNow.isMoving) return;

          // 이 배를 선택해 카메라 포커스
          setSelShip(ship.id);
          setFollowShip(false);
          setShowMarket(true);

          // 화물 판매
          const cargo = shipNow.cargo || {};
          if (Object.values(cargo).some(v => v > 0)) demoSell(ship.id, cargo, portK);

          // 선원 고용 (승무원 탭 보여주면서)
          setTimeout(() => {
            setTab('crew');
            demoHireCrew(ship.id, portK);
          }, 600);

          // 거래 탐색 후 구매 + 출항
          setTimeout(() => {
            setTab('cargo');
            const snap3 = gsRef.current;
            const shipBuy = snap3.ships.find(s => s.id === ship.id);
            if (!shipBuy || shipBuy.isMoving) return;

            const trade = findBestTrade(snap3, shipBuy, portK);
            if (trade) demoBuy(ship.id, portK, trade.res, trade.qty);

            setTimeout(() => {
              setShowMarket(false);
              const snap4 = gsRef.current;
              const shipDepart = snap4.ships.find(s => s.id === ship.id);
              if (!shipDepart || shipDepart.isMoving) return;

              const destKey = trade?.destPk || (() => {
                const others = (snap4.visitedPorts || []).filter(k => k !== portK);
                return others.length ? others[Math.floor(Math.random() * others.length)] : null;
              })();

              if (destKey) {
                setSelShip(ship.id); // selShipRef 동기 업데이트 → chooseDestinationPort가 올바른 배 사용
                chooseDestinationPort(destKey);
                setFollowShip(true);
              }
            }, 1400);
          }, 2000);
        }, delay);
      });

      // ── 도착한 배의 processedAt 클리어 (다음 항구 처리 허용)
      snap.ships.forEach(s => {
        if (s.isMoving) processedAt.delete(s.id);
      });
    };

    // ── 1초 UI 인터벌: 탭 순환 + 카메라 로테이션
    let uiTick = 0;
    const uiId = setInterval(() => {
      uiTick++;
      const snap = gsRef.current;

      // 탭 순환 (3초마다 = 3틱)
      if (uiTick % 3 === 0) {
        tabIdx = (tabIdx + 1) % TABS.length;
        setTab(TABS[tabIdx]);
      }

      // 항해 중인 배 카메라 로테이션 (정박 중 배 없을 때만, 1초마다 교체)
      const portShipsUi = snap.ships.filter(s => !s.isMoving && portOf(s));
      if (portShipsUi.length === 0) {
        const sailing = snap.ships.filter(s => s.isMoving);
        if (sailing.length > 0) {
          const idx = uiTick % sailing.length;
          setSelShip(sailing[idx].id);
          setFollowShip(true);
        }
      }
    }, 1000);

    const id = setInterval(tick, 2000);
    return () => { clearInterval(id); clearInterval(uiId); };
  }, [pricesReady, prices, chooseDestinationPort, setFollowShip, setTab, setShowMarket, setShowBuy, setSelShip, addLog, setGs]);

  const portGuard   = (l) => <div className="text-center py-4 text-gray-500 text-sm">⚓ 항구에 정박해야<br/>{l}을 이용할 수 있습니다.</div>;
  const gaugeColor  = (v) => v > 60 ? 'bg-green-500' : v > 30 ? 'bg-yellow-500' : 'bg-red-500';
  const gaugeText   = (v) => v > 60 ? 'text-green-400' : v > 30 ? 'text-yellow-400' : 'text-red-400';
  const rarityColor = (r) => ({ legendary:'text-yellow-300', rare:'text-purple-400', uncommon:'text-blue-400' })[r] || 'text-gray-400';
  const getShipScreenPos = (ship) => {
    if (!mapRef.current) return null;
    const { x: vx, y: vy, zoom } = mapView;
    const rect = mapRef.current.getBoundingClientRect();
    return { sx: vx + (ship.x / 100) * rect.width * zoom, sy: vy + (ship.y / 100) * rect.height * zoom };
  };

  // ==================== UI ====================
  const completedQuests = gs.activeQuests.filter(q => q.completed).length;
  const predictionHits = gs.predictions.filter(p => p.applied && p.hit).length;
  const infoNetworkLevel = Math.min(5, 1 + Math.floor(predictionHits / 3));
  const infoNetworkDiscount = (infoNetworkLevel - 1) * 0.05;
  const arrivalInline = arrival && arrival.shipId === cur?.id && showMarket && atPort && arrival.portKey === portKey;
  const renderArrival = inline => {
    const ship = gs.ships.find(candidate => candidate.id === arrival?.shipId);
    if (!ship || ship.isMoving || portOf(ship) !== arrival.portKey) return null;
    const port = PORTS[arrival.portKey];
    return <HarborArrival paused={paused} inline={inline} region={port.region} shipType={ship.type} portName={port.name} shipName={ship.name} cargoCount={cargoN(ship)}
      illustration={<PortIcon portKey={arrival.portKey} region={port.region} className="arrival-port-art" />}
      onClose={() => setArrival(null)} onMarket={() => { setSelShip(ship.id); setShowInfo(false); setShowPortPrice(null); setShowMarket(true); }} />;
  };
  if (!saveDecided) return <main className="pioneer-lobby" aria-label="항해 기록 불러오는 중"><p role="status">항해 기록을 불러오고 있습니다.</p></main>;

  return (
    <div data-sprites-paused={paused} className="pioneer-game h-screen text-gold-light font-sans flex flex-col overflow-hidden" style={{ userSelect:'none' }}>
      <SpriteVisibility />
      {shipGalleryMode && <ShipGallery mode={shipGalleryMode} onMode={setShipGalleryMode} ships={gs.ships} types={SHIP_TYPES}
        saleTypes={atPort ? PORT_SHIPS[portKey] || [] : []} currentShip={cur} gold={gs.gold} portName={atPort ? PORTS[portKey].name : ''}
        renderShip={(type, className) => <ShipIcon type={type} className={className} />}
        renderGold={value => <CurrencyPill type="gold" value={value} compact />}
        onSelect={id => { setSelShip(id); setRouteMode(false); setShipGalleryMode(null); }}
        onBuy={type => { if (buySh(type)) { setShipGalleryMode(null); } }}
        onClose={() => setShipGalleryMode(null)} />}
      {arrival && !arrivalInline && !showInfo && !shipGalleryMode && renderArrival(false)}
      {/* 전체 승무원 모달 */}
      {showAllCrew && (
        <div className="fixed inset-0 bg-black bg-opacity-80 z-40 flex items-center justify-center p-4">
          <div className="bg-ocean-dark border-2 border-gold rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col">
            <div className="flex justify-between items-center p-4 border-b border-gold">
              <span className="text-lg font-bold text-gold">👥 전체 승무원 현황</span>
              <button onClick={() => setShowAllCrew(false)} className="text-gray-400 hover:text-gold text-xl">✕</button>
            </div>
            <div className="overflow-y-auto flex-1 p-3 space-y-3">
              {gs.ships.map(s => {
                const onBoard = gs.crew.filter(c => c.shipId === s.id);
                const st2 = calcStats(s, gs.crew);
                return (
                  <div key={s.id} className="bg-ocean-blue rounded-lg p-3">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-sm font-bold text-gold inline-flex items-center gap-1.5"><ShipIcon type={s.type} className="w-6 h-6" /> {s.name}</span>
                      <span className="text-xs text-gray-400">{onBoard.length}/{st2.maxCrew}명 | 수리력 {st2.totalRepair}</span>
                    </div>
                    {onBoard.length === 0 ? <div className="text-xs text-red-400">⚠️ 승무원 없음</div>
                      : <div className="grid grid-cols-2 gap-1">
                          {onBoard.map(c => (
                            <div key={c.id} className="bg-ocean-dark rounded px-2 py-1 text-xs flex justify-between items-center">
                              <div>
                                <CrewSprite row={c.name==='마르코'?0:1} paused={paused} label="선원 초상" className="crew-overview-portrait" /><span className={`font-bold ${rarityColor(c.rarity)}`}>{c.name}</span>
                                {c.label && <div className={`text-xs ${rarityColor(c.rarity)}`}>{c.label}</div>}
                                <div className="text-gray-400">항:{c.navigation} 상:{c.trading} 수:{c.repair}</div>
                              </div>
                              <button onClick={() => unassign(c.id)} className="text-red-400 text-xs ml-2">↩</button>
                            </div>
                          ))}
                        </div>}
                  </div>
                );
              })}
              {gs.crew.filter(c => !c.shipId).length > 0 && (
                <div className="bg-ocean-blue rounded-lg p-3">
                  <div className="text-sm font-bold text-yellow-400 mb-2">⚠️ 미배치 승무원</div>
                  <div className="grid grid-cols-2 gap-1">
                    {gs.crew.filter(c => !c.shipId).map(c => (
                      <div key={c.id} className="bg-ocean-dark rounded px-2 py-1 text-xs">
                        <CrewSprite row={c.name==='마르코'?0:1} paused={paused} label="선원 초상" className="crew-overview-portrait" /><span className={`font-bold ${rarityColor(c.rarity)}`}>{c.name}</span>
                        {c.label && <div className={rarityColor(c.rarity)}>{c.label}</div>}
                        <div className="text-gray-400">항:{c.navigation} 상:{c.trading} 수:{c.repair}</div>
                        <div className="flex gap-1 mt-1 flex-wrap">
                          {gs.ships.map(s => <button key={s.id} onClick={() => assign(c.id, s.id)} className="text-green-400 text-xs border border-green-800 rounded px-1 inline-flex items-center gap-1"><ShipIcon type={s.type} className="w-4 h-4" />탑승</button>)}
                          <button onClick={() => dismiss(c.id)} className="text-red-400 text-xs border border-red-900 rounded px-1">해고</button>
                        </div>
                        <div className="mt-2 rounded-lg border border-blue-700/60 bg-blue-950/40 px-3 py-2 text-xs text-blue-100">
                          {actionHint}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 세금 위기 팝업 */}
      {taxCrisisInfo && (
        <div className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4">
          <div className="bg-ocean-dark border-2 border-red-500 rounded-2xl w-full max-w-sm shadow-lg shadow-red-900/50">
            <div className="px-5 py-4 border-b border-red-700 flex items-center gap-2">
              <span className="text-2xl">🚨</span>
              <span className="text-lg font-bold text-red-400">세금 납부 불가!</span>
            </div>
            <div className="px-5 py-4 space-y-3">
              <p className="text-sm text-gray-300">
                세금 <span className="text-red-300 font-bold">{taxCrisisInfo.tax.toLocaleString()}금</span>을 낼 금화가 부족합니다.<br/>
                세무관이 조만간 화물을 압류할 수 있습니다!
              </p>
              {taxCrisisInfo.canExempt ? (
                <button
                  onClick={() => { exemptTax(); setTaxCrisisInfo(null); }}
                  className="w-full py-2.5 rounded-xl text-sm font-bold bg-blue-700 hover:bg-blue-500 text-white border border-blue-400">
                  🛡️ 💎{taxCrisisInfo.exemptCost}로 다음 세금 면제 예약
                </button>
              ) : (
                <div className="text-xs text-gray-500 text-center border border-gray-700 rounded-lg py-2">
                  보석도 부족합니다 (필요: 💎{taxCrisisInfo.exemptCost}). 빠르게 무역하세요!
                </div>
              )}
              <button
                onClick={() => setTaxCrisisInfo(null)}
                className="w-full py-2 rounded-xl text-sm text-gray-400 hover:text-gray-200 border border-gray-700">
                닫기 (위험 감수)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 일일 목표 모달 */}
      {showDailyGoals && (
        <div className="fixed inset-0 bg-black/80 z-40 flex items-center justify-center p-4" onClick={() => setShowDailyGoals(false)}>
          <div className="bg-ocean-dark border-2 border-yellow-500 rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex justify-between items-center px-5 py-4 border-b border-yellow-600">
              <div>
                <span className="text-lg font-bold text-yellow-400">🌅 일일 목표</span>
                <span className="text-xs text-gray-400 ml-3">리셋까지: {dailyCountdown}</span>
              </div>
              <button onClick={() => setShowDailyGoals(false)} className="text-gray-400 hover:text-gold text-xl">✕</button>
            </div>
            <div className="overflow-y-auto flex-1 p-4 space-y-3">
              {dailyGoals.map(g => {
                const pct = Math.min(100, (g.progress / g.target) * 100);
                const progressText = g.type === 'dg_gold'
                  ? `${Math.floor(g.progress).toLocaleString()} / ${g.target.toLocaleString()}금`
                  : `${g.progress} / ${g.target}`;
                return (
                  <div key={g.id} className={`rounded-xl p-4 border ${g.completed ? 'border-green-500 bg-green-950' : 'border-gray-600 bg-ocean-blue'}`}>
                    <div className="flex justify-between items-start mb-2">
                      <span className={`font-bold text-sm ${g.completed ? 'text-green-400' : 'text-yellow-300'}`}>{g.completed ? '✅ ' : ''}{g.title}</span>
                      <span className="text-xs text-yellow-200 whitespace-nowrap ml-2">+{g.rewardGold.toLocaleString()}금{g.rewardGems ? ` +${g.rewardGems}💎` : ''}</span>
                    </div>
                    <div className="text-xs text-gray-400 mb-3">{g.desc}</div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 bg-ocean-dark rounded-full h-2">
                        <div className={`${g.completed ? 'bg-green-400' : 'bg-yellow-400'} rounded-full h-2 transition-all`} style={{width:`${pct}%`}}/>
                      </div>
                      <span className="text-xs text-yellow-300 whitespace-nowrap font-bold">{progressText}</span>
                    </div>
                    {g.completed && <div className="text-xs text-green-400 mt-2 font-bold">🎉 완료! 보상이 자동 지급되었습니다.</div>}
                  </div>
                );
              })}
            </div>
            <div className="px-4 py-3 border-t border-yellow-600/40 text-xs text-gray-500 text-center">
              매일 자정에 새로운 목표가 생성됩니다
            </div>
          </div>
        </div>
      )}

      {/* 퀘스트 모달 */}
      {showQuests && (
        <div className="fixed inset-0 bg-black bg-opacity-80 z-40 flex items-center justify-center p-4">
          <div className="bg-ocean-dark border-2 border-gold rounded-xl w-full max-w-xl max-h-[85vh] flex flex-col">
            <div className="flex justify-between items-center p-4 border-b border-gold">
              <span className="text-lg font-bold text-gold">📋 퀘스트 수주소</span>
              <button onClick={() => setShowQuests(false)} className="text-gray-400 hover:text-gold text-xl">✕</button>
            </div>
            <div className="overflow-y-auto flex-1 p-3">
              {/* 수주 가능 */}
              <div className="text-xs font-bold text-gold mb-2 flex items-center gap-2">
                <span>수주 가능 <span className="text-gray-400 font-normal">(대형 시장 사건마다 순환)</span></span>
              </div>
              {!pricesReady
                ? <div className="text-xs text-gray-400 text-center py-4 flex items-center justify-center gap-2"><span className="animate-spin inline-block">⏳</span> 정보를 가져오는 중...</div>
                : gs.availableQuests.length === 0
                ? <div className="text-center py-6 px-3">
                    <div className="text-2xl mb-2">📋</div>
                    <div className="text-xs text-gray-400 leading-relaxed">현재 사용 가능한 퀘스트가 없습니다.<br/>항구에 정박하면 새 퀘스트를 얻을 수 있습니다.</div>
                  </div>
                : gs.availableQuests.map(q => (
                  <div key={q.id} className="bg-ocean-blue rounded-lg p-3 mb-2 border border-gray-700">
                    <div className="flex justify-between items-start mb-1">
                      <span className="font-bold text-gold text-sm">{q.title}</span>
                      <span className="text-yellow-300 text-xs whitespace-nowrap ml-2">+{q.rewardGold.toLocaleString()}금{q.rewardGems ? ` +${q.rewardGems}💎` : ''}</span>
                    </div>
                    <div className="text-xs text-gray-400 mb-2">{q.desc}</div>
                    <button onClick={() => acceptQuest(q.id)}
                      disabled={gs.activeQuests.length >= 3}
                      className="px-3 py-1 rounded text-xs font-bold bg-gold text-ocean-dark hover:bg-yellow-300 disabled:bg-gray-700 disabled:text-gray-500 disabled:cursor-not-allowed">
                      {gs.activeQuests.length >= 3 ? '슬롯 가득 (최대 3개)' : '수주'}
                    </button>
                  </div>
                ))}

              {/* 진행 중 */}
              {gs.activeQuests.length > 0 && (
                <>
                  <div className="text-xs font-bold text-gold mb-2 mt-4">진행 중 ({gs.activeQuests.length}/3)</div>
                  {gs.activeQuests.map(q => (
                    <div key={q.id} className={`rounded-lg p-3 mb-2 border ${q.completed ? 'border-green-500 bg-green-950' : 'border-gray-600 bg-ocean-blue'}`}>
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-bold text-gold text-sm">{q.title}</span>
                        <span className="text-yellow-300 text-xs whitespace-nowrap ml-2">+{q.rewardGold.toLocaleString()}금{q.rewardGems ? ` +${q.rewardGems}💎` : ''}</span>
                      </div>
                      {(q.type==='deliver'||q.type==='dg_deliver') && q.targetPortName && (
                        <div className="flex items-center gap-1 mb-1">
                          <span className="text-xs bg-blue-900 border border-blue-600 text-blue-300 px-1.5 py-0.5 rounded font-bold">📍 목적지: {q.targetPortName}</span>
                          <span className="text-xs text-gray-600">| {q.resource} {q.progress}/{q.target}개</span>
                        </div>
                      )}
                      <div className="text-xs text-gray-400 mb-2">{q.desc}</div>
                      <div className="flex items-center gap-2 mb-2">
                        <div className="flex-1 bg-ocean-dark rounded-full h-1.5">
                          <div className={`${q.completed ? 'bg-green-400' : 'bg-gold'} rounded-full h-1.5 transition-all`} style={{width:`${Math.min(100,(q.progress/q.target)*100)}%`}}/>
                        </div>
                        <span className="text-xs text-gold whitespace-nowrap">
                          {q.type === 'trade' ? `${Math.floor(q.progress).toLocaleString()}/${q.target.toLocaleString()}금` : `${q.progress}/${q.target}`}
                        </span>
                      </div>
                      {q.completed
                        ? <button onClick={() => dismissQuest(q.id)} className="w-full py-1 rounded text-xs font-bold bg-green-700 hover:bg-green-500 text-white border border-green-400">✅ 완료! (보상 자동 지급됨) — 닫기</button>
                        : <button onClick={() => dismissQuest(q.id)} className="text-xs text-gray-500 hover:text-red-400">포기</button>}
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 항구 시세 패널 — 좌: 상품 목록 / 우: 선택 상품 대형 차트 */}
      {showPortPrice && prices[showPortPrice] && (() => {
        const port = PORTS[showPortPrice];
        const rs = REGION_STYLE[port.region];
        const allRes = Object.entries(RESOURCES).map(([res, { icon }]) => {
          const hist = priceHistory[showPortPrice]?.[res] || [];
          const cur2 = hist[hist.length - 1] ?? prices[showPortPrice][res];
          const prev2 = hist[hist.length - 2] ?? cur2;
          const delta = cur2 - prev2;
          const pct = prev2 > 0 ? (delta / prev2 * 100) : 0;
          return { res, icon, hist, cur2, prev2, delta, pct,
            minH: Math.min(...(hist.length ? hist : [cur2])),
            maxH: Math.max(...(hist.length ? hist : [cur2])) };
        });
        const risers  = allRes.filter(r => r.delta > 0).length;
        const fallers = allRes.filter(r => r.delta < 0).length;
        const selRes  = selectedPortRes ?? allRes[0]?.res;
        const detail  = allRes.find(r => r.res === selRes) ?? allRes[0];
        const portAccess = getPortAccessState(showPortPrice, gs.totalEarned);
        const visitedPort = (gs.visitedPorts || getInitialVisitedPorts()).includes(showPortPrice);
        const routeCandidate = routeMode && cur;
        const routeAccess = portAccess;
        const routeCrewCount = cur ? gs.crew.filter(c => c.shipId === cur.id).length : 0;
        const routeSamePort = cur ? Math.hypot(cur.x - port.x, cur.y - port.y) < 1 : false;
        const canConfirmRoute = !!routeCandidate && routeAccess.unlocked && routeCrewCount > 0 && !routeSamePort;
        const routePreview = cur && st ? getVoyagePreview({
          cargo: cur.cargo, currentPrices: prices[portKey] || {}, destinationPrices: prices[showPortPrice],
          feeRate: getFeeRate(st.tradePct),
          route: createDepartureState(cur, portWithHarbor(showPortPrice), portKey ? portWithHarbor(portKey) : null).route,
          speed: st.speed * st.weather.speedMult, fuel: cur.fuel, hull: cur.hull,
        }) : null;

        const renderChart = (d, W, H) => {
          if (!d) return null;
          const { hist, cur2, delta, minH, maxH } = d;
          const isUp = delta > 0, isDown = delta < 0;
          const lineColor = isUp ? '#22c55e' : isDown ? '#ef4444' : '#64748b';
          const glowColor = isUp ? '#22c55e33' : isDown ? '#ef444433' : '#64748b22';
          const range = (maxH - minH) || 1;
          const pts = hist.length > 1 ? hist : [cur2, cur2];
          const toY = v => H - ((v - minH) / range) * (H - 6) - 3;
          return (
            <PriceChartCanvas
              values={pts}
              min={minH}
              max={maxH}
              lineColor={lineColor}
              fillColor={lineColor}
              glowColor={glowColor}
              width={W}
              height={H}
            />
          );
        };

        return (
          <HarborDialog label={`${port.name} 시세와 항로`} onClose={() => { setShowPortPrice(null); setSelectedPortRes(null); }} className="flex items-center justify-center" onPointerDown={e => e.stopPropagation()}>
            <div
              className="w-[1040px] max-w-[calc(100vw_-_2rem)] max-h-[90vh] game-modal-frame harbor-refined harbor-price-panel flex flex-col shadow-2xl overflow-hidden border"
              onClick={e => e.stopPropagation()}>

              {/* ── 헤더 ── */}
              <div className="port-price-header harbor-price-header flex-shrink-0">
                <HarborScene region={port.region} />
                <div className="harbor-heading">
                  <h2 className="harbor-heading-title">{port.country} {port.name}</h2>
                  <span className="harbor-heading-region">{rs.label} 항로</span>
                  <div className="harbor-status-list">
                    <span className="harbor-status is-open">거래소 개장</span>
                    {!portAccess.unlocked && <span className="harbor-status is-locked">항로 잠김</span>}
                    {portAccess.unlocked && !visitedPort && <span className="harbor-status is-new">미방문</span>}
                    {routeCandidate && <span className="harbor-status is-candidate">목적지 후보</span>}
                  </div>
                  <div className="harbor-summary">
                    <span>상품 {allRes.length}종</span>
                    <span className="is-up">▲ {risers}종 상승</span>
                    <span className="is-down">▼ {fallers}종 하락</span>
                    <span>{allRes.length - risers - fallers}종 보합</span>
                    {!portAccess.unlocked && <span className="is-unlock">해금: {portAccess.label}</span>}
                  </div>
                </div>
                <button onClick={() => { setShowPortPrice(null); setSelectedPortRes(null); }}
                  aria-label="시세창 닫기" title="시세창 닫기"
                  className="harbor-close flex items-center justify-center transition-colors">✕</button>
              </div>

              <BeginnerQuestHint progress={gs.beginnerQuest} steps={[1, 2, 6]} />
              {/* ── 본문: 좌측 목록 + 우측 차트 ── */}
              <div className="port-price-body flex flex-1 min-h-0">
                {/* 좌: 상품 목록 */}
                <div className="harbor-res-list w-44 flex-shrink-0 overflow-y-auto">
                  {allRes.map(({ res, icon, cur2, delta, pct }) => {
                    const isUp = delta > 0, isDown = delta < 0;
                    const isSel = res === selRes;
                    return (
                      <button key={res}
                        onClick={() => setSelectedPortRes(res)}
                        aria-pressed={isSel}
                        className={`harbor-res-item w-full flex items-center gap-2 px-3 py-2.5 text-left transition-colors ${isSel ? 'is-selected' : ''}`}>
                        <ResourceIcon res={res} className="w-8 h-8" />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-white truncate">{res}</div>
                          <div className="text-xs text-slate-400">{cur2.toLocaleString()}</div>
                        </div>
                        <div className={`text-xs font-bold shrink-0 ${isUp ? 'text-emerald-400' : isDown ? 'text-red-400' : 'text-slate-500'}`}>
                          {isUp ? '▲' : isDown ? '▼' : '─'}{Math.abs(pct).toFixed(1)}%
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* 우: 선택 상품 상세 */}
                <div className="flex-1 flex flex-col p-5 gap-4 overflow-y-auto">
                  {detail ? (() => {
                    const { res, icon, cur2, delta, pct, minH, maxH } = detail;
                    const isUp = delta > 0, isDown = delta < 0;
                    return (
                      <>
                        {/* 상품명 + 현재가 */}
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-2">
                            <ResourceIcon res={res} className="w-12 h-12" />
                            <div>
                              <div className="text-lg font-bold text-white">{res}</div>
                              <div className="text-xs text-slate-500">{port.name} 현재 시세</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-3xl font-bold text-white">{cur2.toLocaleString()}</div>
                            <div className={`text-sm font-bold ${isUp ? 'text-emerald-400' : isDown ? 'text-red-400' : 'text-slate-500'}`}>
                              {isUp ? '▲ +' : isDown ? '▼ ' : ''}{delta} ({isUp ? '+' : ''}{pct.toFixed(1)}%)
                            </div>
                          </div>
                        </div>

                        {routeCandidate && (
                          <div className="route-sale-panel harbor-route-panel px-4 py-3 flex flex-wrap items-center gap-3">
                            <div className="flex-1 min-w-0 basis-full">
                              <div className="text-sm font-bold text-gold">목적지 확인</div>
                              <div className="text-xs text-slate-400 mt-0.5">
                                {cur.name} → {port.country} {port.name}
                                {!routeAccess.unlocked && ` · ${routeAccess.label}`}
                                {routeCrewCount < 1 && ' · 승무원 필요'}
                                {routeSamePort && ' · 현재 위치'}
                              </div>
                              {routePreview && <div className="route-sale-preview mt-2 space-y-1 text-xs" aria-label="항로 판매 비교">
                                <p>예상 판매 수령액 <strong>{routePreview.proceeds.toLocaleString()}금</strong> · 수수료 {getFeeRate()}% 포함</p>
                                {atPort && <p>현재 항구 판매 대비 <strong>{routePreview.saleDifference >= 0 ? '+' : ''}{routePreview.saleDifference.toLocaleString()}금</strong> · 매입 원가를 뺀 순이익은 아닙니다.</p>}
                                <p>예상 항해 {routePreview.seconds == null ? '확인 필요' : `${Math.floor(routePreview.seconds / 60)}분 ${routePreview.seconds % 60}초`} · 날씨 {st.weather.name}</p>
                                <p className="text-amber-200">항해 위험: {routePreview.warnings.join(' ') || '현재 연료·내구도 양호. 항해 중 날씨·해적·시세가 달라질 수 있습니다.'}</p>
                                <p className="text-gray-300">항해사 · {routePreview.saleDifference > 0 ? '지금보다 더 받을 수 있겠군요. 항해 시간과 위험도 함께 살펴보세요.' : '다른 항구 가격도 비교해 볼까요? 출항은 선장님 선택이에요.'}</p>
                                {gs.beginnerQuest?.step === 1 && <button className="beginner-port-link px-2 py-1" onClick={() => setGs(prev => updateBeginnerQuest(prev, { type: 'inspect' }))}>판매 금액·항로 비교 확인</button>}
                              </div>}
                            </div>
                            <button
                              data-guide-target="confirm-route" onClick={() => chooseDestinationPort(showPortPrice)}
                              disabled={!canConfirmRoute}
                              className={`h-11 px-5 game-button-gold-frame rounded-lg font-black text-sm bg-gold text-ocean-dark hover:bg-yellow-300 disabled:bg-slate-800 disabled:text-slate-500 disabled:border-slate-700 border border-yellow-300 inline-flex items-center gap-2 ${tutorialPhase === 'confirm' ? 'animate-pulse ring-2 ring-yellow-100' : ''}`}>
                              <UiIcon name="compass" className="w-5 h-5" /> 목적지 확정
                            </button>
                          </div>
                        )}

                        {/* 대형 차트 */}
                        <div className="harbor-chart-frame w-full overflow-hidden">
                          {renderChart(detail, 500, 160)}
                        </div>
                        {detail.hist.length < 2 && (
                          <div className="text-xs text-slate-400" style={{ fontSize: 12 }}>시세 기록 수집 중 · 현재가 기준</div>
                        )}

                        {/* 고/저/변동 */}
                        <div className="grid grid-cols-3 gap-3">
                          {[
                            { label:'최고가', val: maxH.toLocaleString(), color:'text-emerald-400' },
                            { label:'최저가', val: minH.toLocaleString(), color:'text-red-400' },
                            { label:'변동폭', val: (maxH - minH).toLocaleString(), color:'text-slate-300' },
                          ].map(({ label, val, color }) => (
                            <div key={label} className="harbor-ledger-cell px-3 py-2.5 text-center">
                              <div className="text-xs text-slate-500 mb-1">{label}</div>
                              <div className={`text-base font-bold ${color}`}>{val}</div>
                            </div>
                          ))}
                        </div>

                        {/* 거래 안내 */}
                        <div className="harbor-ledger-cell px-4 py-3 flex flex-wrap gap-2 items-center justify-between">
                          <span className="text-xs text-slate-400">판매 수수료 {TRADE_FEE_PCT}% · 구매 수수료 없음</span>
                          <div className="flex gap-4 text-sm font-bold">
                            <span className="text-yellow-400">매입 {getBuyTotal(cur2, 1).toLocaleString()}</span>
                            <span className="text-emerald-400">판매 {getSellTotal(cur2, 1, TRADE_FEE_PCT).toLocaleString()}</span>
                          </div>
                        </div>
                      </>
                    );
                  })() : (
                    <div className="flex-1 flex items-center justify-center text-slate-600 text-sm">좌측에서 상품을 선택하세요</div>
                  )}
                </div>
              </div>
            </div>
          </HarborDialog>
        );
      })()}

      {/* 시장 팝업 — 매입+판매 통합 (루트 레벨, 맵 이벤트 간섭 없음) */}
      {atPort && showMarket && cur && prices[portKey] && (() => {
        const port = PORTS[portKey];
        const rs = REGION_STYLE[port.region];
        const nativeRes = REGION_NATIVE_RES[port.region];
        const feeR = getFeeRate(st?.tradePct);
        const spaceLeft = (st?.capacity || 0) - cargoN(cur);
        const resources = Object.entries(RESOURCES).map(([res, { icon }]) => {
          const tier = RESOURCE_TIER[res] || 1;
          const unlocked = res === nativeRes || tier === 1 || (gs.totalEarned || 0) >= (TIER_GOLD_REQ[tier] || 0);
          const hist = priceHistory[portKey]?.[res] || [];
          const curPrice = hist[hist.length - 1] ?? prices[portKey]?.[res] ?? 0;
          const prevPrice = hist[hist.length - 2] ?? curPrice;
          const delta = curPrice - prevPrice;
          const pct = prevPrice > 0 ? (delta / prevPrice) * 100 : 0;
          const buyP = getBuyTotal(getBuy(res), 1);
          const sellP = getSellTotal(getSell(res), 1, feeR);
          const owned = cur.cargo[res] || 0;
          const canBuy = unlocked && spaceLeft > 0 && gs.gold >= buyP;
          const canSell = owned > 0;
          return { res, icon, tier, unlocked, hist, curPrice, prevPrice, delta, pct, buyP, sellP, owned,
            canBuy, canSell, tradeable: canBuy || canSell,
            minH: Math.min(...(hist.length ? hist : [curPrice])),
            maxH: Math.max(...(hist.length ? hist : [curPrice])) };
        });
        const sortedResources = [...resources].sort((a, b) => Number(b.tradeable) - Number(a.tradeable));
        const firstUnlocked = resources.find(r => r.unlocked)?.res || resources[0]?.res;
        const selRes = resources.some(r => r.res === selectedPortRes && r.unlocked) ? selectedPortRes : firstUnlocked;
        const detail = resources.find(r => r.res === selRes) || resources[0];
        const maxBuyQty = detail ? Math.max(0, Math.min(spaceLeft, Math.floor(gs.gold / detail.buyP))) : 0;
        const maxSellQty = detail?.owned || 0;
        const buyQty = clampTradeQuantity(tradeQty, maxBuyQty);
        const sellQty = clampTradeQuantity(tradeQty, maxSellQty);
        const livePrice = detail ? prices[portKey]?.[detail.res] : null;
        const buyImpact = detail ? applyPlayerTradeImpact(prices, portKey, detail.res, buyQty, 'buy')[portKey]?.[detail.res] : null;
        const sellImpact = detail ? applyPlayerTradeImpact(prices, portKey, detail.res, sellQty, 'sell')[portKey]?.[detail.res] : null;
        const buyPreview = detail ? getTradePreview({ mode: 'buy', unitPrice: detail.buyP, quantity: buyQty, gold: gs.gold, cargo: cargoN(cur), capacity: st?.capacity || 0 }) : null;
        const sellPreview = detail ? getTradePreview({ mode: 'sell', unitPrice: detail.sellP, quantity: sellQty, gold: gs.gold, cargo: cargoN(cur), capacity: st?.capacity || 0 }) : null;
        const actionHint = detail?.owned > 0 && detail.delta >= 0
          ? '보유 중이고 가격이 버티고 있어 판매 후보입니다.'
          : detail?.delta < 0 && maxBuyQty > 0
            ? '가격이 내려가 매입을 검토하기 좋은 구간입니다.'
            : maxBuyQty > 0
              ? '화물 여유가 있으면 소량 매입해 다음 항구를 노려볼 수 있습니다.'
              : '화물칸이나 금화를 확보한 뒤 거래할 수 있습니다.';
        const bestSell = resources.filter(r => r.owned > 0).sort((a, b) => b.sellP - a.sellP)[0];
        const risers = resources.filter(r => r.delta > 0).length;
        const fallers = resources.filter(r => r.delta < 0).length;
        const renderMarketChart = (d, W, H) => {
          if (!d) return null;
          const isUp = d.delta > 0, isDown = d.delta < 0;
          const lineColor = isUp ? '#22c55e' : isDown ? '#ef4444' : '#64748b';
          const range = (d.maxH - d.minH) || 1;
          const pts = d.hist.length > 1 ? d.hist : [d.curPrice, d.curPrice];
          const toY = v => H - ((v - d.minH) / range) * (H - 8) - 4;
          return (
            <PriceChartCanvas
              values={pts}
              min={d.minH}
              max={d.maxH}
              lineColor={lineColor}
              fillColor={isUp ? 'rgba(34,197,94,0.18)' : isDown ? 'rgba(239,68,68,0.16)' : 'rgba(100,116,139,0.10)'}
              glowColor="rgba(100,116,139,0)"
              width={W}
              height={H}
              showDot={false}
            />
          );
        };
        return (
          <HarborDialog key="market-modal" label={`${port.name} 거래소`} onClose={() => setShowMarket(false)} className="flex items-center justify-center p-4">
            <div className="w-[1120px] max-w-[calc(100vw_-_2rem)] max-h-[92vh] game-modal-frame market-command-panel bg-ocean-dark border border-gold rounded-xl shadow-2xl flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
              <div className="market-art-header flex items-center justify-between gap-3 px-4 py-3 border-b border-gold/25 flex-shrink-0">
                <HarborScene region={port.region} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <h2 className="market-heading-title text-lg font-bold text-gold"><UiIcon name="market-stall" className="w-6 h-6" /> {port.country} {port.name} 거래소</h2>
                    <span className="market-region-badge text-xs px-2 py-1 rounded-full font-bold" style={{background:rs.color+'22', color:rs.color, border:`1px solid ${rs.color}55`}}><PaintedIcon index={PAINTED_PORT_INDEX[port.region]} alt={rs.label} className="w-6 h-6" /> {rs.label}</span>
                  </div>
                  <div className="text-xs text-gray-400 mt-0.5">
                    보유 {gs.gold.toLocaleString()}금 · 화물 {cargoN(cur)}/{st?.capacity} · 상승 {risers}종 · 하락 {fallers}종
                  </div>
                </div>
                <button onClick={() => setShowMarket(false)} aria-label="거래소 닫기" title="거래소 닫기" className="market-close w-10 h-10 flex-shrink-0 rounded-full text-gray-400 hover:text-white hover:bg-white/10 text-xl">✕</button>
              </div>

              {arrivalInline && renderArrival(true)}<BeginnerQuestHint progress={gs.beginnerQuest} context="market" steps={[3, 4, 5]} />
              <div className="market-summary-strip">
                <div className="market-summary-chip"><span>보유 금화</span><b>{gs.gold.toLocaleString()}금</b></div>
                <div className="market-summary-chip"><span>화물칸</span><b>{cargoN(cur)}/{st?.capacity}</b></div>
                <div className="market-summary-chip"><span>상승 / 하락</span><b className="text-green-300">{risers} / <span className="text-red-300">{fallers}</span></b></div>
                <div className="market-summary-chip"><span>판매 수수료</span><b>{feeR}%</b></div>
              </div>

              {bestSell && (
                <button onClick={() => setSelectedPortRes(bestSell.res)}
                  className="mx-4 mt-3 px-3 py-2 rounded-lg border border-green-700/55 bg-green-950/40 text-left text-xs flex items-center gap-2">
                  <span className="text-gray-400">추천 판매</span>
                  <ResourceIcon res={bestSell.res} className="w-7 h-7" />
                  <span className="font-bold text-white">{bestSell.res}</span>
                  <span className="text-green-400 font-bold ml-auto">{bestSell.sellP.toLocaleString()}금/개 × {bestSell.owned}</span>
                </button>
              )}

              <div className="market-command-body flex flex-row-reverse flex-1 min-h-0 p-4 gap-4 overflow-hidden">
                <div className="market-resource-list w-72 max-w-[34vw] min-w-[240px] flex-shrink-0 rounded-lg overflow-hidden border border-gold/20 bg-slate-950/60 shadow-inner">
                  <div className="px-3 py-2 text-xs font-bold text-gold border-b border-gold/20 bg-ocean-blue/45 flex items-center justify-between">
                    <span>물품 목록</span>
                    <span className="text-[10px] text-emerald-200">거래 가능 우선</span>
                  </div>
                  <div className="overflow-y-auto max-h-[54vh]">
                    {sortedResources.map(item => {
                      const isSel = item.res === detail?.res;
                      const trend = item.delta > 0 ? '▲' : item.delta < 0 ? '▼' : '━';
                      if (!item.unlocked) {
                        return (
                          <div key={item.res} className="px-3 py-2.5 border-b border-white/5 opacity-45 flex items-center gap-2">
                            <span className="icon-chip w-8 h-8 rounded bg-slate-900/80"><ResourceIcon res={item.res} className="w-6 h-6" /></span>
                            <div className="flex-1 min-w-0">
                              <div className="text-xs font-bold truncate">{item.res}</div>
                              <div className="text-[11px] text-gray-500">누적 {TIER_LABEL[item.tier]} 해금</div>
                            </div>
                            <span className="text-gray-500">🔒</span>
                          </div>
                        );
                      }
                      return (
                        <button key={item.res} onClick={() => setSelectedPortRes(item.res)}
                          className={`w-full px-3 py-2.5 border-b text-left flex items-center gap-2 transition-colors ${isSel?'bg-gold text-ocean-dark border-gold shadow-[inset_0_0_0_1px_rgba(255,255,255,.35)]':item.canSell?'bg-emerald-950/55 border-emerald-700/70 text-emerald-50 hover:bg-emerald-900/65':item.canBuy?'bg-yellow-950/45 border-yellow-700/60 text-yellow-50 hover:bg-yellow-900/55':'border-white/10 bg-slate-900/40 hover:bg-ocean-blue/70 text-gray-200'}`}>
                          <span className={`icon-chip w-9 h-9 rounded-lg ${isSel?'bg-ocean-dark/15':'bg-black/35 ring-1 ring-white/10'}`}><ResourceIcon res={item.res} className="w-7 h-7" /></span>
                          <div className="flex-1 min-w-0">
                            <div className="text-xs font-bold truncate">{item.res}{item.res === nativeRes && <span className="ml-1 text-[10px] text-emerald-400">지역</span>}</div>
                            <div className={`text-[11px] ${isSel?'text-ocean-dark/70':'text-gray-300'}`}>보유 {item.owned} · 매입 {item.buyP.toLocaleString()}금 · 판매 {item.sellP.toLocaleString()}금</div>
                            <div className="mt-1 flex gap-1">
                              {item.canSell && <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold ${isSel?'bg-emerald-900/20 text-emerald-900':'bg-emerald-800/80 text-emerald-50'}`}>판매 가능</span>}
                              {item.canBuy && <span className={`inline-flex rounded px-1.5 py-0.5 text-[10px] font-bold ${isSel?'bg-yellow-900/20 text-yellow-900':'bg-yellow-700/80 text-yellow-50'}`}>구매 가능</span>}
                            </div>
                          </div>
                          <div className={`text-xs font-bold ${item.delta > 0 ? (isSel?'text-green-900':'text-green-400') : item.delta < 0 ? 'text-red-400' : (isSel?'text-ocean-dark/70':'text-gray-500')}`}>
                            {trend} {Math.abs(item.pct).toFixed(1)}%
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-2 overflow-y-auto">
                  {detail && (
                    <>
                      <div className="rounded-lg border border-gold/15 bg-black/20 p-3">
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-3">
                            <span className="icon-chip w-14 h-14 rounded-xl bg-slate-950/70 border border-gold/15"><ResourceIcon res={detail.res} className="w-11 h-11" /></span>
                            <div>
                              <div className="text-xl font-bold text-white">{detail.res}</div>
                              <div className="text-xs text-gray-400">{port.name} 현재 시세</div>
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-3xl font-bold text-white">{detail.curPrice.toLocaleString()}</div>
                            <div className={`text-sm font-bold ${detail.delta > 0 ? 'text-green-400' : detail.delta < 0 ? 'text-red-400' : 'text-gray-500'}`}>
                              {detail.delta > 0 ? '+' : ''}{detail.delta} ({detail.delta > 0 ? '+' : ''}{detail.pct.toFixed(1)}%)
                            </div>
                          </div>
                        </div>
                        <div className="h-16 rounded-lg overflow-hidden bg-slate-950 border border-slate-700">
                          {renderMarketChart(detail, 520, 64)}
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-2 text-center">
                          <div className="rounded bg-ocean-blue/50 px-3 py-2"><div className="text-[11px] text-gray-400">최고가</div><div className="text-sm font-bold text-green-300">{detail.maxH.toLocaleString()}</div></div>
                          <div className="rounded bg-ocean-blue/50 px-3 py-2"><div className="text-[11px] text-gray-400">최저가</div><div className="text-sm font-bold text-red-300">{detail.minH.toLocaleString()}</div></div>
                          <div className="rounded bg-ocean-blue/50 px-3 py-2"><div className="text-[11px] text-gray-400">판매 수수료</div><div className="text-sm font-bold text-gold">{feeR}%</div></div>
                        </div>
                      </div>

                      <div className="rounded-lg border border-gold/15 bg-black/20 p-3">
                        <div className="hidden">
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-sm font-bold text-yellow-300">매입</span>
                              <span className="text-xs text-gray-400">{detail.buyP.toLocaleString()}금/개</span>
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                              {[1,5,10].map(n => (
                                <button key={n} onClick={() => doBuy(detail.res,n)} disabled={gs.gold < detail.buyP * n || spaceLeft < n}
                                  className="h-10 rounded border border-yellow-700 text-yellow-200 bg-yellow-950 hover:bg-yellow-800 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700">+{n}</button>
                              ))}
                              <button onClick={() => doBuy(detail.res, Math.min(spaceLeft, Math.floor(gs.gold/detail.buyP)))} disabled={gs.gold < detail.buyP || spaceLeft < 1}
                                className="h-10 rounded border border-yellow-600 text-yellow-100 bg-yellow-900 hover:bg-yellow-700 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700">최대</button>
                            </div>
                          </div>
                          <div>
                            <div className="flex justify-between items-center mb-2">
                              <span className="text-sm font-bold text-green-300">판매</span>
                              <span className="text-xs text-gray-400">보유 {detail.owned}개 · {detail.sellP.toLocaleString()}금/개</span>
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                              {[1,5,10].map(n => (
                                <button key={n} onClick={() => doSell(detail.res,n)} disabled={detail.owned < n}
                                  className="h-10 rounded border border-green-800 text-green-200 bg-green-950 hover:bg-green-800 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700">-{n}</button>
                              ))}
                              <button onClick={() => doSell(detail.res, detail.owned)} disabled={detail.owned < 1}
                                className="h-10 rounded border border-green-600 text-green-100 bg-green-900 hover:bg-green-700 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700">전량</button>
                            </div>
                          </div>
                        </div>
                        <div className="market-order-grid grid grid-cols-[minmax(0,1fr)_minmax(208px,240px)] gap-3 items-stretch">
                          <div className="market-order-quantity rounded-lg border border-slate-700/70 bg-slate-950/50 p-3">
                            <div className="flex items-center justify-between mb-3">
                              <span className="text-sm font-bold text-white">거래 수량</span>
                              <span className="text-xs text-gray-400">적재 {spaceLeft} · 보유 {detail.owned}</span>
                            </div>
                            <div className="grid grid-cols-[44px_1fr_44px] gap-2 mb-3">
                              <button onClick={() => setTradeQty(q => clampTradeQuantity(q - 1, Math.max(maxBuyQty, maxSellQty)))}
                                className="h-11 rounded-lg border border-slate-600 bg-slate-800 text-xl text-white hover:bg-slate-700">-</button>
                              <div className="h-11 rounded-lg border border-gold/25 bg-ocean-blue flex items-center justify-center text-xl font-bold text-gold">
                                {clampTradeQuantity(tradeQty, Math.max(maxBuyQty, maxSellQty))}
                              </div>
                              <button onClick={() => setTradeQty(q => clampTradeQuantity(q + 1, Math.max(maxBuyQty, maxSellQty)))}
                                className="h-11 rounded-lg border border-slate-600 bg-slate-800 text-xl text-white hover:bg-slate-700">+</button>
                            </div>
                            <div className="grid grid-cols-4 gap-2">
                              {[1,5,10].map(n => (
                                <button key={n} onClick={() => setTradeQty(clampTradeQuantity(n, Math.max(maxBuyQty, maxSellQty)))}
                                  className="h-9 rounded border border-slate-600 text-gray-200 bg-slate-800 hover:bg-slate-700">{n}</button>
                              ))}
                              <button onClick={() => setTradeQty(Math.max(maxBuyQty, maxSellQty))}
                                className="h-9 rounded border border-gold/60 text-gold bg-yellow-950/50 hover:bg-yellow-900">최대</button>
                            </div>
                          </div>
                          <div className="market-order-actions min-w-0 grid grid-rows-2 gap-3">
                            <button onClick={() => doBuy(detail.res, buyQty)} disabled={buyQty < 1}
                              data-guide-target="buy-cargo" className="market-order-buy game-button-gold-frame rounded-lg border border-yellow-500 bg-yellow-600 text-ocean-dark hover:bg-yellow-400 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700 p-3 text-left relative overflow-hidden">
                              {tradeDone?.type === 'buy' && (
                                <div className="absolute inset-0 flex items-center justify-center bg-yellow-400 text-ocean-dark font-black text-base rounded-lg z-10">✓ 완료!</div>
                              )}
                              {buyPreview && <div className="mb-1 text-[11px] font-bold opacity-80">거래 후 {buyPreview.nextGold.toLocaleString()}금 · 화물 {buyPreview.nextCargo}/{st?.capacity}</div>}
                              <div className="text-xs font-bold opacity-80">매입 {buyQty}개</div>
                              <div className="text-lg font-black">{(detail.buyP * buyQty).toLocaleString()}금</div>
                              <div className="text-[11px] opacity-80">단가 {detail.buyP.toLocaleString()}금</div>
                              {buyQty > 0 && livePrice != null && buyImpact != null && <div className="text-[11px]">거래 후 기준 시세 {livePrice.toLocaleString()} → {buyImpact.toLocaleString()}금</div>}
                            </button>
                            <button onClick={() => doSell(detail.res, sellQty)} disabled={sellQty < 1}
                              className="market-order-sell game-button-ocean-frame rounded-lg border border-green-500 bg-green-700 text-white hover:bg-green-500 disabled:bg-gray-800 disabled:text-gray-600 disabled:border-gray-700 p-3 text-left relative overflow-hidden">
                              {tradeDone?.type === 'sell' && (
                                <div className="absolute inset-0 flex items-center justify-center bg-green-400 text-ocean-dark font-black text-base rounded-lg z-10">✓ 완료!</div>
                              )}
                              {sellPreview && <div className="mb-1 text-[11px] font-bold opacity-80">거래 후 {sellPreview.nextGold.toLocaleString()}금 · 화물 {sellPreview.nextCargo}/{st?.capacity}</div>}
                              <div className="text-xs font-bold opacity-80">판매 {sellQty}개</div>
                              <div className="text-lg font-black">{(detail.sellP * sellQty).toLocaleString()}금</div>
                              <div className="text-[11px] opacity-80">단가 {detail.sellP.toLocaleString()}금</div>
                              {sellQty > 0 && livePrice != null && sellImpact != null && <div className="text-[11px]">거래 후 기준 시세 {livePrice.toLocaleString()} → {sellImpact.toLocaleString()}금</div>}
                            </button>
                          </div>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 border-t border-gold/20 flex-shrink-0 flex flex-wrap gap-2 bg-black/10">
                {cargoN(cur) > 0 && (
                  <button data-guide-target="sell-all" onClick={() => Object.entries(cur.cargo).forEach(([r,n]) => doSell(r,n))}
                    className="h-10 px-4 rounded font-bold bg-green-800 hover:bg-green-600 text-green-100 border border-green-600">
                    전체 판매 ({cargoSellTotal(cur, portKey).toLocaleString()}금)
                  </button>
                )}
                <button onClick={refuel} className="h-10 px-4 rounded bg-orange-900 hover:bg-orange-700 text-orange-100 border border-orange-700 inline-flex items-center gap-2"><UiIcon name="fuel-barrel" className="w-5 h-5" /> 보충 ({Math.floor((100-(cur?.fuel??100))*2)}금)</button>
                <button onClick={doRepair} className="h-10 px-4 rounded bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600 inline-flex items-center gap-2"><UiIcon name="repair-hammer" className="w-5 h-5" /> 수리 ({Math.floor((100-(cur?.hull??100))*5)}금)</button>
              </div>
            </div>
          </HarborDialog>
        );
      })()}

      {false && atPort && showMarket && cur && (() => {
        const portRegion = PORTS[portKey]?.region;
        const nativeRes  = REGION_NATIVE_RES[portRegion];
        const feeR       = getFeeRate(st?.tradePct);
        const spaceLeft  = (st?.capacity || 0) - cargoN(cur);
        return (
        <div key="market-modal" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowMarket(false)}>
        <div className="w-[360px] max-h-[88vh] bg-ocean-dark border border-gold rounded-xl shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
          {/* 헤더 */}
          <div className="flex items-center justify-between px-3 py-2 border-b border-gold flex-shrink-0">
            <div className="text-sm font-bold text-gold">🏪 {PORTS[portKey]?.name} 시장</div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-400">{gs.gold.toLocaleString()}금</span>
              <button onClick={() => setShowMarket(false)} className="text-gray-400 hover:text-gold">✕</button>
            </div>
          </div>
          {/* 추천 시세 — 보유 화물 중 판매가 가장 높은 품목 */}
          {(() => {
            const best = Object.entries(cur.cargo)
              .map(([r, n]) => ({ r, n, p: getSell(r) }))
              .filter(x => x.n > 0 && x.p > 0)
              .sort((a, b) => b.p - a.p)[0];
            if (!best) return null;
            return (
              <div className="px-3 py-1.5 border-b border-gold/20 flex-shrink-0 flex items-center gap-2 bg-green-950/40">
                <span className="text-[10px] text-gray-500">추천 판매</span>
                <ResourceIcon res={best.r} className="w-7 h-7" />
                <span className="text-xs font-bold text-white">{best.r}</span>
                <span className="text-xs text-green-400 font-bold ml-auto">{best.p.toLocaleString()}금/개</span>
                <span className="text-[10px] text-green-600">× {best.n} = {(best.p * best.n).toLocaleString()}금</span>
              </div>
            );
          })()}
          {/* 화물 바 */}
          <div className="px-3 py-1.5 border-b border-gold/30 flex-shrink-0 flex items-center gap-2">
            <span className="text-xs text-gray-400">화물</span>
            <div className="flex-1 bg-ocean-blue rounded-full h-1.5"><div className="bg-gold rounded-full h-1.5" style={{width:`${Math.min(100,cargoN(cur)/(st?.capacity||1)*100)}%`}}/></div>
            <span className="text-xs text-gold font-bold">{cargoN(cur)}/{st?.capacity}</span>
          </div>
          {/* 컬럼 헤더 */}
          <div className="grid grid-cols-[1fr_auto_auto] gap-1 px-2 py-1 text-[10px] text-gray-500 border-b border-gray-800 flex-shrink-0">
            <span>자원</span><span className="text-yellow-600 text-right">매입</span><span className="text-green-700 text-right">판매 (보유)</span>
          </div>
          {/* 자원 목록 */}
          <div className="overflow-y-auto flex-1 px-2 py-1">
            {Object.entries(RESOURCES).map(([r, {icon}]) => {
              const tier = RESOURCE_TIER[r] || 1;
              const isNative = r === nativeRes;
              const unlocked = isNative || tier === 1 || (gs.totalEarned || 0) >= (TIER_GOLD_REQ[tier] || 0);
              const baseP = getBuy(r);
              const buyP = getBuyTotal(baseP, 1);
              const sellP = getSellTotal(baseP, 1, feeR);
              const owned = cur.cargo[r] || 0;
              const canAfford = gs.gold >= buyP;
              if (!unlocked) {
                return (
                  <div key={r} className="flex items-center gap-1 py-1 border-b border-gray-800 last:border-0 opacity-50 cursor-pointer group"
                    title={`누적 ${TIER_LABEL[tier]} 판매 시 해금`}>
                    <div className="flex items-center gap-1 flex-1 min-w-0">
                      <ResourceIcon res={r} className="w-7 h-7" />
                      <span className="text-xs text-gray-500 truncate">{r}</span>
                      <span className="text-xs text-gray-600">🔒</span>
                    </div>
                    <span className="text-[10px] text-gray-600 flex-shrink-0">누적 {TIER_LABEL[tier]} 해금</span>
                  </div>
                );
              }
              return (
                <div key={r} className="py-1 border-b border-gray-800 last:border-0">
                  {/* 자원 이름 + 가격 */}
                  <div className="flex items-center gap-1 mb-0.5">
                    <ResourceIcon res={r} className="w-7 h-7" />
                    <span className="text-xs font-bold text-gray-200 flex-1">{r}{isNative && <span className="text-[9px] text-emerald-500 ml-1">★지역</span>}</span>
                    <span className="text-[10px] text-yellow-400">매입 {buyP.toLocaleString()}</span>
                    <span className="text-[10px] text-gray-500 mx-1">·</span>
                    <span className="text-[10px] text-green-400">판매 {sellP.toLocaleString()}</span>
                  </div>
                  {/* 매입 버튼 */}
                  <div className="flex gap-0.5">
                    <span className="text-[10px] text-yellow-600 w-7 flex-shrink-0 self-center">매입</span>
                    {[1,5,10].map(n => <button key={n} onClick={() => doBuy(r,n)} disabled={!canAfford||spaceLeft<n}
                      className={`flex-1 py-0.5 rounded text-[10px] font-bold border ${canAfford&&spaceLeft>=n?'border-gold/60 text-yellow-400 hover:bg-gold hover:text-ocean-dark':'border-gray-700 text-gray-600 cursor-not-allowed'}`}>+{n}</button>)}
                    <button onClick={() => doBuy(r, Math.min(spaceLeft, Math.floor(gs.gold/buyP)))} disabled={!canAfford||spaceLeft<1}
                      className={`flex-1 py-0.5 rounded text-[10px] font-bold border ${canAfford&&spaceLeft>=1?'border-yellow-600 text-yellow-500 hover:bg-yellow-900':'border-gray-700 text-gray-600 cursor-not-allowed'}`}>최대</button>
                  </div>
                  {/* 판매 버튼 */}
                  <div className="flex gap-0.5 mt-0.5">
                    <span className="text-[10px] text-green-700 w-7 flex-shrink-0 self-center">판매<span className="text-gray-500">×{owned}</span></span>
                    {[1,5,10].map(n => <button key={n} onClick={() => doSell(r,n)} disabled={owned<n}
                      className={`flex-1 py-0.5 rounded text-[10px] font-bold border ${owned>=n?'border-green-800 text-green-400 hover:bg-green-900':'border-gray-700 text-gray-600 cursor-not-allowed'}`}>-{n}</button>)}
                    <button onClick={() => doSell(r, owned)} disabled={owned<1}
                      className={`flex-1 py-0.5 rounded text-[10px] font-bold border ${owned>=1?'border-green-600 text-green-300 hover:bg-green-800':'border-gray-700 text-gray-600 cursor-not-allowed'}`}>전량</button>
                  </div>
                </div>
              );
            })}
          </div>
          {/* 전체 판매 + 정비 버튼 */}
          <div className="px-2 py-1.5 border-t border-gold/30 flex-shrink-0 space-y-1">
            {cargoN(cur) > 0 && (
              <button onClick={() => Object.entries(cur.cargo).forEach(([r,n]) => doSell(r,n))}
                className="w-full py-1 rounded text-xs font-bold bg-green-800 hover:bg-green-600 text-green-200 border border-green-600">
                💰 전체 판매 ({cargoSellTotal(cur, portKey).toLocaleString()}금)
              </button>
            )}
            <div className="flex gap-1">
              <button onClick={refuel} className="flex-1 py-1 rounded text-xs bg-orange-900 hover:bg-orange-700 text-orange-200 border border-orange-700">⛽ 보충 ({Math.floor((100-(cur?.fuel??100))*2)}금)</button>
              <button onClick={doRepair} className="flex-1 py-1 rounded text-xs bg-gray-800 hover:bg-gray-700 text-gray-200 border border-gray-600">🔧 수리 ({Math.floor((100-(cur?.hull??100))*5)}금)</button>
            </div>
          </div>
        </div>
        </div>
        );
      })()}

      {/* 큰 거래 보상 연출 (Peak-End Rule) */}
      {bigTradePopup && (
        <div
          key={bigTradePopup.id}
          className="animate-gold-float fixed top-20 left-1/2 z-[200] -translate-x-1/2 px-6 py-3 rounded-xl border border-yellow-400 bg-yellow-950/80 text-yellow-300 text-2xl font-black shadow-xl shadow-yellow-900/40 select-none"
          style={{ textShadow: '0 0 16px #fbbf24' }}
        >
          +{bigTradePopup.amount.toLocaleString()}금
        </div>
      )}

      {/* 정보 팝업 (루트 레벨) */}
      {showInfo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={() => setShowInfo(false)}>
        <div className="game-modal-frame w-80 max-h-[85vh] bg-ocean-dark border border-blue-500 rounded-xl shadow-2xl flex flex-col" onClick={e => e.stopPropagation()}>
          <div className="flex items-center justify-between px-3 py-2 border-b border-blue-500 flex-shrink-0">
            <div>
              <span className="text-sm font-bold text-blue-300">📰 국제 정보 시장</span>
              {gs.taxLevel > 1 && <span className="text-xs text-orange-400 ml-2">시대 Lv.{gs.taxLevel} 가격 적용</span>}
            </div>
            <button onClick={() => setShowInfo(false)} className="text-gray-400 hover:text-gold">✕</button>
          </div>
          <div className="overflow-y-auto flex-1 p-2">
            <BeginnerQuestHint progress={gs.beginnerQuest} steps={[4, 5]} />
            {!gs.beginnerQuest?.guidanceHidden && gs.beginnerQuest?.step === 4 && gs.gold < 300 && <p className="beginner-context-hint">항해사 · 첫 소문은 300금이에요. 지금은 거래로 자금을 더 모으거나, 별도 자금의 정보 거래 연습을 해보세요.</p>}
            {!gs.beginnerQuest?.guidanceHidden && gs.beginnerQuest?.step === 5 && (() => {
              const prediction = gs.predictions.filter(item => !item.applied).at(-1);
              return prediction && <p className="beginner-context-hint">항해사 · {prediction.targetPortName}의 {prediction.resource} {prediction.direction === 'up' ? '상승' : '하락'} 예상이군요. 신뢰도 {Math.round(prediction.accuracy * 100)}%이니 현재 시세와 비교하고, 믿거나 의심하는 이유를 적어보세요. 적중은 보장되지 않아요.</p>;
            })()}
            <TradePracticePanel state={gs.tradePractice}
              onChange={tradePractice => setGs(prev => ({ ...prev, tradePractice }))}
              onAction={event => setGs(prev => ({ ...prev, tradePractice: advanceTradePractice(prev.tradePractice, event) }))}
              onSave={saveGame} />
            <div className="mb-2 rounded-lg border border-cyan-700/70 bg-cyan-950/35 px-3 py-2 text-xs text-cyan-100">
              <div className="flex justify-between font-bold"><span>정보망 Lv.{infoNetworkLevel}</span><span>적중 {predictionHits}회 · 정보비용 -{Math.round(infoNetworkDiscount * 100)}%</span></div>
              <div className="mt-1 text-cyan-300">예측 적중 3회마다 정보망이 성장하고, 더 많은 선단을 운용할 준비가 빨라집니다.</div>
            </div>
            <div className="mb-2 rounded-lg border border-amber-700/70 bg-amber-950/30 px-3 py-2 text-xs">
              <div className="font-bold text-amber-200">거래 판단 기록</div>
              <textarea data-guide-target="reason" value={tradeThesis} onChange={e => setTradeThesis(e.target.value)} maxLength={120} placeholder="예: 리스본 향신료 상승 예상, 내부 정보 신뢰도 72% 근거" className="mt-1 w-full resize-none rounded border border-amber-900 bg-black/35 p-2 text-gray-200 outline-none" rows={2} />
              <button disabled={!tradeThesis.trim()} onClick={() => { setGs(prev => ({ ...updateBeginnerQuest(prev, { type: 'reason' }), decisionJournal: [...(prev.decisionJournal || []), createDecisionEntry(tradeThesis, prev.predictions)].slice(-20) })); setTradeThesis(''); }} className="mt-1 w-full rounded bg-amber-800 py-1 font-bold text-amber-100 disabled:opacity-40">현재 예측과 투자 이유 저장</button>
              {(gs.decisionJournal || []).length > 0 && (
                <div className="mt-2 grid gap-1" aria-label="최근 투자 판단 검토">
                  {[...(gs.decisionJournal || [])].slice(-3).reverse().map(entry => {
                    const review = reviewDecision(entry, gs.predictions);
                    const proof = describePredictionEvidence(entry, gs.predictions);
                    const tone = review.state === 'hit' ? 'text-emerald-300' : review.state === 'miss' ? 'text-red-300' : review.state === 'pending' ? 'text-amber-200' : 'text-gray-400';
                    return (
                      <div key={entry.id} className="rounded border border-amber-900/70 bg-black/25 px-2 py-1.5">
                        <div className="line-clamp-2 text-[10px] text-gray-200">{entry.text}</div>
                        <div className={`mt-0.5 text-[10px] font-bold ${tone}`}>{review.label}</div>
                        {proof.rows.map(row => (
                          <div key={row.key} className="mt-1 break-words text-[11px] leading-snug text-gray-300">
                            <div>{row.market}</div>
                            <div className="text-amber-100/80">{row.sale}</div>
                          </div>
                        ))}
                        {proof.unknown > 0 && <div className="mt-1 text-[11px] leading-snug text-gray-500">{proof.unknown}건은 과거·무료·비용 미상이라 시세 기록 없음</div>}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
            <div className="mb-2 rounded-lg border border-blue-700/70 bg-blue-950/40 px-3 py-2 text-xs text-blue-100">
              <div className="font-bold">정보로 다음 시세를 예측하세요</div>
              <div className="mt-1 text-blue-300">출처·신뢰도·유효 기간을 비교한 뒤 화물과 목적지를 결정합니다. 정보는 정답이 아니라 투자 판단의 근거입니다.</div>
            </div>
            {PORT_INFO.map(info => {
              const cost = Math.max(1, Math.round(infoCurrentCost(info, gs.infoBuyCounts, gs.taxLevel) * (1 - infoNetworkDiscount)));
              const cnt  = gs.infoBuyCounts[info.id] || 0;
              const premKey = !info.repeat ? info.id : null;
              const bought  = premKey && gs.purchasedInfo[premKey];
              return (
                <div key={info.id} className="bg-ocean-blue rounded-lg p-2.5 mb-2 text-xs border border-gray-700">
                  <div className="flex justify-between items-start mb-1">
                    <span className={`font-bold ${info.tier==='premium'?'text-yellow-300':'text-gray-200'}`}>{info.tier==='premium'?'⭐':'💬'} {info.name}</span>
                    <div className="text-right text-gray-500"><div>적중률 {Math.round(info.accuracy*100)}%</div>{info.repeat&&cnt>0&&<div className="text-orange-400">×{cnt}회</div>}</div>
                  </div>
                  <div className="text-gray-400 mb-1.5">{info.desc}</div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`font-bold text-sm ${bought?'text-gray-500':'text-yellow-300'}`}>{bought?'완료':cost.toLocaleString()+'금'}</span>
                    {info.repeat&&cnt>0&&<span className="text-xs text-orange-400">+{Math.round((Math.pow(1.5,cnt)-1)*100)}%</span>}
                  </div>
                  <button onClick={() => buyInfo(info)} disabled={!!bought} className={`w-full py-1 rounded text-xs font-bold ${bought?'bg-gray-700 text-gray-500 cursor-not-allowed':'bg-blue-900 hover:bg-blue-700 text-blue-200 border border-blue-600'}`}>{bought?'구매 완료':'구매'}</button>
                </div>
              );
            })}
            {gs.predictions.length > 0 && (
              <div className="mt-2 border-t border-gray-700 pt-2">
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-blue-300">🔮 보유 예측</span>
                  <span className="text-xs text-gray-500">{gs.predictions.filter(p => !p.applied).length}개 대기</span>
                </div>
                {orderPredictionsForDecision(gs.predictions).map(pred => {
                  const isPending = !pred.applied;
                  const turns = pred.turnsRemaining ?? 0;
                  const age = getInformationAge(pred);
                  const conflict = getPredictionConflict(pred, gs.predictions);
                  return (
                  <div key={pred.id} className={`rounded px-2 py-2 mb-1.5 text-xs ${isPending ? conflict.hasConflict ? 'bg-amber-950/35 border border-amber-600' : 'bg-gray-900 border border-gray-700' : 'bg-ocean-dark opacity-70'}`}>
                    <div className="flex justify-between items-start mb-0.5">
                      <span className="flex items-center gap-1 font-bold">
                        <ResourceIcon res={pred.resource} className="w-7 h-7" />
                        <span className="text-white">{pred.resource}</span>
                        {isPending && pred.paidCost != null && <span className="text-gray-400 font-normal">{pred.paidCost === 0 ? '무료 입수' : `정보값 ${pred.paidCost.toLocaleString()}금`}</span>}
                      </span>
                      <span className={pred.hit===null?'text-gray-400':pred.hit?'text-green-400':'text-red-400'}>
                        {pred.hit===null?'⏳':pred.hit?'✅':'❌'} {pred.targetPortName}
                      </span>
                    </div>
                    {conflict.hasConflict && (
                      <div className="mb-1.5 flex items-center justify-between gap-2 rounded bg-amber-900/55 px-2 py-1 text-[10px] text-amber-100" role="status">
                        <span className="font-black">⚠ 상충 정보</span>
                        <span className="text-right text-amber-200">반대 예측 {conflict.opposingCount}건 · 투자 이유 확인</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <span className={pred.direction==='up'?'text-green-400':'text-red-400'}>
                        {pred.direction==='up'?'📈 상승':'📉 하락'} ~{pred.mag}금
                      </span>
                      {isPending
                        ? <span className={`font-bold px-1.5 py-0.5 rounded ${turns===1?'bg-red-950 text-red-400':'bg-gray-800 text-gray-400'}`}>{turns}턴 후 적용</span>
                        : <span className="text-gray-600">{pred.hit?'적중':'빗나감'}</span>
                      }
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[10px] text-gray-500">
                      <span>출처 {pred.sourceName || PORT_INFO.find(info => info.id === pred.infoId)?.name || '시장 소문'}</span>
                      <span>신뢰도 {pred.confidenceLabel || (pred.accuracy >= 0.7 ? '높음' : pred.accuracy >= 0.5 ? '보통' : '낮음')} {Math.round((pred.accuracy || 0) * 100)}%</span>
                      <span>입수 {pred.boughtAt || '미상'}</span>
                      {age != null && <span className="text-amber-200">{age === 0 ? '새 정보' : `입수 후 ${age}턴 경과`}</span>}
                      <span>{isPending ? `유효 ${turns}턴` : pred.hit ? '예측 적중' : '예측 실패'}</span>
                    </div>
                  </div>
                )})}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* 판매 모달 — 시장으로 통합됨 */}

      {/* 자주 쓰는 조작만 남긴 항해 HUD */}
      <header className="pioneer-topbar voyage-topbar">
        <img src={pioneerWordmarkUrl} alt="Pioneer" className="voyage-brand" />
        <div className="voyage-funds" aria-label="보유 자산">
          <CurrencyPill type="gold" value={gs.gold} compact />
          <CurrencyPill type="gem" value={gs.gems} compact />
        </div>
        <div className="voyage-clocks" aria-label="시장 갱신 시간">
          <span>시세 <b>{fmt(nextUpd)}</b></span>
          <span>사건 <b>{fmt(nextMarketEvent)}</b></span>
        </div>
        <nav className="voyage-tools" aria-label="항해 메뉴">
          <button className="voyage-tool voyage-market" aria-label={atPort ? '시장' : '시장 · 정박 필요'} disabled={!atPort || cur?.isMoving} title={atPort ? '선택한 배의 정박 항구에서 거래' : '시장 거래는 항구 정박 후 이용할 수 있습니다'} onClick={() => { setShowInfo(false); setShowPortPrice(null); setShowMarket(true); }} data-guide-target="market"><UiIcon name="gold-coin" className="w-5 h-5" />{atPort ? '시장' : '시장 · 정박 필요'}</button>
          <button className="voyage-tool" aria-label="항로" aria-pressed={routeMode} onClick={() => { setShowInfo(false); setShowMarket(false); setRouteMode(true); setShowPortPrice(null); }} data-guide-target="route"><UiIcon name="compass" className="w-5 h-5" />항로</button>
          <button className="voyage-tool" data-guide-target="information" aria-pressed={showInfo} onClick={() => { setShowInfo(value => !value); setShowLedger(false); }}>정보 시장</button>
          <button className="voyage-tool" aria-expanded={showLedger} aria-controls="captain-ledger" onClick={() => setShowLedger(value => !value)}>항해 수첩</button>
          <button className="voyage-tool" onClick={() => setShowAllCrew(true)}>승무원</button>
          <button className="voyage-tool" onClick={() => setShowQuests(true)}>퀘스트</button>
          <button className="voyage-tool" onClick={() => setShowDailyGoals(true)}>일일 목표</button>
          <button className="voyage-tool" disabled={!atPort || cur?.isMoving} title={atPort ? '현재 항구의 선박 구입' : '조선소는 항구 정박 후 이용할 수 있습니다'} onClick={() => setShipGalleryMode('buy')}>조선소</button>
          <button className="voyage-tool voyage-save" aria-label="게임 저장" onClick={saveGame} title={lastSaved ? '마지막 저장 '+lastSaved : '현재 항해 저장'}>저장</button>
        </nav>
        {showLedger && <aside id="captain-ledger" aria-label="항해 수첩" className="captain-ledger" onKeyDown={event => { if (event.key === 'Escape') setShowLedger(false); }}>
          <div className="ledger-heading"><strong>항해 수첩</strong><button onClick={() => setShowLedger(false)} aria-label="수첩 닫기">닫기</button></div>
          <div className="ledger-line ledger-section"><span>시세 갱신 {fmt(nextUpd)}</span><span>시장 사건 {fmt(nextMarketEvent)}</span></div>
          {nextUnlockProgress && <div className="ledger-section">
            <div className="ledger-line"><span>다음 항로 · {nextUnlockProgress.port.name}</span><b>{nextUnlockProgress.pct}%</b></div>
            <progress aria-label="다음 항로 해금" value={nextUnlockProgress.pct} max={100} />
            <p>누적 판매 {nextUnlockProgress.remaining.toLocaleString()}금 더 필요</p>
          </div>}
          <div className="ledger-section">
            <div className="ledger-line"><span>다음 세금 · Lv.{gs.taxLevel}</span><b>{gs.taxExemptNext ? '면제 예약' : nextTaxAmount.toLocaleString()+'금'}</b></div>
            <div className="ledger-line"><span>{fmt(nextTax)} 후 부과</span>{!gs.taxExemptNext && <button onClick={exemptTax} title="보석으로 다음 세금 1회 면제">다음 세금 면제 <CurrencyPill type="gem" value={2+(gs.taxExemptCount||0)} compact /></button>}</div>
          </div>
          <div className="ledger-links">
            <button onClick={() => { setShowAllCrew(true); setShowLedger(false); }}><PaintedIcon index={10} alt="" className="w-6 h-6" />승무원 <b>{gs.crew.length}명</b></button>
            <button onClick={() => { setShowDailyGoals(true); setShowLedger(false); }}><PaintedIcon index={13} alt="" className="w-6 h-6" />일일 목표 <b>{dailyGoals.filter(g=>g.completed).length}/{dailyGoals.length}{dailyGoals.some(g=>g.completed) ? ' · 보상 확인' : ''}</b></button>
            <button onClick={() => { setShowQuests(true); setShowLedger(false); }}><PaintedIcon index={11} alt="" className="w-6 h-6" />퀘스트 <b>{gs.activeQuests.length}/3{completedQuests ? ' · 완료 '+completedQuests : ''}</b></button>
            <button onClick={() => { setGs(prev => ({ ...prev, beginnerQuest: { ...(prev.beginnerQuest || { step: 0 }), guidanceHidden: false } })); setMarcoTalkRequest(value => value + 1); setShowLedger(false); }}>항해사와 대화</button>
          </div>
          <p className="ledger-save-status">마지막 저장 · {lastSaved || '이번 접속에서 저장 전'}</p>
        </aside>}
      </header>

      {/* 본문 */}
      <div className="pioneer-play-layout flex flex-1 min-h-0 gap-2 p-2 overflow-hidden">
        {/* 지도 */}
        <div className="pioneer-map-column flex-1 flex flex-col min-w-0 min-h-0">
          {!DEMO_MODE && (() => {
            const progress = gs.beginnerQuest || { step: 0 };
            return <BeginnerQuestCard paused={paused} progress={progress} talkRequest={marcoTalkRequest} enabled={saveDecided} surfaceKey={`${showMarket}:${!!showPortPrice}:${showInfo}`}
              ports={['lisbon', 'london', 'antwerp'].filter(key => key !== portKey).map(key => ({ key, name: PORTS[key].name }))}
              onPort={key => { setShowMarket(false); setRouteMode(true); setSelectedPortRes('양털'); setShowPortPrice(key); }}
              onSave={saveGame}
              />;
          })()}
          {(() => {
            if (!DEMO_MODE) return null;
            const colorMap = {
              select:  'border-blue-400 bg-blue-950',
              depart:  'border-blue-400 bg-blue-950',
              confirm: 'border-yellow-400 bg-slate-950',
              sailing: 'border-indigo-400 bg-indigo-950',
              sell:    'border-green-500 bg-green-950',
              buy:     'border-yellow-500 bg-yellow-950',
              unlock:  'border-cyan-500 bg-cyan-950',
              done:    'border-gold/60 bg-ocean-dark',
              blue:    'border-blue-400 bg-blue-950',
            };
            return (
              <div className={`mb-1 rounded-lg border px-3 py-2 flex items-start gap-2 min-h-[76px] max-h-28 overflow-y-auto ${colorMap[advisor.tone] || colorMap.done}`}>
                <span className="text-xl flex-shrink-0 mt-0.5">{advisor.icon}</span>
                <div className="flex-1 min-w-0">
                   <div className="text-xs font-bold text-white mb-0.5">
                    {advisor.title}
                  </div>
                   <div className="text-xs text-gray-200 whitespace-pre-line leading-snug pr-1">{advisor.text}</div>
                  {advisor.goal && (
                    <div className="mt-1 flex items-center gap-2 min-w-0">
                      <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] font-black text-yellow-100 flex-shrink-0">학습 목표</span>
                      <span className="truncate text-[11px] font-semibold text-blue-100">{advisor.goal}</span>
                    </div>
                  )}
                  {tutorialPhase !== 'done' && advisor.total && (
                    <div className="mt-1.5 h-1.5 rounded-full bg-black/35 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gold transition-all"
                        style={{ width: `${Math.min(100, (advisor.step / advisor.total) * 100)}%` }}
                      />
                    </div>
                  )}
                  {cur?.isMoving && (
                    <button
                      onClick={() => {
                        const turning = !followShip;
                        setFollowShip(turning);

                      }}
                      className={`mt-1.5 px-3 py-1 rounded text-xs font-bold border transition-all
                        ${followShip
                          ? 'bg-yellow-500 text-gray-900 border-yellow-300 animate-pulse'
                          : 'bg-indigo-700 text-indigo-100 border-indigo-400 hover:bg-indigo-600'}`}
                    >
                      📍 {followShip ? '추적 중 — 클릭해서 해제' : '부드러운 배 추적 켜기'}
                    </button>
                  )}
                </div>
                {tutorialPhase !== 'done' && (
                   <button onClick={() => setTutorialPhase('done')} className="text-gray-400 hover:text-white flex-shrink-0 text-xs leading-none mt-1 whitespace-nowrap">튜토리얼 숨김</button>
                )}
              </div>
            );
          })()}
          <div className="voyage-map-toolbar voyage-map-toolbar-refined flex justify-between items-center gap-2 mb-1 min-w-0">
            <span className="voyage-map-title text-sm font-bold text-gold"><VoyageControlIcon name="chart" /> 세계 항해도 <span className="text-xs text-gray-500 font-normal">({Object.keys(PORTS).length}개 항구 | {mapView.zoom.toFixed(1)}x)</span></span>
            <div className="voyage-map-controls">
              <div className="voyage-zoom-group" role="group" aria-label="지도 확대 축소">
                <button onClick={() => zoomAt(1.5)} aria-label="지도 확대" title="지도 확대" className="voyage-map-control"><VoyageControlIcon name="plus" /></button>
                <button onClick={() => zoomAt(1 / 1.5)} aria-label="지도 축소" title="지도 축소" className="voyage-map-control"><VoyageControlIcon name="minus" /></button>
                <button onClick={() => { setFollowShip(false); setMapView(DEFAULT_MAP_VIEW); }} aria-label="지도 기본 보기" title="지도 기본 보기" className="voyage-map-control"><VoyageControlIcon name="reset" /></button>
              </div>
              <button
                onClick={() => {
                  const turning = !followShip;
                  setFollowShip(turning);

                }}
                disabled={!cur?.isMoving}
                aria-label="배 추적"
                aria-pressed={followShip}
                title={followShip ? '추적 해제' : '부드러운 배 추적 (넓게 보기)'}
                className="voyage-map-control voyage-follow-toggle transition-colors"
              >
                <VoyageControlIcon name="follow" /> 추적
              </button>
              <button onClick={() => setPaused(p => !p)} aria-label="일시정지" aria-pressed={paused} title={paused ? '항해 재개' : '일시정지'}
                className="voyage-map-control voyage-pause-toggle"><VoyageControlIcon name={paused ? 'play' : 'pause'} /></button>
            </div>
          </div>

          {cur && (
            <div className="selected-vessel-strip game-panel-frame flex items-center gap-3 flex-shrink-0 overflow-hidden">
              <button className="selected-vessel-name min-w-0 flex items-center gap-2" onClick={() => { setTab('cargo'); }} aria-label="선택한 배와 화물 상세">
                <ShipIcon type={cur.type} className="w-7 h-7" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-gold truncate">{cur.name}</div>
                  <div className="text-[11px] text-gray-400">{cur.isMoving ? `항해 ${Math.round(journeyProgress(cur))}%` : atPort ? `${PORTS[portKey]?.name || '정박'} 정박` : '대기 중'}</div>
                </div>
              </button>
              <div className="selected-vessel-cargo flex items-center gap-1 min-w-0 flex-1 overflow-hidden">
                {Object.entries(cur.cargo).length === 0 ? (
                  <span className="text-xs text-gray-500">화물 없음</span>
                ) : (
                  Object.entries(cur.cargo).slice(0, 6).map(([res, qty]) => (
                    <span key={res} className="inventory-slot-frame h-9 min-w-12 rounded-lg border border-gold/30 px-1.5 inline-flex items-center justify-center gap-1 text-xs font-bold text-gold">
                      <ResourceIcon res={res} className="w-6 h-6" />
                      <span>×{qty}</span>
                    </span>
                  ))
                )}
                {Object.entries(cur.cargo).length > 6 && <span className="text-xs text-gray-500">+{Object.entries(cur.cargo).length - 6}</span>}
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-xs text-gray-300 font-bold whitespace-nowrap">화물 {cargoN(cur)}<span className="text-gray-600">/{st?.capacity}</span></span>
                <div className="w-20 bg-gray-800 rounded-full h-1.5 hidden sm:block"><div className="bg-gold rounded-full h-1.5" style={{width:`${Math.min(100,cargoN(cur)/(st?.capacity||1)*100)}%`}}/></div>
                {atPort && !cur.isMoving && (
                  <button onClick={() => { setShowPortPrice(null); setSelectedPortRes(null); setShowMarket(true); }}
                    className="market-open-command h-9 px-3 text-xs font-bold inline-flex items-center gap-1.5">
                    <UiIcon name="market-stall" className="w-4 h-4" /> 시장
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="flex-1 relative min-h-0">
            <div ref={mapRef} className={`absolute inset-0 rounded border-2 border-gold overflow-hidden ocean-map ${st?.weatherId === 'rainy' || st?.weatherId === 'roughsea' ? 'brightness-90' : st?.weatherId === 'sunny' || st?.weatherId === 'fairwind' ? 'brightness-110' : ''}`}
              style={{ cursor: grabbing?'grabbing':routeMode?'crosshair':'grab', touchAction:'none' }}
              onPointerDown={onPtrDown} onPointerMove={onPtrMove} onPointerUp={onPtrUp}
              onPointerLeave={(e) => { if (e.buttons === 0 && e.pointerType === 'mouse') onPtrUp(e); }}>
              {cur?.isMoving && !routeMode && (() => {
                const destination = getNearestPortKey({x:cur.destinationX ?? cur.targetX,y:cur.destinationY ?? cur.targetY},PORT_LOCATIONS);
                return <aside className="voyage-passage" aria-label="현재 항해">
                  <div><strong>{cur.name}</strong><span>{paused ? '일시정지' : '항해 중'} · {Math.round(journeyProgress(cur))}%</span></div>
                  <p className="passage-destination">{destination ? PORTS[destination].name+' 향하는 중' : '다음 항로로 이동 중'}</p><div className="passage-facts"><span>{paused ? '예상 시간 정지' : '도착 예상 '+eta(cur)}</span><span>화물 {cargoN(cur)}개</span><span>{WEATHER_TYPES[st?.weatherId]?.name || '바다의 날씨'}</span></div>
                  <progress aria-label="항해 진행" value={journeyProgress(cur)} max="100" />
                </aside>;
              })()}
              {routeMode && <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 bg-gold text-ocean-dark px-4 py-1 rounded-full text-xs font-bold animate-pulse pointer-events-none whitespace-nowrap shadow-lg">🎯 항구 시세 확인 후 목적지 확정</div>}

              {/* ── 맵 레이어 시스템 (모든 오브젝트를 스크린 좌표로 직접 배치) ──
                  카메라: mapView = { x, y, zoom }
                  월드→스크린: sx = x + (wx/100)*W*zoom, sy = y + (wy/100)*H*zoom
                  화면 해상도로 레이어를 다시 그림. 육지 원본 PNG의 확대 한계는 별도 개선 항목. */}
              {(() => {
                const W = mapSize.width;
                const H = mapSize.height;
                const { x: vx, y: vy, zoom } = mapView;
                const ws = (wx, wy) => ({ sx: Math.round(vx + (wx/100)*W*zoom), sy: Math.round(vy + (wy/100)*H*zoom) });
                const routeD = (points) => points.map((pt, idx) => {
                  const { sx, sy } = ws(pt.x, pt.y);
                  return `${idx === 0 ? 'M' : 'L'}${sx},${sy}`;
                }).join(' ');
                const layoutPorts = relaxVisibleMapPoints({
                  width: W,
                  height: H,
                  minDist: 88,
                  margin: 80,
                  items: Object.entries(PORTS).map(([k, p]) => ({ k, ...ws(p.x, p.y) })),
                });
                const currents = [
                  [[3, 22], [18, 18], [34, 24], [48, 18], [64, 25], [84, 20]],
                  [[8, 70], [24, 62], [42, 66], [59, 58], [78, 64], [96, 55]],
                  [[24, 42], [38, 48], [54, 44], [68, 50], [83, 45]],
                  [[12, 86], [32, 82], [48, 88], [68, 80], [91, 84]],
                  [[16, 36], [27, 31], [42, 36], [58, 33], [72, 39], [89, 35]],
                  [[36, 58], [48, 54], [61, 60], [74, 57], [90, 62]],
                ];
                const seaLanes = [
                  [[42, 43], [48, 35], [56, 40], [66, 53], [72, 58]],
                  [[56, 49], [62, 60], [70, 66], [82, 70]],
                  [[82, 70], [84, 58], [87, 44], [92, 42]],
                  [[43, 43], [32, 42], [25, 56], [22, 53]],
                ];
                const currentPath = (pts) => pts.map(([wx, wy], idx) => {
                  const { sx, sy } = ws(wx, wy);
                  return `${idx === 0 ? 'M' : 'L'}${sx},${sy}`;
                }).join(' ');

                return (
                  <>
                    <MapSeaCanvas
                      width={W}
                      height={H}
                      zoom={zoom}
                      vx={vx}
                      vy={vy}
                      ws={ws}
                      imageUrl={worldLandmassesUrl}
                      currents={currents}
                      seaLanes={seaLanes}
                    />

                    <VoyageAtmosphere width={W} height={H} ships={gs.ships} shipTypes={SHIP_TYPES} view={mapView} selectedId={selShip} paused={paused} weatherId={st?.weatherId} mapRef={mapRef} />

                    <MapGridCanvas width={W} height={H} ws={ws} />

                    <MapRouteCanvas
                      width={W}
                      height={H}
                      ws={ws}
                      cur={cur}
                      routeMode={routeMode}
                      gs={gs}
                      ports={PORTS}
                      getPortAccessState={getPortAccessState}
                      portOf={portOf}
                      portHarbor={portHarbor}
                    />

                    {Object.entries(PORTS).map(([k, p]) => {
                      const { sx, sy } = layoutPorts[k] || ws(p.x, p.y);
                      if (sx < -80 || sx > W+80 || sy < -80 || sy > H+80) return null;
                      const rs = REGION_STYLE[p.region];
                      const isTutTarget = (tutorialPhase==='depart'||tutorialPhase==='confirm')&&(k==='london'||k==='antwerp'||k==='hamburg');
                      const access = getPortAccessState(k, gs.totalEarned);
                      const visited = (gs.visitedPorts||getInitialVisitedPorts()).includes(k);
                      const compactPort = zoom < 1.22 && !routeMode && !isTutTarget && portKey !== k;
                      const showLabel = routeMode || zoom >= 1.25 || portKey === k || isTutTarget || visited;
                      const saleHintIndex = routeMode ? cargoSaleHints.findIndex(h => h.portKey === k) : -1;
                      const saleHint = saleHintIndex >= 0 ? cargoSaleHints[saleHintIndex] : null;
                      return (
                        <div key={k} className="absolute" style={{left:sx, top:sy, transform:'translate(-50%,-50%)', zIndex:10}}
                          onPointerDown={e => e.stopPropagation()}
                          onClick={e => {
                            if (routeMode) {
                              e.stopPropagation();
                              setShowMarket(false);
                              setSelectedPortRes(null);
                              setShowPortPrice(k);
                              return;
                            }
                            e.stopPropagation();
                            if (portKey === k) {
                              setShowPortPrice(null);
                              setSelectedPortRes(null);
                              setShowMarket(prev => !prev);
                              return;
                            }
                            if (visited) {
                              setShowMarket(false);
                              setShowPortPrice(k);
                            }
                            else {
                              setShowMarket(false);
                              setSelectedPortRes(null);
                              setShowPortPrice(k);
                              if (!access.unlocked) addLog(`🔒 ${p.name} 항로는 잠겨 있지만 시세는 확인할 수 있습니다. 해금 조건: ${access.label}`);
                              else addLog(`🧭 ${p.name}은 항해 가능한 미개척 항구입니다. 시세를 확인한 뒤 배를 선택해 목적지로 지정하세요.`);
                            }
                          }}>
                          <div className={`port-chart-marker ${isTutTarget ? 'is-learning-target' : ''} ${compactPort ? 'w-9 h-9 text-lg' : 'w-12 h-12 text-2xl'} flex items-center justify-center select-none cursor-pointer`}
                            style={{
                              opacity: visited ? 1 : access.unlocked ? 0.85 : 0.55,
                            }}>
                            {visited || access.unlocked
                              ? <PortIcon portKey={k} region={p.region} className={compactPort ? 'w-9 h-9' : 'w-12 h-12'} />
                              : <PaintedIcon index={6} alt={`잠긴 항구 · ${access.shortLabel}`} className={`${compactPort ? 'w-8 h-8' : 'w-10 h-10'} opacity-75`} />
                            }
                          </div>
                          {saleHint && (
                            <div className="port-sale-hint absolute left-1/2 -translate-x-1/2 pointer-events-none whitespace-nowrap rounded-full border border-yellow-300 bg-yellow-950/90 px-2 py-0.5 text-[10px] font-black text-yellow-100 shadow-lg shadow-black/40" style={{ bottom: `${54 + saleHintIndex * 54}px` }}>
                              {saleHint.resource} 비쌈 +{saleHint.percentAboveCurrent}%
                            </div>
                          )}
                          {showLabel && <div className="absolute top-full left-1/2 -translate-x-1/2 mt-1 pointer-events-none whitespace-nowrap font-bold rounded port-nameplate px-1.5 py-0.5 border border-black/40"
                            style={{color: visited || access.unlocked ? '#e2d3b4' : '#b6b9b5', fontSize:'0.62rem'}}>
                            {visited || access.unlocked ? `${p.country} ${p.name}` : access.shortLabel}
                          </div>}
                        </div>
                      );
                    })}

                    {/* ④ 항해 이벤트 — 스크린 좌표, 고정 크기 */}
                    {mapEvents.filter(e => !e.claimed).map(evt => {
                      const { sx, sy } = ws(evt.x, evt.y);
                      if (sx < -50 || sx > W+50 || sy < -50 || sy > H+50) return null;
                      return (
                        <div key={evt.id}
                          className={`absolute text-center ${evt.clickable?'cursor-pointer pointer-events-auto':'pointer-events-none'}`}
                          style={{left:sx, top:sy, transform:'translate(-50%,-50%)', zIndex:12}}
                          onClick={evt.clickable?(e)=>{e.stopPropagation();claimEvent(evt.id);}:undefined}>
                          <div className="text-xl drop-shadow-lg">{PAINTED_EVENT_INDEX[evt.type] != null
                            ? <PaintedIcon index={PAINTED_EVENT_INDEX[evt.type]} alt={evt.label} className="w-10 h-10" atlas={paintedFleetUrl} />
                            : evt.icon}</div>
                          {zoom >= 1.45 && <div className="text-white font-bold whitespace-nowrap bg-black/70 px-1 py-0.5 rounded mt-0.5"
                            style={{fontSize:'0.45rem',textShadow:'0 0 4px #000'}}>
                            {evt.label}{evt.clickable&&!evt.claimed&&evt.reward>0?' (클릭!)':''}
                          </div>}
                        </div>
                      );
                    })}

                    {/* ⑤ 배 — 스크린 좌표, 고정 크기, CSS transition 없음 (드래그 시 흔들림 방지) */}
                    {(() => {
                      // 같은 항구에 정박한 배들을 원형으로 배치
                      const dockGroups = {};
                      gs.ships.forEach(s => {
                        if (s.isMoving) return;
                        const pk = portOf(s);
                        if (!pk) return;
                        if (!dockGroups[pk]) dockGroups[pk] = [];
                        dockGroups[pk].push(s.id);
                      });
                      const getDockOffset = (shipId) => getDockedShipScreenOffset({ shipId, dockGroups });
                      return gs.ships.map(s => {
                        const dockedPortKey = !s.isMoving ? portOf(s) : null;
                        const anchor = dockedPortKey ? portHarbor(dockedPortKey) : s;
                        const { sx, sy } = ws(anchor.x, anchor.y);
                        const { ox, oy } = getDockOffset(s.id);
                        const isSel     = s.id === selShip;
                        const isStormed = s.stormUntil && Date.now() < s.stormUntil;
                        const crewCnt   = gs.crew.filter(c => c.shipId === s.id).length;
                        return (
                          <button key={s.id} data-voyage-ship={s.id} type="button" className={`absolute select-none pointer-events-auto cursor-pointer ship-map-button ${s.isMoving ? 'is-moving' : 'is-docked'}`}
                            style={{left: sx + ox, top: sy + oy, transform:'translate(-50%,-50%)', zIndex:20}}
                            title={`${s.name} 목적지 선택`}
                            onPointerDown={e => e.stopPropagation()}
                            onClick={e => {
                              e.stopPropagation();
                              setSelShip(s.id);
                              setRouteMode(true);
                              if (tutorialPhase === 'select') setTutorialPhase('depart');
                            }}>
                            {isSel && <div className="ship-chart-selection" aria-hidden="true" />}
                            {crewCnt===0 && <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-red-400 text-xs font-bold pointer-events-none whitespace-nowrap">⚠️</div>}
                            {s.booster && <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-yellow-300 text-xs font-bold pointer-events-none animate-pulse">⚡</div>}
                            {isStormed && <div className="absolute -top-5 left-1/2 -translate-x-1/2 text-purple-400 text-xs font-bold pointer-events-none">⛈️</div>}
                            <div className={`${s.isMoving ? 'ship-at-sea scale-110' : ''} ${isSel ? '' : 'opacity-95'}`}>
                              <ShipSprite type={s.type} moving={s.isMoving} paused={paused} label={SHIP_TYPES[s.type]?.name} className={s.isMoving ? 'w-11 h-11' : 'w-9 h-9'} />
                            </div>
                            {(s.isMoving || isSel || zoom >= 1.55) && <div className="ship-map-label">{s.isMoving ? `${Math.round(journeyProgress(s))}%` : s.name}</div>}
                          </button>
                        );
                      });
                    })()}

                    {/* ⑥ 순항 보조 버튼 — 스크린 좌표 */}
                    {gs.ships.filter(s => s.isMoving && (s.id === selShip || zoom >= 1.55)).map(s => {
                      const { sx, sy } = ws(s.x, s.y);
                      const isSel = s.id === selShip;
                      const bx = Math.min(W-90, Math.max(0, sx-40));
                      const by = Math.min(H-30, Math.max(40, sy-55));
                      return (
                        <button key={s.id} onPointerDown={e => e.stopPropagation()} onClick={(e)=>{e.stopPropagation();toggleBooster(s.id);}}
                          className={`voyage-booster-control absolute text-xs font-bold rounded-lg px-2 py-1 shadow-lg border transition-colors pointer-events-auto
                            ${s.booster?'bg-yellow-500 text-gray-900 border-yellow-300 animate-pulse':isSel?'bg-blue-700 hover:bg-blue-500 text-blue-100 border-blue-400':'bg-blue-900 text-blue-300 border-blue-700 opacity-75 hover:opacity-100'}`}
                          style={{left:bx, top:by, zIndex:25}}>
                          ⚡ {s.booster?'순항 ON':'순항'}
                        </button>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </div>

          <footer className="voyage-footer">
            <button aria-expanded={showVoyageLog} aria-controls="voyage-log" onClick={() => setShowVoyageLog(value => !value)}>항해 기록</button>
            <span className="voyage-latest-message" title={log[0]}>{log[0]}</span>
            <button onClick={() => setShowDailyGoals(true)}>목표 {dailyGoals.filter(g=>g.completed).length}/{dailyGoals.length}</button>
            {showVoyageLog && <div id="voyage-log" className="voyage-log-popover" aria-label="항해 기록" onKeyDown={event => { if (event.key === 'Escape') setShowVoyageLog(false); }}>
              <div className="ledger-heading"><strong>항해 기록</strong><button onClick={() => setShowVoyageLog(false)}>기록 닫기</button></div>
              {log.map((message, i) => <p key={i} className={i === 0 ? 'latest' : ''}>{message}</p>)}
            </div>}
          </footer>
        </div>

        {/* 우측 패널 */}
        <div id="pioneer-fleet-panel" aria-label="선단 상태" className="pioneer-fleet-column w-72 max-w-[31vw] min-w-[272px] flex flex-col gap-2 overflow-y-auto flex-shrink-0">
          <div className="fleet-panel-heading"><strong>선단 상태</strong><button onClick={() => { setShipGalleryMode('owned'); setShowBuy(false); }}>선박 선택</button></div>
          {/* 함대 */}
          <div className="card">
            <div className="flex justify-between items-center mb-1.5">
              <span className="text-sm font-bold text-gold">🚢 함대 ({gs.ships.length}척)</span>
              <button onClick={() => { setShipGalleryMode('buy'); setShowBuy(false); }} className="px-2 py-0.5 rounded text-xs bg-gold text-ocean-dark font-bold">+ 구매</button>
            </div>
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {gs.ships.map(s => {
                const st2=calcStats(s,gs.crew), isSel=s.id===selShip;
                const crewCnt=gs.crew.filter(c=>c.shipId===s.id).length;
                const fuel=Math.floor(s.fuel??100), hull=Math.floor(s.hull??100);
                const isStormed = s.stormUntil && Date.now() < s.stormUntil;
                const prog = journeyProgress(s);
                return (
                  <button key={s.id} onClick={() => {setSelShip(s.id);setRouteMode(true); if(tutorialPhase==='select') setTutorialPhase('depart');}}
                    className={`fleet-vessel-card w-full p-2 text-xs text-left ${isSel ? 'is-selected font-bold' : ''}`}>
                    <div className="flex justify-between items-center mb-1">
                      <span className="font-bold inline-flex items-center gap-1.5"><ShipIcon type={s.type} className="w-5 h-5" /> {s.name}</span>
                      <span className="text-xs opacity-75">{cargoN(s)}/{st2.capacity}</span>
                    </div>
                    <div className="flex justify-between opacity-80 mb-1">
                      <span>{s.isMoving?(s.booster?'⚡ 순항 보조':isStormed?'⛈️ 폭풍':'🔄 항해 중'):'⚓ 정박'}</span>
                      <span className={crewCnt===0?'text-red-300 font-bold':''}>
                        {crewCnt===0?'⚠️ 무승원':`👥 ${crewCnt}/${st2.maxCrew}`}
                      </span>
                    </div>
                    {s.isMoving && <div className="mb-1">
                      <div className="flex justify-between text-xs opacity-70 mb-0.5"><span>항해 {Math.round(prog)}%</span><span>{eta(s)}</span></div>
                      <div className="w-full bg-black bg-opacity-30 rounded-full h-1"><div className={`${s.booster?'bg-yellow-400':isStormed?'bg-purple-400':'bg-blue-400'} rounded-full h-1`} style={{width:`${prog}%`}}/></div>
                    </div>}
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1"><span className="text-xs opacity-60 w-4">⛽</span><div className="flex-1 bg-black bg-opacity-30 rounded-full h-1.5"><div className={`${gaugeColor(fuel)} rounded-full h-1.5`} style={{width:`${fuel}%`}}/></div><span className={`text-xs ${gaugeText(fuel)} w-6 text-right`}>{fuel}%</span></div>
                      <div className="flex items-center gap-1"><span className="text-xs opacity-60 w-4">🔧</span><div className="flex-1 bg-black bg-opacity-30 rounded-full h-1.5"><div className={`${gaugeColor(hull)} rounded-full h-1.5`} style={{width:`${hull}%`}}/></div><span className={`text-xs ${gaugeText(hull)} w-6 text-right`}>{hull}%</span></div>
                    </div>
                  </button>
                );
              })}
            </div>
            {showBuy&&atPort&&(
              <div className="mt-2 border-t border-gold pt-2 space-y-1.5 max-h-56 overflow-y-auto">
                <div className="text-xs text-gold font-bold">{PORTS[portKey].name}에서 판매</div>
                {(PORT_SHIPS[portKey]||[]).map(tk => {
                  const t=SHIP_TYPES[tk];
                  return <button key={tk} onClick={() => buySh(tk)} className="w-full text-left p-2 rounded bg-ocean-dark border border-gold hover:bg-ocean-blue text-xs">
                    <div className="flex justify-between gap-2"><span className="font-bold text-gold inline-flex items-center gap-1.5"><ShipIcon type={tk} className="w-6 h-6" /> {t.name}</span><span className="text-yellow-300">{t.cost.toLocaleString()}금</span></div>
                    <div className="text-gray-400">{t.desc}</div>
                    <div className="text-gray-500 mt-0.5">적재 {t.baseCapacity} | 최대 승원 {t.maxCrew}</div>
                  </button>;
                })}
              </div>
            )}
          </div>

          {/* 선택 배 상세 */}
          {cur && (
            <div className="card flex-1 min-h-0 flex flex-col">
              <div className="flex items-center justify-between mb-1.5">
                <div className="text-sm font-bold text-gold inline-flex items-center gap-1.5"><ShipIcon type={cur.type} className="w-6 h-6" /> {cur.name}</div>
                <button onClick={() => setRouteMode(!routeMode)} className={`px-2 py-0.5 rounded text-xs font-bold inline-flex items-center gap-1 ${routeMode?'bg-gold text-ocean-dark animate-pulse':'bg-ocean-blue text-gray-300 hover:text-gold'}`}>{routeMode?'🎯 목적지 선택중':<><UiIcon name="compass" className="w-4 h-4" /> 목적지</>}</button>
              </div>
              <div className="ship-status-hero mb-2">
                <div className="flex items-center gap-3">
                  <div className="ship-status-emblem flex-shrink-0">
                    <ShipIcon type={cur.type} className="w-20 h-20" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-xs text-sky-200 font-bold truncate">{SHIP_TYPES[cur.type].name}</div>
                    <div className="text-[11px] text-gray-400 truncate">{atPort ? `${PORTS[portKey]?.name || '항구'} 정박` : cur.isMoving ? `항해 ${Math.round(journeyProgress(cur))}%` : '대기 중'}</div>
                    <div className="mt-2 grid grid-cols-3 gap-1.5">
                      <div className="ship-stat-chip"><span>연료</span><b>{Math.floor(cur.fuel ?? 100)}%</b></div>
                      <div className="ship-stat-chip"><span>내구</span><b>{Math.floor(cur.hull ?? 100)}%</b></div>
                      <div className="ship-stat-chip"><span>화물</span><b>{cargoN(cur)}/{st.capacity}</b></div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="fleet-trade-flow mb-2" aria-label="fleet trade flow">
                <div className="fleet-trade-steps">
                  {fleetTradeFlow.steps.map((step) => (
                    <span key={step.id} className={`fleet-trade-step is-${step.state}`}>
                      <span>{step.label}</span>
                    </span>
                  ))}
                </div>
                <div className="fleet-trade-actions">
                  <span className="fleet-trade-summary" title={fleetTradeFlow.summary}>{fleetTradeFlow.summary}</span>
                  <button
                    type="button"
                    className="fleet-trade-back"
                    onClick={() => {
                      if (routeMode) setRouteMode(false);
                      else if (showMarket) setShowMarket(false);
                    }}
                    disabled={fleetTradeFlow.backAction.id === 'keep-selection'}
                  >
                    {fleetTradeFlow.backAction.label}
                  </button>
                  <button
                    type="button"
                    className="fleet-trade-primary"
                    onClick={() => {
                      if (fleetTradeFlow.primaryAction.id === 'open-market') { setShowPortPrice(null); setSelectedPortRes(null); setShowMarket(true); }
                      if (fleetTradeFlow.primaryAction.id === 'choose-route') setRouteMode(true);
                      if (fleetTradeFlow.primaryAction.id === 'review-route') setShowInfo(true);
                    }}
                    disabled={fleetTradeFlow.primaryAction.id === 'select-fleet' || fleetTradeFlow.primaryAction.id === 'confirm-route'}
                  >
                    {fleetTradeFlow.primaryAction.label}
                  </button>
                </div>
                <div className="fleet-trade-result-cue" aria-label="항해 복귀 브리핑">
                  <span><b>현재 상태</b>{fleetTradeFlow.resultCue.cause}</span>
                  <span><b>손익</b>{fleetTradeFlow.resultCue.delta}</span>
                  <span><b>다음 행동</b>{fleetTradeFlow.resultCue.nextAction}</span>
                </div>
              </div>
              <div className="flex gap-0.5 mb-2">
                {[['info','현황'],['crew','승무원'],['cargo','화물'],['upgrade','강화'],['mission','임무']].map(([k,l]) => (
                  <button key={k} onClick={() => setTab(k)} className={`flex-1 py-0.5 rounded text-xs font-bold ${tab===k?'bg-gold text-ocean-dark':'bg-ocean-blue hover:bg-ocean-light'}`}>{l}</button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                {tab==='info' && (
                  <div className="space-y-2">
                    <div className="bg-ocean-dark rounded p-2.5 text-xs space-y-1.5">
                      <div className="flex justify-between"><span>함선</span><span className="text-gold font-bold">{SHIP_TYPES[cur.type].name}</span></div>
                      <div className="flex justify-between"><span>위치</span><span className="text-gold font-bold">{atPort?`${PORTS[portKey].country} ${PORTS[portKey].name}`:'항해 중'}</span></div>
                      {cur.isMoving&&<>
                        <div className="flex justify-between"><span>도착 예정</span><span className={`font-bold ${cur.booster?'text-yellow-300':'text-blue-300'}`}>{cur.booster?'⚡':'⏳'} {eta(cur)}</span></div>
                        <div>
                          <div className="flex justify-between mb-0.5"><span>진행도</span><span className="text-blue-300">{Math.round(journeyProgress(cur))}%</span></div>
                          <div className="w-full bg-ocean-blue rounded-full h-2"><div className={`${cur.booster?'bg-yellow-400':'bg-blue-400'} rounded-full h-2 transition-all`} style={{width:`${journeyProgress(cur)}%`}}/></div>
                        </div>
                        {cur.stormUntil&&Date.now()<cur.stormUntil&&<div className="text-purple-400 font-bold">⛈️ 폭풍우 영향 중! 속도 60% 감소</div>}
                      </>}
                      {(() => {
                          const w = st.weather;
                          const wCrew = gs.crew.filter(c => c.shipId===cur.id && c.favoriteWeather===st.weatherId);
                          const effPct = Math.round((w.speedMult-1)*100);
                          const fuelPct = Math.round((w.fuelMult-1)*100);
                          return (
                            <div className={`rounded px-1 py-0.5 ${wCrew.length>0?'bg-yellow-900/40 border border-yellow-600/40':''}`}>
                              <div className="flex justify-between items-center">
                                <span>날씨</span>
                                <span className="font-bold">{w.icon} {w.name}</span>
                              </div>
                              <div className="text-xs text-gray-400 text-right">{effPct>=0?`+${effPct}`:effPct}% 속도{fuelPct!==0?` / 연료${fuelPct>0?'+':''}${fuelPct}%`:''}{w.hullDmg>0?' / 내구↓':''}</div>
                              {wCrew.length>0&&<div className="text-xs text-yellow-300 font-bold">★ {wCrew.map(c=>c.name).join(', ')} 날씨 보너스 +40%</div>}
                            </div>
                          );
                        })()}
                      <div className="flex justify-between"><span>승무원</span><span className={st.crewCnt===0?'text-red-400 font-bold':'text-gold'}>{st.crewCnt===0?'⚠️ 없음 (출항 불가)':`${st.crewCnt}/${st.maxCrew}명`}</span></div>
                      <div className="flex justify-between"><span>화물</span><span className="text-gold">{cargoN(cur)}/{st.capacity}</span></div>
                      <div>
                        <div className="flex justify-between mb-0.5"><span>⛽ 연료</span><span className={gaugeText(cur.fuel??100)}>{Math.floor(cur.fuel??100)}%</span></div>
                        <div className="w-full bg-ocean-blue rounded-full h-1.5"><div className={`${gaugeColor(cur.fuel??100)} rounded-full h-1.5`} style={{width:`${cur.fuel??100}%`}}/></div>
                      </div>
                      <div>
                        <div className="flex justify-between mb-0.5"><span>🔧 내구도</span><span className={gaugeText(cur.hull??100)}>{Math.floor(cur.hull??100)}%{st.totalRepair>0&&<span className="text-green-400 ml-1">(🛠️자동수리)</span>}</span></div>
                        <div className="w-full bg-ocean-blue rounded-full h-1.5"><div className={`${gaugeColor(cur.hull??100)} rounded-full h-1.5`} style={{width:`${cur.hull??100}%`}}/></div>
                      </div>
                    </div>
                    {cur.isMoving&&(
                      <div className="bg-ocean-dark rounded p-2 space-y-1.5">
                        <button onClick={() => toggleBooster()} disabled={(cur.fuel??100)<20&&!cur.booster}
                          className={`w-full px-2 py-1.5 rounded text-xs font-bold border transition-all ${cur.booster?'bg-yellow-500 text-gray-900 border-yellow-300 animate-pulse':(cur.fuel??100)>=20?'bg-orange-900 hover:bg-orange-700 text-orange-200 border border-orange-700':'bg-gray-800 text-gray-500 border-gray-700 cursor-not-allowed'}`}>
                          ⚡ {cur.booster?'순항 보조 ON — 클릭해서 해제':(cur.fuel??100)>=20?'순항 보조 (연료+50%, 속도+20%)':'순항 보조 불가 (연료 20% 필요)'}
                        </button>
                      </div>
                    )}
                  </div>
                )}
                {tab==='crew'&&(!atPort?portGuard('승무원 관리'):(
                  <div className="space-y-3">
                    {/* 탑승 승무원 */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-bold text-gold">탑승 ({gs.crew.filter(c=>c.shipId===cur.id).length}/{st.maxCrew})</span>
                        <span className="text-xs text-green-400">🛠️ 수리력 {st.totalRepair}</span>
                      </div>
                      {gs.crew.filter(c=>c.shipId===cur.id).length===0
                        ?<div className="text-xs text-red-400 text-center py-2 border border-red-800 rounded">⚠️ 승무원 없음 — 출항 불가</div>
                        :gs.crew.filter(c=>c.shipId===cur.id).map(c => (
                          <div key={c.id} className="bg-ocean-dark border border-gray-700 rounded-lg p-2 mb-1.5">
                            <div className="flex items-start justify-between mb-1.5">
                              <div>
                                <CrewSprite row={c.name==='마르코'?0:1} paused={paused} label="선원 초상" className="crew-card-portrait" />
                                <span className={`font-bold text-sm ${rarityColor(c.rarity)}`}>{c.name}</span>
                                {c.label&&<div className={`text-xs ${rarityColor(c.rarity)} opacity-80`}>{c.label}</div>}
                                {c.specialty&&<div className="text-blue-400 text-xs">{c.specialty==='any'?'🌐 전항로 특화':`${REGION_STYLE[c.specialty]?.icon||''} ${REGION_STYLE[c.specialty]?.label} 특화`}</div>}
                                {c.favoriteWeather&&(()=>{const fw=WEATHER_TYPES[c.favoriteWeather];const active=st.weatherId===c.favoriteWeather;return<div className={`text-xs font-bold ${active?'text-yellow-300':'text-gray-500'}`}>{fw.icon} {fw.name} 특화{active?' ★+40%':''}</div>;})()}
                              </div>
                              <div className="flex flex-col gap-1 ml-2 flex-shrink-0">
                                {RARITY_ORDER.indexOf(c.rarity) < 3 && (
                                  <button onClick={() => upgradeCrew(c.id)} className="text-blue-300 text-xs px-1.5 py-0.5 border border-blue-800 rounded whitespace-nowrap" title={`${UPGRADE_GEM_COST[c.rarity]} 보석으로 등급 업`}>
                                    <CurrencyPill type="gem" value={UPGRADE_GEM_COST[c.rarity]} compact /> ↑
                                  </button>
                                )}
                                <button onClick={() => unassign(c.id)} className="text-red-400 hover:text-red-300 text-xs px-1.5 py-0.5 border border-red-900 rounded">하선</button>
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                              {[['항법',c.navigation,'bg-blue-500'],['거래',c.trading,'bg-yellow-500'],['스태미나',c.stamina,'bg-green-500'],['수리',c.repair,'bg-orange-500'],['사기',c.morale||0,'bg-pink-500'],['전투',c.combat||0,'bg-red-500'],['연료',c.fuelEff||0,'bg-cyan-500'],['내구',c.hullEff||0,'bg-lime-500'],['선적',c.logistics||0,'bg-violet-500']].map(([label,val,color])=>(
                                <div key={label} className="flex items-center gap-1">
                                  <span className="text-xs text-gray-500 w-9 flex-shrink-0">{label}</span>
                                  <div className="flex-1 bg-gray-800 rounded-full h-1.5"><div className={`${color} rounded-full h-1.5`} style={{width:`${val}%`}}/></div>
                                  <span className="text-xs text-gray-400 w-5 text-right">{val}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                    </div>
                    {/* 미배치 승무원 */}
                    {gs.crew.filter(c=>!c.shipId).length>0&&(
                      <div>
                        <div className="text-xs font-bold text-yellow-400 mb-1.5">⚠️ 미배치</div>
                        {gs.crew.filter(c=>!c.shipId).map(c => (
                          <div key={c.id} className="bg-ocean-dark border border-yellow-900 rounded-lg p-2 mb-1.5">
                            <div className="flex items-start justify-between mb-1.5">
                              <div>
                                <CrewSprite row={c.name==='마르코'?0:1} paused={paused} label="선원 초상" className="crew-card-portrait" />
                                <span className={`font-bold text-sm ${rarityColor(c.rarity)}`}>{c.name}</span>
                                {c.label&&<div className={`text-xs ${rarityColor(c.rarity)} opacity-80`}>{c.label}</div>}
                                {c.specialty&&<div className="text-blue-400 text-xs">{c.specialty==='any'?'🌐 전항로 특화':`${REGION_STYLE[c.specialty]?.icon||''} ${REGION_STYLE[c.specialty]?.label} 특화`}</div>}
                                {c.favoriteWeather&&(()=>{const fw=WEATHER_TYPES[c.favoriteWeather];const active=getShipWeather(cur)===c.favoriteWeather;return<div className={`text-xs font-bold ${active?'text-yellow-300':'text-gray-500'}`}>{fw.icon} {fw.name} 특화{active?' ★+40%':''}</div>;})()}
                              </div>
                              <div className="flex flex-col gap-1 ml-2 flex-shrink-0">
                                <div className="flex gap-1">
                                  <button onClick={() => assign(c.id,cur.id)} className="text-green-400 text-xs px-1.5 py-0.5 border border-green-800 rounded">탑승</button>
                                  <button onClick={() => dismiss(c.id)} className="text-red-400 text-xs px-1.5 py-0.5 border border-red-900 rounded">해고</button>
                                </div>
                                {RARITY_ORDER.indexOf(c.rarity) < 3 && (
                                  <button onClick={() => upgradeCrew(c.id)} className="text-blue-300 text-xs px-1.5 py-0.5 border border-blue-800 rounded whitespace-nowrap">
                                    <CurrencyPill type="gem" value={UPGRADE_GEM_COST[c.rarity]} compact /> 등급 ↑
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                              {[['항법',c.navigation,'bg-blue-500'],['거래',c.trading,'bg-yellow-500'],['스태미나',c.stamina,'bg-green-500'],['수리',c.repair,'bg-orange-500'],['사기',c.morale||0,'bg-pink-500'],['전투',c.combat||0,'bg-red-500'],['연료',c.fuelEff||0,'bg-cyan-500'],['내구',c.hullEff||0,'bg-lime-500'],['선적',c.logistics||0,'bg-violet-500']].map(([label,val,color])=>(
                                <div key={label} className="flex items-center gap-1">
                                  <span className="text-xs text-gray-500 w-9 flex-shrink-0">{label}</span>
                                  <div className="flex-1 bg-gray-800 rounded-full h-1.5"><div className={`${color} rounded-full h-1.5`} style={{width:`${val}%`}}/></div>
                                  <span className="text-xs text-gray-400 w-5 text-right">{val}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {/* 모집 가능 */}
                    <div>
                      <div className="flex justify-between items-center mb-1.5">
                        <span className="text-xs font-bold text-gold">모집 가능</span>
                        <button onClick={refreshCrew} className="text-xs text-gray-400 hover:text-gold border border-gray-700 rounded px-1.5 py-0.5">🔄 500금</button>
                      </div>
                      {gs.availableCrew.map(c => {
                        // 이 배에 배치 시 속도 변화 미리보기
                        const onBoard = gs.crew.filter(cc=>cc.shipId===cur.id);
                        const curNavSum = onBoard.reduce((a,cc)=>a+cc.navigation,0);
                        const newNavAvg = (curNavSum + c.navigation) / (onBoard.length + 1);
                        const curNavAvg = onBoard.length ? curNavSum / onBoard.length : 50;
                        const t2 = SHIP_TYPES[cur.type];
                        const fm = (cur.fuel??100)<30?0.5:(cur.fuel??100)<60?0.75:1.0;
                        const curSpd = t2.baseSpeed*SAILING_PACE_MULT*(1+(curNavAvg-50)/200+cur.upgrades.speed*0.15)*fm;
                        const newSpd = t2.baseSpeed*SAILING_PACE_MULT*(1+(newNavAvg-50)/200+cur.upgrades.speed*0.15)*fm;
                        const spdDiff = ((newSpd-curSpd)/Math.max(curSpd,0.0001)*100);
                        const canAfford = gs.gold >= c.hireCost;
                        return (
                          <div key={c.id} className="bg-ocean-dark border border-gray-700 rounded-lg p-2 mb-1.5">
                            <div className="flex items-start justify-between mb-1.5">
                              <div>
                                <CrewSprite row={c.name==='마르코'?0:1} paused={paused} label="선원 초상" className="crew-card-portrait" />
                                <span className={`font-bold text-sm ${rarityColor(c.rarity)}`}>{c.name}</span>
                                {c.label&&<div className={`text-xs ${rarityColor(c.rarity)} opacity-80`}>{c.label}</div>}
                                {c.specialty&&<div className="text-blue-400 text-xs">{c.specialty==='any'?'🌐 전항로 특화':`${REGION_STYLE[c.specialty]?.icon||''} ${REGION_STYLE[c.specialty]?.label} 특화`}</div>}
                                {c.favoriteWeather&&(()=>{const fw=WEATHER_TYPES[c.favoriteWeather];const active=getShipWeather(cur)===c.favoriteWeather;return<div className={`text-xs font-bold ${active?'text-yellow-300':'text-gray-500'}`}>{fw.icon} {fw.name} 특화{active?' ★+40%':''}</div>;})()}
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-1.5">
                              {[['항법',c.navigation+(c.navBonus||0),'bg-blue-500'],['거래',c.trading+(c.tradeBonus||0),'bg-yellow-500'],['스태미나',c.stamina,'bg-green-500'],['수리',c.repair,'bg-orange-500'],['사기',c.morale||0,'bg-pink-500'],['전투',c.combat||0,'bg-red-500'],['연료',c.fuelEff||0,'bg-cyan-500'],['내구',c.hullEff||0,'bg-lime-500'],['선적',c.logistics||0,'bg-violet-500']].map(([label,val,color])=>(
                                <div key={label} className="flex items-center gap-1">
                                  <span className="text-xs text-gray-500 w-9 flex-shrink-0">{label}</span>
                                  <div className="flex-1 bg-gray-800 rounded-full h-1.5"><div className={`${color} rounded-full h-1.5`} style={{width:`${Math.min(100,val)}%`}}/></div>
                                  <span className="text-xs text-gray-400 w-5 text-right">{Math.min(100,val)}</span>
                                </div>
                              ))}
                            </div>
                            {Math.abs(spdDiff) >= 0.5 && (
                              <div className={`text-xs mb-1.5 ${spdDiff>0?'text-green-400':'text-red-400'}`}>
                                배치 시 속도 {spdDiff>0?'▲ +':'▼ '}{Math.abs(spdDiff).toFixed(1)}%
                              </div>
                            )}
                            <button onClick={() => hireCrew(c.id)}
                              className={`w-full py-1 rounded text-xs font-bold border transition-colors ${canAfford?'bg-yellow-900 hover:bg-yellow-700 text-yellow-200 border-yellow-700':'bg-gray-800 text-gray-600 border-gray-700 cursor-not-allowed'}`}>
                              {canAfford?`⚓ 고용 ${c.hireCost.toLocaleString()}금`:`❌ 금 부족 (${c.hireCost.toLocaleString()}금)`}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {tab==='cargo'&&(
                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <span className="text-xs font-bold text-gold">화물 인벤토리</span>
                      {atPort&&cargoN(cur)>0&&<span className="text-xs text-green-400 font-bold">예상 {cargoSellTotal(cur,portKey).toLocaleString()}금</span>}
                    </div>
                    <div className="rounded-lg border border-gold/25 bg-black/25 p-2">
                      <div className="mb-2 flex items-center justify-between text-[11px] text-gray-400">
                        <span>슬롯형 보관함</span>
                        <span><b className="text-gold">{cargoN(cur)}</b> / {st.capacity}</span>
                      </div>
                      {renderCargoInventory(cur, st.capacity)}
                    </div>
                    {atPort&&cargoN(cur)>0&&<button onClick={() => { setShowPortPrice(null); setSelectedPortRes(null); setShowMarket(true); }} className="w-full mt-2 py-1.5 rounded text-xs font-bold bg-green-900 hover:bg-green-700 text-green-200 border border-green-600">🏪 시장 (판매/매입)</button>}
                  </div>
                )}
                {tab==='mission'&&(
                  <div className="space-y-2">
                    <div className="flex gap-0.5">
                      {[['daily','일일목표'],['quest','퀘스트'],['delivery','배달']].map(([k,l])=>(
                        <button key={k} onClick={()=>setMissionSubTab(k)}
                          className={`flex-1 py-0.5 rounded text-xs font-bold ${missionSubTab===k?'bg-gold text-ocean-dark':'bg-ocean-blue hover:bg-ocean-light'}`}>{l}</button>
                      ))}
                    </div>
                    {missionSubTab==='daily'&&(
                      <div className="space-y-1.5">
                        <div className="text-xs text-gray-500 text-right">리셋: {dailyCountdown}</div>
                        {dailyGoals.map(g => {
                          const pct = Math.min(100,(g.progress/g.target)*100);
                          const pt = g.type==='dg_gold'?`${Math.floor(g.progress).toLocaleString()}/${g.target.toLocaleString()}금`:`${g.progress}/${g.target}`;
                          return (
                            <div key={g.id} className={`rounded-lg p-2.5 border ${g.completed?'border-green-600 bg-green-950':'border-gray-700 bg-ocean-dark'}`}>
                              <div className="flex justify-between items-start mb-1">
                                <span className={`font-bold text-xs ${g.completed?'text-green-400':'text-yellow-300'}`}>{g.completed?'✅ ':''}{g.title}</span>
                                <span className="text-xs text-yellow-200 ml-2 whitespace-nowrap">+{g.rewardGold.toLocaleString()}금{g.rewardGems?` +${g.rewardGems}💎`:''}</span>
                              </div>
                              <div className="text-xs text-gray-400 mb-1.5">{g.desc}</div>
                              <div className="flex items-center gap-2">
                                <div className="flex-1 bg-ocean-blue rounded-full h-1.5"><div className={`${g.completed?'bg-green-400':'bg-yellow-400'} rounded-full h-1.5`} style={{width:`${pct}%`}}/></div>
                                <span className="text-xs text-yellow-300 font-bold whitespace-nowrap">{pt}</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    {missionSubTab==='quest'&&(
                      <div className="space-y-1.5">
                        {gs.activeQuests.length>0&&(
                          <div>
                            <div className="text-xs font-bold text-gold mb-1">진행 중 ({gs.activeQuests.length}/3)</div>
                            {gs.activeQuests.map(q=>{
                              const pct=q.type==='trade'||q.type==='deliver'?Math.min(100,(q.progress/q.target)*100):q.visitedPorts?Math.min(100,(q.visitedPorts.length/q.target)*100):0;
                              return (
                                <div key={q.id} className={`rounded-lg p-2.5 border mb-1 ${q.completed?'border-green-600 bg-green-950':'border-yellow-900 bg-ocean-dark'}`}>
                                  <div className="flex justify-between items-start mb-1">
                                    <span className={`font-bold text-xs ${q.completed?'text-green-400':'text-gold'}`}>{q.completed?'✅ ':''}{q.title}</span>
                                    <span className="text-xs text-yellow-200 ml-2">+{q.rewardGold.toLocaleString()}금</span>
                                  </div>
                                  <div className="text-xs text-gray-400 mb-1.5">{q.desc}</div>
                                  <div className="flex items-center gap-2">
                                    <div className="flex-1 bg-ocean-blue rounded-full h-1.5"><div className={`${q.completed?'bg-green-400':'bg-gold'} rounded-full h-1.5`} style={{width:`${pct}%`}}/></div>
                                    <button onClick={()=>dismissQuest(q.id)} className="text-red-500 text-xs hover:text-red-300">✕</button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div className="text-xs font-bold text-gold mb-1">수주 가능</div>
                        {!pricesReady
                          ? <div className="text-xs text-gray-400 text-center py-2 flex items-center justify-center gap-1"><span className="animate-spin inline-block">⏳</span> 로딩 중...</div>
                          : gs.availableQuests.length===0
                          ? <div className="text-center py-4 px-2">
                              <div className="text-xl mb-1">📋</div>
                              <div className="text-xs text-gray-400 leading-relaxed">현재 퀘스트 없음.<br/>항구 정박 시 갱신됩니다.</div>
                            </div>
                          : gs.availableQuests.map(q=>(
                            <div key={q.id} className="rounded-lg p-2.5 border border-gray-700 bg-ocean-dark mb-1.5">
                              <div className="flex justify-between items-start mb-1">
                                <span className="font-bold text-xs text-gold">{q.title}</span>
                                <span className="text-xs text-yellow-200 ml-2">+{q.rewardGold.toLocaleString()}금{q.rewardGems?` +${q.rewardGems}💎`:''}</span>
                              </div>
                              <div className="text-xs text-gray-400 mb-1.5">{q.desc}</div>
                              <button onClick={()=>acceptQuest(q.id)} disabled={gs.activeQuests.length>=3}
                                className="px-2 py-0.5 rounded text-xs font-bold bg-gold text-ocean-dark hover:bg-yellow-300 disabled:bg-gray-700 disabled:text-gray-500">
                                {gs.activeQuests.length>=3?'슬롯 가득':'수주'}
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                    {missionSubTab==='delivery'&&(
                      <div className="space-y-1.5">
                        {(gs.activeDeliveries||[]).filter(d=>!d.completed).length>0&&(
                          <div>
                            <div className="text-xs font-bold text-blue-400 mb-1">🚚 진행 중</div>
                            {(gs.activeDeliveries||[]).filter(d=>!d.completed).map(d=>(
                              <div key={d.id} className="rounded-lg p-2.5 border border-blue-800 bg-blue-950 mb-1.5">
                                <div className="flex justify-between items-start mb-0.5">
                                  <span className="font-bold text-xs text-blue-300 inline-flex items-center gap-1"><ResourceIcon res={d.resource} className="w-5 h-5" /> {d.resource} ×{d.qty}</span>
                                  <span className="text-xs text-yellow-200">+{d.reward.toLocaleString()}금</span>
                                </div>
                                <div className="text-xs text-gray-400">{d.npc} | {d.fromPortName} → {d.toPortName}</div>
                                <div className="text-xs text-blue-400 mt-1">📍 {d.toPortName}에서 판매 시 완료</div>
                              </div>
                            ))}
                          </div>
                        )}
                        {!atPort
                          ?<div className="text-xs text-gray-500 text-center py-4">⚓ 항구에 정박해야 의뢰를 볼 수 있습니다.</div>
                          :(gs.portDeliveries?.[portKey]||[]).length===0
                          ?<div className="text-xs text-gray-500 text-center py-4">이 항구에 배달 의뢰가 없습니다.</div>
                          :(
                            <div>
                              <div className="text-xs font-bold text-gold mb-1">📋 {PORTS[portKey].name} 의뢰</div>
                              {(gs.portDeliveries[portKey]||[]).map(d=>(
                                <div key={d.id} className="rounded-lg p-2.5 border border-gray-700 bg-ocean-dark mb-1.5">
                                  <div className="flex justify-between items-start mb-0.5">
                                    <span className="font-bold text-xs text-gold inline-flex items-center gap-1"><ResourceIcon res={d.resource} className="w-5 h-5" /> {d.resource} ×{d.qty}</span>
                                    <span className="text-xs text-yellow-200">+{d.reward.toLocaleString()}금</span>
                                  </div>
                                  <div className="text-xs text-gray-400 mb-0.5">의뢰인: {d.npc}</div>
                                  <div className="text-xs text-gray-400 mb-1.5">목적지: 📍 {d.toPortName}</div>
                                  <button onClick={()=>acceptDelivery(d.id,portKey)}
                                    className="px-2 py-0.5 rounded text-xs font-bold bg-blue-700 hover:bg-blue-500 text-white border border-blue-500">
                                    📦 수락 (+{d.qty}개 적재)
                                  </button>
                                </div>
                              ))}
                            </div>
                          )
                        }
                      </div>
                    )}
                  </div>
                )}
                {tab==='upgrade'&&(!atPort?portGuard('업그레이드'):(
                  <div className="space-y-2">
                    {[{k:'speed',l:'⛵ 돛',b:2000},{k:'cargo',l:'📦 화물칸',b:1500},{k:'crew',l:'🛏️ 선원숙소',b:1000}].map(({k,l,b}) => {
                      const lv=cur.upgrades[k], cost=b*(lv+1);
                      const preview = k==='speed'
                        ? { cur:`항속 +${lv*15}%`, next:`+${(lv+1)*15}%` }
                        : k==='cargo'
                        ? { cur:`적재 ${st.capacity}개`, next:`${st.capacity+25}개` }
                        : { cur:`승무원 최대 ${st.maxCrew}명`, next:`${Math.min(14,st.maxCrew+1)}명` };
                      return <div key={k} className="bg-ocean-dark rounded p-2">
                        <div className="flex justify-between items-center mb-0.5"><span className="text-xs font-bold text-gold">{l}</span><span className="text-xs text-gray-400">Lv.{lv}/5</span></div>
                        <div className="flex items-center gap-1.5 mb-1">
                          <span className="text-xs text-gray-500">{preview.cur}</span>
                          {lv<5&&<><span className="text-xs text-gray-600">→</span><span className="text-xs text-emerald-400 font-bold">{preview.next}</span></>}
                        </div>
                        <div className="flex gap-0.5 mb-1.5">{[0,1,2,3,4].map(i=><div key={i} className={`flex-1 h-1.5 rounded ${i<lv?'bg-gold':'bg-ocean-blue'}`}/>)}</div>
                        {lv<5?<button onClick={()=>upgrade(cur.id,k)} className="w-full button-gold text-xs py-0.5">업그레이드 ({cost.toLocaleString()}금)</button>:<div className="text-xs text-center text-gold">✨ 최대</div>}
                      </div>;
                    })}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default function PioneerApp(){
  const [session,setSession]=useState(null);
  const [save,setSave]=useState(()=>readLobbySave(localStorage,Object.keys(SHIP_TYPES)));
  const [error,setError]=useState('');
  const startNew=()=>{
    try{localStorage.removeItem('pioneer_save');setSession({initialSave:null});}
    catch{setError('저장 기록을 초기화하지 못했습니다. 다시 시도해 주세요.');}
  };
  const continueVoyage=()=>{
    const latest=readLobbySave(localStorage,Object.keys(SHIP_TYPES));
    setSave(latest);
    if(latest.kind==='valid')setSession({initialSave:latest.data});
  };
  if(DEMO_MODE)return <OceanTycoon />;
  if(session)return <OceanTycoon initialSave={session.initialSave} />;
  return <PioneerLobby save={save} onNew={startNew} onContinue={continueVoyage} error={error} />;
}

