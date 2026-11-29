import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { buildPinPickerHtml } from './leafletHtml';
import type { LocationPickerMapProps } from './LocationPickerMap';

export function LocationPickerMap({
  latitude,
  longitude,
  tileUrl,
  tileAttribution,
  onPinSettled,
}: LocationPickerMapProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialCoordsRef = useRef({ latitude, longitude });
  const [mapLoading, setMapLoading] = useState(true);
  const onPinSettledRef = useRef(onPinSettled);
  onPinSettledRef.current = onPinSettled;

  const html = useMemo(
    () =>
      buildPinPickerHtml({
        latitude: initialCoordsRef.current.latitude,
        longitude: initialCoordsRef.current.longitude,
        tileUrl,
        tileAttribution,
        isWebIframe: true,
      }),
    [tileUrl, tileAttribution]
  );

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data as { type?: string; latitude?: number; longitude?: number } | null;
      if (
        data?.type === 'pinSettled' &&
        typeof data.latitude === 'number' &&
        typeof data.longitude === 'number'
      ) {
        onPinSettledRef.current(data.latitude, data.longitude);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'setPin', latitude, longitude },
      '*'
    );
  }, [latitude, longitude]);

  return (
    <View className="h-72 rounded-lg overflow-hidden border border-border bg-border-subtle relative">
      {createElement('iframe', {
        ref: iframeRef,
        srcDoc: html,
        title: 'Location Picker Map',
        onLoad: () => setMapLoading(false),
        style: { width: '100%', height: '100%', border: 'none', display: 'block' },
      })}
      {mapLoading ? (
        <View className="absolute inset-0 items-center justify-center bg-background/80">
          <ActivityIndicator size="small" color="#0f172a" />
        </View>
      ) : null}
    </View>
  );
}
