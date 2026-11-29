export interface MapMarkerInput {
  id: string;
  title: string;
  latitude: number;
  longitude: number;
  status: string;
  categoryLabel: string;
  supporterCount: number;
  isIndividual: boolean;
  privacyNoticeLabel: string;
}

const STATUS_HEX: Record<string, string> = {
  reported: '#6E7D78',
  verified: '#6478BD',
  assigned: '#7952A6',
  in_progress: '#D4A73C',
  resolved: '#286D67',
  rejected: '#E88D75',
};

export function buildPinPickerHtml(params: {
  latitude: number;
  longitude: number;
  tileUrl: string;
  tileAttribution: string;
  isWebIframe: boolean;
}): string {
  const safeTileUrl = JSON.stringify(params.tileUrl);
  const safeAttribution = JSON.stringify(params.tileAttribution);
  const postFn = params.isWebIframe
    ? 'window.parent.postMessage(payload, "*")'
    : 'window.ReactNativeWebView.postMessage(JSON.stringify(payload))';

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
    var map = L.map('map').setView([${params.latitude}, ${params.longitude}], 16);
    L.tileLayer(${safeTileUrl}, {
      maxZoom: 19,
      attribution: ${safeAttribution}
    }).addTo(map);

    var marker = L.marker([${params.latitude}, ${params.longitude}], { draggable: true }).addTo(map);

    function emitPin(latlng) {
      var payload = {
        type: 'pinSettled',
        latitude: latlng.lat,
        longitude: latlng.lng
      };
      ${postFn};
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

    window.addEventListener('message', function (ev) {
      if (ev.data && ev.data.type === 'setPin' && typeof ev.data.latitude === 'number' && typeof ev.data.longitude === 'number') {
        window.setPinFromNative(ev.data.latitude, ev.data.longitude);
      }
    });
  </script>
</body>
</html>`;
}

export function buildIssuesMapHtml(params: {
  centerLat: number;
  centerLon: number;
  tileUrl: string;
  tileAttribution: string;
  markers: MapMarkerInput[];
  selectedIssueId?: string | null;
  isWebIframe: boolean;
}): string {
  const safeTileUrl = JSON.stringify(params.tileUrl);
  const safeAttribution = JSON.stringify(params.tileAttribution);
  const safeMarkers = JSON.stringify(params.markers);
  const safeSelected = JSON.stringify(params.selectedIssueId ?? null);
  const safeStatusHex = JSON.stringify(STATUS_HEX);
  const postFn = params.isWebIframe
    ? 'window.parent.postMessage(payload, "*")'
    : 'window.ReactNativeWebView.postMessage(JSON.stringify(payload))';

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
    html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; font-family: -apple-system, BlinkMacSystemFont, sans-serif; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var STATUS_COLORS = ${safeStatusHex};
    var map = L.map('map').setView([${params.centerLat}, ${params.centerLon}], 13);
    L.tileLayer(${safeTileUrl}, {
      maxZoom: 19,
      attribution: ${safeAttribution}
    }).addTo(map);

    var layerGroup = L.layerGroup().addTo(map);

    function escapeHtml(str) {
      return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function renderMarkers(markers, selectedId) {
      layerGroup.clearLayers();
      for (var i = 0; i < markers.length; i++) {
        (function (m) {
          var color = STATUS_COLORS[m.status] || '#286D67';
          var isSel = selectedId && m.id === selectedId;
          var layer;
          if (m.isIndividual) {
            layer = L.circle([m.latitude, m.longitude], {
              radius: 450,
              color: color,
              weight: isSel ? 2.5 : 1.5,
              fillColor: color,
              fillOpacity: 0.18
            });
          } else {
            layer = L.circleMarker([m.latitude, m.longitude], {
              radius: isSel ? 10 : 7,
              color: isSel ? '#303D3A' : '#FFFDF8',
              weight: isSel ? 2.5 : 1.5,
              fillColor: color,
              fillOpacity: 0.9
            });
          }
          var html = '<div style="font-size:12px;min-width:160px;">' +
            '<div style="font-weight:700;color:#303D3A;margin-bottom:2px;">' + escapeHtml(m.title) + '</div>' +
            '<div style="color:#52615D;">' + escapeHtml(m.categoryLabel) + '</div>' +
            (m.isIndividual ? '<div style="color:#7A5714;font-size:11px;margin-top:2px;">' + escapeHtml(m.privacyNoticeLabel) + '</div>' : '') +
            '</div>';
          layer.bindPopup(html);
          layer.on('click', function () {
            var payload = { type: 'selectIssue', issueId: m.id };
            ${postFn};
          });
          layer.addTo(layerGroup);
        })(markers[i]);
      }
    }

    renderMarkers(${safeMarkers}, ${safeSelected});

    window.updateIssuesData = function (markers, selectedId, centerLat, centerLon) {
      renderMarkers(markers, selectedId);
      if (typeof centerLat === 'number' && typeof centerLon === 'number') {
        map.setView([centerLat, centerLon], map.getZoom());
      }
    };

    window.addEventListener('message', function (ev) {
      if (ev.data && ev.data.type === 'updateMarkers') {
        window.updateIssuesData(ev.data.markers || [], ev.data.selectedIssueId || null, ev.data.centerLat, ev.data.centerLon);
      }
    });
  </script>
</body>
</html>`;
}
