import React, { useRef } from "react";
import { Autocomplete, useLoadScript } from "@react-google-maps/api";

// Module-level constant — prevents a new array reference on every render,
// which would cause @react-google-maps/api to warn about libraries config change.
const GOOGLE_LIBRARIES = ["places"];

function extractCity(addressComponents) {
  if (!Array.isArray(addressComponents)) return null;
  const byType = (types) => {
    const comp = addressComponents.find(c => Array.isArray(c.types) && c.types.some(t => types.includes(t)));
    return comp?.long_name || null;
  };

  // Common India fields:
  // - locality (city)
  // - administrative_area_level_2 (district-ish)
  // - postal_town
  return (
    byType(["locality"]) ||
    byType(["postal_town"]) ||
    byType(["administrative_area_level_2"]) ||
    byType(["administrative_area_level_1"]) ||
    null
  );
}

export default function PlacesAutocomplete({
  label,
  placeholder = "Search for a place...",
  onPlaceSelected,
  defaultValue = "",
}) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const { isLoaded, loadError } = useLoadScript({
    googleMapsApiKey: apiKey || "",
    libraries: GOOGLE_LIBRARIES,
  });

  const autocompleteRef = useRef(null);

  const handlePlaceChanged = () => {
    if (!autocompleteRef.current) return;
    const place = autocompleteRef.current.getPlace();
    if (!place || !place.geometry) return;

    const lat = place.geometry.location.lat();
    const lng = place.geometry.location.lng();
    const formatted_address = place.formatted_address || "";
    const place_id = place.place_id || "";
    const city = extractCity(place.address_components);

    onPlaceSelected?.({
      place_id,
      formatted_address,
      lat,
      lng,
      city,
    });
  };

  if (!apiKey) {
    return (
      <div className="mb-3">
        {label && <div className="block text-sm font-semibold mb-1.5" style={{ color: "#5C5C5C" }}>{label}</div>}
        <div className="text-sm" style={{ color: "#E63946" }}>
          Google Maps API key missing (`VITE_GOOGLE_MAPS_API_KEY`).
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="mb-3">
        {label && <div className="block text-sm font-semibold mb-1.5" style={{ color: "#5C5C5C" }}>{label}</div>}
        <div className="text-sm" style={{ color: "#E63946" }}>Failed to load Google Places.</div>
      </div>
    );
  }

  if (!isLoaded) {
    return (
      <div className="mb-3">
        {label && <div className="block text-sm font-semibold mb-1.5" style={{ color: "#5C5C5C" }}>{label}</div>}
        <div className="text-sm" style={{ color: "#5C5C5C" }}>Loading location picker...</div>
      </div>
    );
  }

  return (
    <div className="mb-3">
      {label && <label className="block text-sm font-semibold mb-1.5" style={{ color: "#9A9A94" }}>{label}</label>}
      <Autocomplete
        onLoad={(ref) => { autocompleteRef.current = ref; }}
        onPlaceChanged={handlePlaceChanged}
        options={{
          fields: ["place_id", "formatted_address", "geometry", "address_components"],
        }}
      >
        <input
          type="text"
          placeholder={placeholder}
          defaultValue={defaultValue}
          className="w-full px-4 py-3 border-[1.5px] rounded-xl text-sm outline-none transition-all focus:ring-2 focus:ring-teal-100"
          style={{ borderColor: "#E8E6E1", background: "#FFFFFF" }}
        />
      </Autocomplete>
    </div>
  );
}

