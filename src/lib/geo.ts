export type LatLng = { lat: number; lng: number };
export type ListingLocation = LatLng & { precision: "area"; source: "seller" };
export type PublicArea = {
  area_lat: number | null; area_lng: number | null;
  location_precision: string; location_source: string;
};

/** Only an explicitly published coarse area may reach the public map. */
export function locateListing(area?: Partial<PublicArea>): ListingLocation | null {
  if (area?.location_precision !== "area" || area.location_source !== "seller") return null;
  const {area_lat:lat,area_lng:lng}=area;
  if (typeof lat !== "number" || typeof lng !== "number" ||
      !Number.isInteger(lat*10) || !Number.isInteger(lng*10) ||
      lat<8 || lat>23.5 || lng<102 || lng>117) return null;
  return {lat,lng,precision:"area",source:"seller"};
}

/** Khoảng cách đường chim bay (km). */
export function distanceKm(p: LatLng, q: LatLng): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(q.lat - p.lat) / 2) ** 2 +
    Math.cos(rad(p.lat)) * Math.cos(rad(q.lat)) * Math.sin(rad(q.lng - p.lng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
