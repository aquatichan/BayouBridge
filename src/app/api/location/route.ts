// Fixed upstreams. Never forward a household name, case ID or document.
async function lookup(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8500),
    cache: "no-store",
  });
  if (!response.ok) throw Error("Lookup failed");
  const data = await response.json();
  if (data.error || data.remark) throw Error("Incomplete result");
  return data;
}

export async function POST(req: Request) {
  if (req.headers.get("sec-fetch-site") === "cross-site")
    return Response.json({}, { status: 403 });
  const body = await req.json().catch(() => null);
  const q = body?.address;
  if (typeof q === "string" && q.trim().length >= 5 && q.length <= 200) {
    const query = new URLSearchParams({
      SingleLine: q,
      f: "json",
      maxLocations: "5",
      sourceCountry: "USA",
    });
    try {
      const data = await lookup(
        "https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/findAddressCandidates?" +
          query,
      );
      return Response.json(
        data.candidates.map(
          (c: { address: string; location: { x: number; y: number } }) => ({
            label: c.address,
            x: c.location.x,
            y: c.location.y,
          }),
        ),
      );
    } catch {
      return Response.json({ error: "Esri" }, { status: 502 });
    }
  }
  const x = body?.x,
    y = body?.y;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > 180 ||
    Math.abs(y) > 85
  )
    return Response.json({}, { status: 400 });
  const zone = new URLSearchParams({
    geometry: x + "," + y,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "FLD_ZONE,ZONE_SUBTY",
    returnGeometry: "false",
    f: "json",
  });
  const near = new URLSearchParams({
    geometry: x + "," + y,
    geometryType: "esriGeometryPoint",
    distance: "4000",
    units: "esriSRUnit_Meter",
    inSR: "4326",
    outSR: "4326",
    outFields: "USER_Facility_Name",
    where: "1=1",
    returnGeometry: "true",
    f: "json",
  });
  const results = await Promise.allSettled([
    lookup(
      "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query?" +
        zone,
    ).then((d) =>
      d.features.map(
        (f: { attributes: { FLD_ZONE: string; ZONE_SUBTY: string } }) =>
          [f.attributes.FLD_ZONE, f.attributes.ZONE_SUBTY]
            .filter(Boolean)
            .join(" · "),
      ),
    ),
    lookup(
      `https://geocoding.geo.census.gov/geocoder/geographies/coordinates?x=${x}&y=${y}&benchmark=Public_AR_Current&vintage=Current_Current&format=json`,
    ).then((d) =>
      Object.entries(d.result.geographies)
        .filter(([k]) => k.includes("Congressional Districts"))
        .flatMap(([, rows]) => (rows as { NAME: string }[]).map((r) => r.NAME)),
    ),
    lookup(
      "https://services2.arcgis.com/FiaPA4ga0iQKduv3/arcgis/rest/services/Medicare_Hospitals/FeatureServer/0/query?" +
        near,
    ).then((d) =>
      d.features.map(
        (f: {
          attributes: { USER_Facility_Name: string };
          geometry: { x: number; y: number };
        }) => ({
          name: f.attributes.USER_Facility_Name,
          lat: f.geometry.y,
          lon: f.geometry.x,
        }),
      ),
    ),
  ]);
  const [zones, district, services] = results.map((r) =>
    r.status === "fulfilled" ? r.value : null,
  );
  return Response.json({ zones, district, services });
}
