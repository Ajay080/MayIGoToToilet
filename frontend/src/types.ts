export interface Toilet {
  id: number;
  external_id: string;
  name: string | null;
  lat: number;
  lon: number;
  tags: Record<string, string> | null;
  wheelchair: boolean | null;
  fee: boolean | null;
  opening_hours: string | null;
  distance_meters: number | null;
}
