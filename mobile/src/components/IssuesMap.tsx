import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { buildIssuesMapHtml, type MapMarkerInput } from './leafletHtml';

export interface IssuesMapProps {
  centerLat: number;
  centerLon: number;
  tileUrl: string;
  tileAttribution: string;
  markers: MapMarkerInput[];
  selectedIssueId?: string | null;
  onSelectIssue: (issueId: string) => void;
}

export function IssuesMap({
  centerLat,
  centerLon,
  tileUrl,
  tileAttribution,
  markers,
  selectedIssueId,
  onSelectIssue,
}: IssuesMapProps) {
  const webViewRef = useRef<WebView<Record<string, unknown>>>(null);
  const initialCenterRef = useRef({ centerLat, centerLon });
  const initialMarkersRef = useRef(markers);
  const [mapLoading, setMapLoading] = useState(true);

  const html = useMemo(
    () =>
      buildIssuesMapHtml({
        centerLat: initialCenterRef.current.centerLat,
        centerLon: initialCenterRef.current.centerLon,
        tileUrl,
        tileAttribution,
        markers: initialMarkersRef.current,
        selectedIssueId,
        isWebIframe: false,
      }),
    [tileUrl, tileAttribution]
  );

  useEffect(() => {
    const payload = JSON.stringify(markers);
    const sel = JSON.stringify(selectedIssueId ?? null);
    webViewRef.current?.injectJavaScript(
      `if (window.updateIssuesData) { window.updateIssuesData(${payload}, ${sel}, ${centerLat}, ${centerLon}); } true;`
    );
  }, [markers, selectedIssueId, centerLat, centerLon]);

  function handleMessage(event: WebViewMessageEvent) {
    try {
      const payload = JSON.parse(event.nativeEvent.data) as { type?: string; issueId?: string };
      if (payload.type === 'selectIssue' && typeof payload.issueId === 'string') {
        onSelectIssue(payload.issueId);
      }
    } catch {
      // Ignore malformed WebView messages
    }
  }

  return (
    <View className="h-72 rounded-lg overflow-hidden border border-border bg-border-subtle relative">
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
