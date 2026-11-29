export interface LatLon {
  latitude: number;
  longitude: number;
}

/**
 * Parses a PostGIS geography/geometry Point value returned by PostgREST.
 * Supports GeoJSON ({ coordinates: [lon, lat] }), WKT/EWKT strings, and EWKB hex strings.
 */
export function parsePostgisPoint(raw: unknown): LatLon | null {
  if (!raw) return null;

  if (typeof raw === 'object' && raw !== null) {
    const maybe = raw as { coordinates?: unknown; lat?: unknown; lon?: unknown; lng?: unknown };
    if (Array.isArray(maybe.coordinates) && maybe.coordinates.length >= 2) {
      const lon = Number(maybe.coordinates[0]);
      const lat = Number(maybe.coordinates[1]);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return { latitude: lat, longitude: lon };
      }
    }
    if (typeof maybe.lat === 'number' && typeof (maybe.lon ?? maybe.lng) === 'number') {
      return { latitude: maybe.lat, longitude: Number(maybe.lon ?? maybe.lng) };
    }
    return null;
  }

  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();

  // WKT / EWKT: POINT(lon lat) or SRID=4326;POINT(lon lat)
  const wktMatch = /POINT\s*\(\s*([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s*\)/i.exec(
    trimmed
  );
  if (wktMatch) {
    const lon = Number(wktMatch[1]);
    const lat = Number(wktMatch[2]);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return { latitude: lat, longitude: lon };
    }
  }

  // EWKB / WKB hex string
  if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length >= 42) {
    try {
      const byteLength = trimmed.length / 2;
      const bytes = new Uint8Array(byteLength);
      for (let i = 0; i < byteLength; i++) {
        bytes[i] = Number.parseInt(trimmed.slice(i * 2, i * 2 + 2), 16);
      }
      const view = new DataView(bytes.buffer);
      const littleEndian = view.getUint8(0) === 1;
      const typeInt = view.getUint32(1, littleEndian);
      const hasSrid = (typeInt & 0x20000000) !== 0;
      const baseType = typeInt & 0xff;
      if (baseType !== 1) return null; // Not a Point
      const coordOffset = hasSrid ? 9 : 5;
      if (byteLength < coordOffset + 16) return null;
      const lon = view.getFloat64(coordOffset, littleEndian);
      const lat = view.getFloat64(coordOffset + 8, littleEndian);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return { latitude: lat, longitude: lon };
      }
    } catch {
      return null;
    }
  }

  return null;
}

export function formatPointToEwkt(latitude: number, longitude: number): string {
  return `SRID=4326;POINT(${longitude} ${latitude})`;
}

/**
 * Great-circle distance in meters between two WGS84 points.
 */
export function haversineDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
