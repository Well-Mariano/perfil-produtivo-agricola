import React, { useEffect, useRef } from 'react';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import GeoJSONLayer from '@arcgis/core/layers/GeoJSONLayer';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import GroupLayer from '@arcgis/core/layers/GroupLayer';
import MediaLayer from '@arcgis/core/layers/support/ImageElement';
import ArcGISMediaLayer from '@arcgis/core/layers/MediaLayer';
import ExtentAndRotationGeoreference from '@arcgis/core/layers/support/ExtentAndRotationGeoreference';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polygon from '@arcgis/core/geometry/Polygon';
import Extent from '@arcgis/core/geometry/Extent';
import UniqueValueRenderer from '@arcgis/core/renderers/UniqueValueRenderer';
import SimpleFillSymbol from '@arcgis/core/symbols/SimpleFillSymbol';
import PictureMarkerSymbol from '@arcgis/core/symbols/PictureMarkerSymbol';
import SimpleMarkerSymbol from '@arcgis/core/symbols/SimpleMarkerSymbol';
import TextSymbol from '@arcgis/core/symbols/TextSymbol';
import { Home as HomeIcon } from 'lucide-react';
import { fetchNortheastStatesGeoJson } from '../../services/ibgeGeoService';
import { NORTHEAST_STATES } from '../../data/fallbackStatesGeoJson';
import type { CropItem, MapImageStyle, NortheastUf } from '../../types/pam';

export interface StateLeaderInfo {
  uf: NortheastUf;
  ufName: string;
  crop: CropItem;
  productionTons: number;
  productionValueBRL: number;
  plantedAreaHa: number;
  harvestedAreaHa: number;
  yieldKgHa: number;
}

interface NortheastLeadersMapProps {
  leadersByState: Record<NortheastUf, StateLeaderInfo | undefined>;
  selectedState: NortheastUf | 'ALL';
  onSelectState: (uf: NortheastUf | 'ALL') => void;
  imageStyle: MapImageStyle;
}

function geoJsonGeometryToArcGISPolygon(geometry: GeoJSON.Geometry): Polygon | null {
  if (geometry.type === 'Polygon') {
    return new Polygon({
      rings: geometry.coordinates,
      spatialReference: { wkid: 4326 },
    });
  }
  if (geometry.type === 'MultiPolygon') {
    const rings: number[][][] = [];
    geometry.coordinates.forEach((poly) => {
      poly.forEach((ring) => rings.push(ring));
    });
    return new Polygon({
      rings,
      spatialReference: { wkid: 4326 },
    });
  }
  return null;
}

export const NortheastLeadersMap: React.FC<NortheastLeadersMapProps> = ({
  leadersByState,
  selectedState,
  onSelectState,
  imageStyle,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<MapView | null>(null);
  const mapRef = useRef<ArcGISMap | null>(null);
  const geoLayerRef = useRef<GeoJSONLayer | null>(null);
  const photoGroupsRef = useRef<GroupLayer | null>(null);
  const badgesLayerRef = useRef<GraphicsLayer | null>(null);
  const statePolygonsRef = useRef<Record<string, Polygon>>({});
  const fullExtentRef = useRef<Extent | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const isReadyRef = useRef(false);

  // Always keep latest props accessible inside async view.when() callbacks
  const leadersRef = useRef(leadersByState);
  leadersRef.current = leadersByState;
  const selectedRef = useRef(selectedState);
  selectedRef.current = selectedState;
  const imageStyleRef = useRef(imageStyle);
  imageStyleRef.current = imageStyle;
  const onSelectRef = useRef(onSelectState);
  onSelectRef.current = onSelectState;

  const buildBorderAndFillRenderer = (
    curSelected: NortheastUf | 'ALL',
    curImageStyle: MapImageStyle
  ) => {
    const uniqueValueInfos = NORTHEAST_STATES.map((st) => {
      const isSelected = curSelected === st.uf;
      const isDimmed = curSelected !== 'ALL' && !isSelected;

      if (curImageStyle === 'fill') {
        return {
          value: st.uf,
          symbol: new SimpleFillSymbol({
            color: isDimmed ? [255, 255, 255, 0.55] : [255, 255, 255, 0.01],
            outline: {
              color: isSelected ? '#1F4E37' : '#FFFFFF',
              width: isSelected ? 3.2 : 1.6,
            },
          }),
        };
      }

      return {
        value: st.uf,
        symbol: new SimpleFillSymbol({
          color: isDimmed ? `${st.color}66` : st.color,
          outline: {
            color: isSelected ? '#1F4E37' : '#FFFFFF',
            width: isSelected ? 2.8 : 1.4,
          },
        }),
      };
    });

    return new UniqueValueRenderer({
      field: 'uf',
      defaultSymbol: new SimpleFillSymbol({
        color: curImageStyle === 'fill' ? [255, 255, 255, 0.01] : '#E2E8F0',
        outline: { color: '#FFFFFF', width: 1.2 },
      }),
      uniqueValueInfos,
    });
  };

  const syncClippedPhotoLayers = (
    curLeaders: Record<NortheastUf, StateLeaderInfo | undefined>,
    curImageStyle: MapImageStyle
  ) => {
    const rootGroup = photoGroupsRef.current;
    if (!rootGroup) return;
    rootGroup.removeAll();

    if (curImageStyle !== 'fill') {
      rootGroup.visible = false;
      return;
    }

    rootGroup.visible = true;

    NORTHEAST_STATES.forEach((st) => {
      const polygon = statePolygonsRef.current[st.uf];
      const leader = curLeaders[st.uf];
      if (!polygon || !leader?.crop.imageUrl || !polygon.extent) return;

      const maskLayer = new GraphicsLayer({
        graphics: [
          new Graphic({
            geometry: polygon,
            symbol: new SimpleFillSymbol({
              color: '#FFFFFF',
              outline: { width: 0 },
            }),
          }),
        ],
      });

      const paddedExtent = polygon.extent.clone().expand(1.04);

      const mediaLayer = new ArcGISMediaLayer({
        blendMode: 'source-atop',
        source: [
          new MediaLayer({
            image: leader.crop.imageUrl,
            georeference: new ExtentAndRotationGeoreference({
              extent: paddedExtent,
            }),
          }),
        ],
      });

      const stateGroup = new GroupLayer({
        title: `Foto-${st.uf}`,
        layers: [maskLayer, mediaLayer],
      });

      rootGroup.add(stateGroup);
    });
  };

  const syncBadgesAndLabels = (
    curLeaders: Record<NortheastUf, StateLeaderInfo | undefined>,
    curSelected: NortheastUf | 'ALL',
    curImageStyle: MapImageStyle
  ) => {
    const layer = badgesLayerRef.current;
    if (!layer) return;
    layer.removeAll();

    NORTHEAST_STATES.forEach((st) => {
      const leader = curLeaders[st.uf];
      const point = new Point({ longitude: st.center[0], latitude: st.center[1] });
      const isSelected = curSelected === st.uf;
      const isDimmed = curSelected !== 'ALL' && !isSelected;

      if (curImageStyle === 'badge' && leader?.crop.imageUrl) {
        layer.add(
          new Graphic({
            geometry: point,
            attributes: { uf: st.uf },
            symbol: new SimpleMarkerSymbol({
              style: 'circle',
              size: isSelected ? 36 : 28,
              color: isSelected ? '#2E6B4E' : '#FFFFFF',
              outline: {
                color: isSelected ? '#1F4E37' : '#2E6B4E',
                width: isSelected ? 2.5 : 1.5,
              },
            }),
          })
        );

        layer.add(
          new Graphic({
            geometry: point,
            attributes: { uf: st.uf },
            symbol: new PictureMarkerSymbol({
              url: leader.crop.imageUrl,
              width: isSelected ? 26 : 20,
              height: isSelected ? 26 : 20,
            }),
          })
        );
      }

      layer.add(
        new Graphic({
          geometry: point,
          attributes: { uf: st.uf },
          symbol: new TextSymbol({
            text: st.uf,
            color: isDimmed ? '#475569' : '#0F172A',
            haloColor: '#FFFFFF',
            haloSize: 2.2,
            yoffset: curImageStyle === 'badge' ? -21 : 0,
            font: {
              family: 'Inter',
              size: isSelected ? 12.5 : 10.5,
              weight: 'bold',
            },
          }),
        })
      );
    });
  };

  const handleResetHome = () => {
    onSelectRef.current('ALL');
    const view = viewRef.current;
    if (!view || view.destroyed) return;
    if (fullExtentRef.current) {
      view.goTo(fullExtentRef.current.clone().expand(1.12), { duration: 400 }).catch(() => {});
    } else {
      view.goTo({ center: [-41.2, -9.6], zoom: 4.5 }, { duration: 400 }).catch(() => {});
    }
  };

  // Initialize MapView reliably (waits for view.when() before adding layers so back-navigation never blanks!)
  useEffect(() => {
    let cancelled = false;
    isReadyRef.current = false;
    statePolygonsRef.current = {};
    fullExtentRef.current = null;
    if (!containerRef.current) return;

    const photoGroups = new GroupLayer({ title: 'Fotos por Estado' });
    const badgesLayer = new GraphicsLayer({ title: 'Selos e Siglas' });
    photoGroupsRef.current = photoGroups;
    badgesLayerRef.current = badgesLayer;

    const map = new ArcGISMap({
      layers: [photoGroups, badgesLayer],
    });
    mapRef.current = map;

    const view = new MapView({
      container: containerRef.current,
      map,
      center: [-41.2, -9.6],
      zoom: 4.5,
      background: {
        color: '#D8F0FF',
      },
      constraints: {
        minZoom: 4,
        maxZoom: 8,
        snapToZoom: false,
        rotationEnabled: false,
      },
      ui: {
        components: ['zoom'],
      },
    });
    viewRef.current = view;

    const clickHandle = view.on('click', async (event) => {
      const hit = await view.hitTest(event);
      const match = hit.results.find(
        (r): r is __esri.GraphicHit =>
          r.type === 'graphic' && Boolean(r.graphic?.attributes?.uf)
      );
      if (match) {
        onSelectRef.current(match.graphic.attributes.uf as NortheastUf);
      } else {
        onSelectRef.current('ALL');
      }
    });

    const moveHandle = view.on('pointer-move', async (event) => {
      const hit = await view.hitTest(event);
      const hasFeature = hit.results.some(
        (r) => r.type === 'graphic' && Boolean(r.graphic?.attributes?.uf)
      );
      if (containerRef.current) {
        containerRef.current.style.cursor = hasFeature ? 'pointer' : 'default';
      }
    });

    const bootstrap = async () => {
      try {
        const [geojson] = await Promise.all([
          fetchNortheastStatesGeoJson(),
          view.when(),
        ]);
        if (cancelled || view.destroyed) return;

        const polyMap: Record<string, Polygon> = {};
        let combinedExtent: Extent | null = null;
        for (const f of geojson.features) {
          const uf = String(f.properties?.uf ?? '');
          const poly = geoJsonGeometryToArcGISPolygon(f.geometry);
          if (uf && poly) {
            polyMap[uf] = poly;
            if (poly.extent) {
              combinedExtent = combinedExtent
                ? combinedExtent.union(poly.extent)
                : poly.extent.clone();
            }
          }
        }
        statePolygonsRef.current = polyMap;
        fullExtentRef.current = combinedExtent;

        const blob = new Blob([JSON.stringify(geojson)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;

        const geoLayer = new GeoJSONLayer({
          url,
          title: 'Estados do Nordeste',
          outFields: ['*'],
          renderer: buildBorderAndFillRenderer(selectedRef.current, imageStyleRef.current),
        });

        geoLayerRef.current = geoLayer;
        map.add(geoLayer, 1);

        isReadyRef.current = true;
        syncClippedPhotoLayers(leadersRef.current, imageStyleRef.current);
        syncBadgesAndLabels(leadersRef.current, selectedRef.current, imageStyleRef.current);

        await geoLayer.when().catch(() => {});
        if (cancelled || view.destroyed) return;

        if (selectedRef.current !== 'ALL') {
          const poly = polyMap[selectedRef.current];
          if (poly?.extent) {
            view.goTo(poly.extent.clone().expand(1.45), { animate: false }).catch(() => {});
          }
        } else if (combinedExtent) {
          view.goTo(combinedExtent.clone().expand(1.12), { animate: false }).catch(() => {});
        }
      } catch {
        // ignore aborted initialization during fast unmount
      }
    };

    bootstrap();

    return () => {
      cancelled = true;
      isReadyRef.current = false;
      clickHandle.remove();
      moveHandle.remove();
      view.destroy();
      viewRef.current = null;
      mapRef.current = null;
      geoLayerRef.current = null;
      photoGroupsRef.current = null;
      badgesLayerRef.current = null;
      statePolygonsRef.current = {};
      fullExtentRef.current = null;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Re-sync layers and smooth zoom when selection, category leaders, or imageStyle changes
  useEffect(() => {
    if (!isReadyRef.current) return;

    if (geoLayerRef.current) {
      geoLayerRef.current.renderer = buildBorderAndFillRenderer(selectedState, imageStyle);
    }
    syncClippedPhotoLayers(leadersByState, imageStyle);
    syncBadgesAndLabels(leadersByState, selectedState, imageStyle);

    const view = viewRef.current;
    if (view && !view.destroyed) {
      if (selectedState !== 'ALL') {
        const poly = statePolygonsRef.current[selectedState];
        if (poly?.extent) {
          view.goTo(poly.extent.clone().expand(1.45), { duration: 450 }).catch(() => {});
        }
      } else if (fullExtentRef.current) {
        view.goTo(fullExtentRef.current.clone().expand(1.12), { duration: 450 }).catch(() => {});
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leadersByState, selectedState, imageStyle]);

  return (
    <div className="relative w-full h-full min-h-[520px] rounded-xl overflow-hidden border border-slate-200 bg-[#D8F0FF] shadow-sm">
      <div ref={containerRef} className="absolute inset-0 w-full h-full" />

      {/* Home Button ("Casinha") — returns to full Northeast extent & clears state selection */}
      <button
        type="button"
        onClick={handleResetHome}
        title="Voltar à posição inicial do mapa"
        aria-label="Voltar à posição inicial do mapa"
        className="absolute top-[88px] left-[15px] z-20 w-8 h-8 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300/80 rounded-[6px] shadow-[0_1px_4px_rgba(0,0,0,0.16)] flex items-center justify-center transition-colors"
      >
        <HomeIcon className="w-4 h-4" />
      </button>

      <div className="absolute bottom-2.5 left-2.5 z-10 bg-white/90 backdrop-blur-sm text-[11px] text-slate-600 px-2.5 py-1 rounded-md shadow-sm border border-slate-200/80 pointer-events-none">
        Clique em um estado para ver os detalhes • Malha IBGE local
      </div>
    </div>
  );
};
