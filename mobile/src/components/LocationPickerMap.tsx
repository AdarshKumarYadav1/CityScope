import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

interface LocationPickerMapProps {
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

  // Leaflet 1.9.4 pinned from CDN (keeps binary/CSS assets out of the JS bundle
  // while working in Expo Go on any device with tile network access).
  const html = useMemo(() => {
    const safeTileUrl = JSON.stringify(tileUrl);
    const safeAttribution = JSON.stringify(tileAttribution);
    const initLat = initialCoordsRef.current.latitude;
    const initLon = initialCoordsRef.current.longitude;

    return `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link
    rel="stylesheet"
    href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
    integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
    crossorigin=""
  />
  <script
    src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
    integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
    crossorigin=""
  ></script>
  <style>
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var map = L.map('map').setView([${initLat}, ${initLon}], 16);
    L.tileLayer(${safeTileUrl}, {
      maxZoom: 19,
      attribution: ${safeAttribution}
    }).addTo(map);

    var marker = L.marker([${initLat}, ${initLon}], { draggable: true }).addTo(map);

    function emitPin(latlng) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'pinSettled',
        latitude: latlng.lat,
        longitude: latlng.lng
      }));
    }

    marker.on('dragend', function () {
      emitPin(marker.getLatLng());
    });

    map.on('click', function (e) {
      marker.setLatLng(e.latlng);
      emitPin(e.latlng);
    });

    window.setPinFromNative = function (lat, lon) {
      marker.setLatLng([lat, lon]);
      map.setView([lat, lon], Math.max(map.getZoom(), 16));
    };
  </script>
</body>
</html>`;
  }, [tileUrl, tileAttribution]);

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
