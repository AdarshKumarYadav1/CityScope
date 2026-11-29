import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { buildPinPickerHtml } from './leafletHtml';

export interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  tileUrl: string;
  tileAttribution: string;
  onPinSettled: (lat: number, lon: number) => void;
}

export function LocationPickerMap({
  latitude,
  longitude,
  tileUrl,
  tileAttribution,
  onPinSettled,
}: LocationPickerMapProps) {
  const webViewRef = useRef<WebView<Record<string, unknown>>>(null);
  const initialCoordsRef = useRef({ latitude, longitude });
  const [mapLoading, setMapLoading] = useState(true);

  const html = useMemo(
    () =>
      buildPinPickerHtml({
        latitude: initialCoordsRef.current.latitude,
        longitude: initialCoordsRef.current.longitude,
        tileUrl,
        tileAttribution,
        isWebIframe: false,
      }),
    [tileUrl, tileAttribution]
  );

  useEffect(() => {
    webViewRef.current?.injectJavaScript(
      `if (window.setPinFromNative) { window.setPinFromNative(${latitude}, ${longitude}); } true;`
    );
  }, [latitude, longitude]);

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as {
        type?: string;
        latitude?: number;
        longitude?: number;
      };
      if (
        payload.type === 'pinSettled' &&
        typeof payload.latitude === 'number' &&
        typeof payload.longitude === 'number'
      ) {
        onPinSettled(payload.latitude, payload.longitude);
      }
    } catch {
      // Ignore malformed WebView messages
    }
  }

  return (
    <View className="h-60 rounded-lg overflow-hidden border border-border bg-border-subtle relative">
      <WebView<Record<string, unknown>>
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html }}
        onMessage={handleMessage}
        onLoadEnd={() => setMapLoading(false)}
        javaScriptEnabled
        domStorageEnabled
        className="flex-1"
      />
      {mapLoading ? (
        <View className="absolute inset-0 items-center justify-center bg-background/80">
          <ActivityIndicator size="small" color="#0f172a" />
        </View>
      ) : null}
    </View>
  );
}
