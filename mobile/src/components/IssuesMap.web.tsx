import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { buildIssuesMapHtml } from './leafletHtml';
import type { IssuesMapProps } from './IssuesMap';

export function IssuesMap({
  centerLat,
  centerLon,
  tileUrl,
  tileAttribution,
  markers,
  selectedIssueId,
  onSelectIssue,
}: IssuesMapProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const initialCenterRef = useRef({ centerLat, centerLon });
  const initialMarkersRef = useRef(markers);
  const [mapLoading, setMapLoading] = useState(true);
  const onSelectRef = useRef(onSelectIssue);
  onSelectRef.current = onSelectIssue;

  const html = useMemo(
    () =>
      buildIssuesMapHtml({
        centerLat: initialCenterRef.current.centerLat,
        centerLon: initialCenterRef.current.centerLon,
        tileUrl,
        tileAttribution,
        markers: initialMarkersRef.current,
        selectedIssueId,
        isWebIframe: true,
      }),
    [tileUrl, tileAttribution]
  );

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (iframeRef.current?.contentWindow && event.source !== iframeRef.current.contentWindow) {
        return;
      }
      const data = event.data as { type?: string; issueId?: string } | null;
      if (data?.type === 'selectIssue' && typeof data.issueId === 'string') {
        onSelectRef.current(data.issueId);
      }
    }
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, []);

  useEffect(() => {
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: 'updateMarkers',
        markers,
        selectedIssueId: selectedIssueId ?? null,
        centerLat,
        centerLon,
      },
      '*'
    );
  }, [markers, selectedIssueId, centerLat, centerLon]);

  return (
    <View className="h-80 rounded-lg overflow-hidden border border-border bg-border-subtle relative">
      {createElement('iframe', {
        ref: iframeRef,
        srcDoc: html,
        title: 'Nearby Issues Map',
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
