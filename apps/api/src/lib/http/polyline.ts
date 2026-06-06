// =============================================================
// apps/api/src/lib/http/polyline.ts
// AegisRoute — Google Encoded Polyline decoder
//
// Decodes the encoded polyline format used by OSRM (overview_polyline)
// and Google Directions API into a flat LatLng array.
//
// Spec: https://developers.google.com/maps/documentation/utilities/polylinealgorithm
// =============================================================

import type { LatLng } from '../../types/external/routing.js';

/**
 * Decode an encoded polyline string into an array of LatLng points.
 *
 * @param encoded  Encoded polyline string (precision 5 by default)
 * @param precision  Number of decimal places used during encoding (default 5)
 */
export function decodePolyline(encoded: string, precision = 5): LatLng[] {
  const factor = Math.pow(10, precision);
  const result: LatLng[] = [];

  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result_ = 0;
    let byte_: number;

    // Decode latitude
    do {
      byte_ = encoded.charCodeAt(index++) - 63;
      result_ |= (byte_ & 0x1f) << shift;
      shift += 5;
    } while (byte_ >= 0x20);

    const deltaLat = result_ & 1 ? ~(result_ >> 1) : result_ >> 1;
    lat += deltaLat;

    shift = 0;
    result_ = 0;

    // Decode longitude
    do {
      byte_ = encoded.charCodeAt(index++) - 63;
      result_ |= (byte_ & 0x1f) << shift;
      shift += 5;
    } while (byte_ >= 0x20);

    const deltaLng = result_ & 1 ? ~(result_ >> 1) : result_ >> 1;
    lng += deltaLng;

    result.push({
      lat: lat / factor,
      lng: lng / factor,
    });
  }

  return result;
}

/** Convert OSRM GeoJSON [lng, lat] coordinate pairs to LatLng */
export function geojsonCoordsToLatLng(coords: [number, number][]): LatLng[] {
  return coords.map(([lng, lat]) => ({ lat, lng }));
}
