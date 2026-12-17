/**
 * Zero-budget embedded OpenStreetMap preview using OSM public embed iframe (no paid Maps API keys).
 */
export const OpenStreetMapPreview = ({
  coords,
  label = 'Pickup Location',
  heightClass = 'h-52',
  className = '',
}) => {
  const valid =
    Array.isArray(coords) &&
    coords.length === 2 &&
    Number.isFinite(Number(coords[0])) &&
    Number.isFinite(Number(coords[1]));

  const lng = valid ? Number(coords[0]) : 80.648;
  const lat = valid ? Number(coords[1]) : 16.5062;
  const delta = 0.012;

  const bbox = `${(lng - delta).toFixed(5)},${(lat - delta).toFixed(5)},${(lng + delta).toFixed(5)},${(lat + delta).toFixed(5)}`;
  const embedSrc = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(5)},${lng.toFixed(5)}`;
  const externalUrl = `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lng.toFixed(5)}#map=15/${lat.toFixed(5)}/${lng.toFixed(5)}`;

  return (
    <div className={`rounded-lg overflow-hidden border border-outline-variant bg-surface ${className}`}>
      <iframe
        title={`OpenStreetMap preview for ${label}`}
        src={embedSrc}
        loading="lazy"
        className={`w-full ${heightClass} border-0`}
      />
      <div className="px-3 py-2 bg-surface-container-low border-t border-outline-variant flex items-center justify-between gap-2 text-label-sm">
        <span className="text-on-surface-variant truncate">
          OpenStreetMap ({lat.toFixed(4)}, {lng.toFixed(4)})
        </span>
        <a
          href={externalUrl}
          target="_blank"
          rel="noreferrer"
          className="text-primary font-label hover:underline shrink-0"
        >
          Open in OSM ↗
        </a>
      </div>
    </div>
  );
};

export default OpenStreetMapPreview;
