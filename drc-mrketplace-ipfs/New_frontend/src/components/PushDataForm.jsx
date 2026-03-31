import { useEffect, useMemo, useState } from "react";
import {
  createDrc,
  getIndianDistricts,
  getIndianDistrictsByName,
  getIndianHierarchyByStateName,
  getIndianStates,
  getIndianTalukas,
  getIndianTalukasByName,
  getIndianVillages,
  getIndianVillagesByName,
  uploadDocument,
  uploadImage
} from "../api";
import { locationHierarchy, stateOptions as fallbackStateOptions } from "../data/locationHierarchy";

const initialForm = {
  state: "Select State",
  city: "Select City",
  tehsil: "Select Tehsil",
  village: "Select Village / Ward",
  khasraNumber: "",
  katauniDetails: "",
  dakhilKharij: "",
  geotagLocation: "",
  mapFile: null,
  recordOfRights: null,
  saleDeed: null,
  ownershipProof: null,
  otherDocuments: null
};

const initialUploads = {
  mapFile: { status: "idle", hash: "", name: "" },
  recordOfRights: { status: "idle", hash: "", name: "" },
  saleDeed: { status: "idle", hash: "", name: "" },
  ownershipProof: { status: "idle", hash: "", name: "" },
  otherDocuments: { status: "idle", hash: "", name: "" }
};

function getUploadLabel(baseLabel, uploadState) {
  if (uploadState.status === "uploading") return `${baseLabel} Submitting...`;
  if (uploadState.status === "submitted") return `${baseLabel} Submitted`;
  return baseLabel;
}

async function retryLocationRequest(requestFn, attempts = 3, delayMs = 400) {
  let lastError = null;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await requestFn();
    } catch (error) {
      lastError = error;
      if (attempt < attempts) {
        await new Promise((resolve) => window.setTimeout(resolve, delayMs));
      }
    }
  }

  throw lastError;
}

export default function PushDataForm({ token, onPushed }) {
  const [form, setForm] = useState(initialForm);
  const [uploads, setUploads] = useState(initialUploads);
  const [status, setStatus] = useState("");
  const [geoStatus, setGeoStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [stateItems, setStateItems] = useState([]);
  const [districtItems, setDistrictItems] = useState([]);
  const [talukaItems, setTalukaItems] = useState([]);
  const [villageItems, setVillageItems] = useState([]);
  const [stateHierarchy, setStateHierarchy] = useState([]);
  const [locationError, setLocationError] = useState("");
  const [locationLoading, setLocationLoading] = useState({
    states: false,
    districts: false,
    talukas: false,
    villages: false
  });

  const selectedState = useMemo(
    () => stateItems.find((item) => item.name === form.state) || null,
    [form.state, stateItems]
  );
  const selectedDistrict = useMemo(
    () =>
      districtItems.find((item) => item.name === form.city) ||
      stateHierarchy.find((item) => item.districtName === form.city) ||
      null,
    [districtItems, form.city, stateHierarchy]
  );
  const selectedTehsil = useMemo(
    () =>
      talukaItems.find((item) => item.name === form.tehsil) ||
      selectedDistrict?.tehsils?.find((item) => item.tehsilName === form.tehsil) ||
      null,
    [form.tehsil, selectedDistrict, talukaItems]
  );

  const stateOptions = useMemo(() => {
    if (stateItems.length > 0) {
      return ["Select State", ...stateItems.map((item) => item.name)];
    }
    return fallbackStateOptions;
  }, [stateItems]);

  const cityOptions = useMemo(() => {
    if (stateHierarchy.length > 0) {
      return ["Select City", ...stateHierarchy.map((item) => item.districtName)];
    }
    if (districtItems.length > 0) {
      return ["Select City", ...districtItems.map((item) => item.name)];
    }
    if (form.state === "Select State") return ["Select City"];
    return ["Select City", ...Object.keys(locationHierarchy[form.state] || {})];
  }, [districtItems, form.state, stateHierarchy]);

  const tehsilOptions = useMemo(() => {
    if (selectedDistrict?.tehsils?.length > 0) {
      return ["Select Tehsil", ...selectedDistrict.tehsils.map((item) => item.tehsilName)];
    }
    if (talukaItems.length > 0) {
      return ["Select Tehsil", ...talukaItems.map((item) => item.name)];
    }
    if (form.state === "Select State" || form.city === "Select City") return ["Select Tehsil"];
    return ["Select Tehsil", ...Object.keys(locationHierarchy[form.state]?.[form.city] || {})];
  }, [form.city, form.state, selectedDistrict, talukaItems]);

  const villageOptions = useMemo(() => {
    if (selectedTehsil?.villages?.length > 0) {
      return ["Select Village / Ward", ...selectedTehsil.villages.map((item) => item.villageName)];
    }
    if (villageItems.length > 0) {
      return ["Select Village / Ward", ...villageItems.map((item) => item.name)];
    }
    if (
      form.state === "Select State" ||
      form.city === "Select City" ||
      form.tehsil === "Select Tehsil"
    ) {
      return ["Select Village / Ward"];
    }

    return [
      "Select Village / Ward",
      ...(locationHierarchy[form.state]?.[form.city]?.[form.tehsil] || [])
    ];
  }, [form.city, form.state, form.tehsil, selectedTehsil, villageItems]);

  useEffect(() => {
    let cancelled = false;

    async function loadHierarchy() {
      if (form.state === "Select State") {
        setStateHierarchy([]);
        return;
      }

      try {
        const hierarchy = await retryLocationRequest(
          () => getIndianHierarchyByStateName(form.state)
        );
        if (!cancelled) {
          setStateHierarchy(hierarchy?.districts || []);
          setDistrictItems([]);
          setTalukaItems([]);
          setVillageItems([]);
          setLocationError("");
        }
      } catch (error) {
        if (!cancelled) {
          setStateHierarchy([]);
          setLocationError(
            `Could not load full state hierarchy from the location API. ${error.message || ""}`.trim()
          );
        }
      }
    }

    loadHierarchy();
    return () => {
      cancelled = true;
    };
  }, [form.state]);

  const mapQuery = useMemo(() => {
    if (form.geotagLocation.trim()) {
      return form.geotagLocation.trim();
    }

    return [form.village, form.tehsil, form.city, form.state]
      .filter((value) => value && !value.startsWith("Select "))
      .join(", ");
  }, [form.city, form.geotagLocation, form.state, form.tehsil, form.village]);

  const mapEmbedUrl = mapQuery
    ? `https://www.google.com/maps?q=${encodeURIComponent(mapQuery)}&z=15&output=embed`
    : "";

  useEffect(() => {
    let cancelled = false;

    async function loadStates() {
      setLocationLoading((prev) => ({ ...prev, states: true }));
      try {
        const states = await retryLocationRequest(() => getIndianStates());
        if (!cancelled) {
          setStateItems(
            states.map((item) => ({
              id: item.stateCode,
              name: item.stateName,
              stateCode: item.stateCode
            }))
          );
          setLocationError("");
        }
      } catch (error) {
        if (!cancelled) {
          setLocationError(
            `Could not load states from the location API. Using fallback data. ${error.message || ""}`.trim()
          );
        }
      } finally {
        if (!cancelled) {
          setLocationLoading((prev) => ({ ...prev, states: false }));
        }
      }
    }

    loadStates();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadDistricts() {
      if (form.state === "Select State") {
        setDistrictItems([]);
        return;
      }
      if (stateHierarchy.length > 0) {
        setDistrictItems([]);
        return;
      }

      setLocationLoading((prev) => ({ ...prev, districts: true }));
      try {
        const districts = await retryLocationRequest(() =>
          selectedState?.stateCode
            ? getIndianDistricts(selectedState.stateCode)
            : getIndianDistrictsByName(form.state)
        );
        if (!cancelled) {
          setDistrictItems(
            districts.map((item) => ({
              id: item.districtCode,
              name: item.districtName,
              districtCode: item.districtCode
            }))
          );
          setLocationError("");
        }
      } catch (error) {
        if (!cancelled) {
          setDistrictItems([]);
          setLocationError(
            `Could not load districts from the location API. Showing fallback options where available. ${error.message || ""}`.trim()
          );
        }
      } finally {
        if (!cancelled) {
          setLocationLoading((prev) => ({ ...prev, districts: false }));
        }
      }
    }

    loadDistricts();
    return () => {
      cancelled = true;
    };
  }, [form.state, selectedState, stateHierarchy]);

  useEffect(() => {
    let cancelled = false;

    async function loadTalukas() {
      if (form.state === "Select State" || form.city === "Select City") {
        setTalukaItems([]);
        return;
      }
      if (selectedDistrict?.tehsils?.length > 0) {
        setTalukaItems([]);
        return;
      }

      setLocationLoading((prev) => ({ ...prev, talukas: true }));
      try {
        const talukas = await retryLocationRequest(() =>
          selectedState?.stateCode && selectedDistrict?.districtCode
            ? getIndianTalukas(selectedState.stateCode, selectedDistrict.districtCode)
            : getIndianTalukasByName({
                stateName: form.state,
                districtName: form.city
              })
        );
        if (!cancelled) {
          setTalukaItems(
            talukas.map((item) => ({
              id: item.tehsilCode,
              name: item.tehsilName,
              tehsilCode: item.tehsilCode
            }))
          );
          setLocationError("");
        }
      } catch (error) {
        if (!cancelled) {
          setTalukaItems([]);
          setLocationError(
            `Could not load tehsils from the location API. Showing fallback options where available. ${error.message || ""}`.trim()
          );
        }
      } finally {
        if (!cancelled) {
          setLocationLoading((prev) => ({ ...prev, talukas: false }));
        }
      }
    }

    loadTalukas();
    return () => {
      cancelled = true;
    };
  }, [form.city, form.state, selectedDistrict, selectedState]);

  useEffect(() => {
    let cancelled = false;

    async function loadVillages() {
      if (
        form.state === "Select State" ||
        form.city === "Select City" ||
        form.tehsil === "Select Tehsil"
      ) {
        setVillageItems([]);
        return;
      }
      if (selectedTehsil?.villages?.length > 0) {
        setVillageItems([]);
        return;
      }

      setLocationLoading((prev) => ({ ...prev, villages: true }));
      try {
        const villages = await retryLocationRequest(() =>
          selectedState?.stateCode && selectedDistrict?.districtCode && selectedTehsil?.tehsilCode
            ? getIndianVillages({
                stateCode: selectedState.stateCode,
                districtCode: selectedDistrict.districtCode,
                tehsilCode: selectedTehsil.tehsilCode
              })
            : getIndianVillagesByName({
                stateName: form.state,
                districtName: form.city,
                tehsilName: form.tehsil
              })
        );
        if (!cancelled) {
          setVillageItems(
            villages.map((item) => ({
              id: item.villageCode,
              name: item.villageName,
              villageCode: item.villageCode
            }))
          );
          setLocationError("");
        }
      } catch (error) {
        if (!cancelled) {
          setVillageItems([]);
          setLocationError(
            `Could not load villages/wards from the location API. Showing fallback options where available. ${error.message || ""}`.trim()
          );
        }
      } finally {
        if (!cancelled) {
          setLocationLoading((prev) => ({ ...prev, villages: false }));
        }
      }
    }

    loadVillages();
    return () => {
      cancelled = true;
    };
  }, [form.city, form.state, form.tehsil, selectedDistrict, selectedState, selectedTehsil]);

  function updateField(name, value) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  function handleStateChange(value) {
    setDistrictItems([]);
    setTalukaItems([]);
    setVillageItems([]);
    setStateHierarchy([]);
    setForm((prev) => ({
      ...prev,
      state: value,
      city: "Select City",
      tehsil: "Select Tehsil",
      village: "Select Village / Ward"
    }));
  }

  function handleCityChange(value) {
    setTalukaItems([]);
    setVillageItems([]);
    setForm((prev) => ({
      ...prev,
      city: value,
      tehsil: "Select Tehsil",
      village: "Select Village / Ward"
    }));
  }

  function handleTehsilChange(value) {
    setVillageItems([]);
    setForm((prev) => ({
      ...prev,
      tehsil: value,
      village: "Select Village / Ward"
    }));
  }

  async function handleFileUpload(fieldName, file, kind) {
    updateField(fieldName, file);
    setStatus("");

    if (!file) {
      setUploads((prev) => ({
        ...prev,
        [fieldName]: { status: "idle", hash: "", name: "" }
      }));
      return;
    }

    if (!token) {
      setStatus("Please login first.");
      return;
    }

    setUploads((prev) => ({
      ...prev,
      [fieldName]: { status: "uploading", hash: "", name: file.name }
    }));

    try {
      const hash = kind === "image" ? await uploadImage(file, token) : await uploadDocument(file, token);
      setUploads((prev) => ({
        ...prev,
        [fieldName]: { status: "submitted", hash, name: file.name }
      }));
    } catch (error) {
      setUploads((prev) => ({
        ...prev,
        [fieldName]: { status: "error", hash: "", name: file.name }
      }));
      setStatus(error.message || `Could not upload ${file.name}.`);
    }
  }

  function useCurrentLocation() {
    if (!navigator.geolocation) {
      setGeoStatus("Geolocation is not supported in this browser.");
      return;
    }

    setGeoLoading(true);
    setGeoStatus("");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const value = `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`;
        updateField("geotagLocation", value);
        setGeoStatus("Current location added to the map field.");
        setGeoLoading(false);
      },
      (error) => {
        setGeoStatus(error.message || "Could not fetch current location.");
        setGeoLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!token) {
      setStatus("Please login first.");
      return;
    }

    if (
      form.state === "Select State" ||
      form.city === "Select City" ||
      form.tehsil === "Select Tehsil" ||
      form.village === "Select Village / Ward"
    ) {
      setStatus("Please select state, city, tehsil and village/ward.");
      return;
    }
    if (!uploads.recordOfRights.hash) {
      setStatus("Record of Rights is required before creating DRC.");
      return;
    }
    if (!uploads.mapFile.hash) {
      setStatus("Please upload and submit the map file first.");
      return;
    }

    setBusy(true);
    setStatus("Submitting data to blockchain...");
    try {
      const payload = {
        zone: "Residential",
        fsi: 2.5,
        area: 1000,
        location: `${form.village}, ${form.tehsil}, ${form.city}, ${form.state}`,
        city: form.city,
        state: form.state,
        address: `Khasra: ${form.khasraNumber}; Katauni: ${form.katauniDetails}; Dakhil Kharij: ${form.dakhilKharij}; Geotag: ${form.geotagLocation}`,
        latitude: form.geotagLocation.includes(",") ? form.geotagLocation.split(",")[0].trim() : undefined,
        longitude: form.geotagLocation.includes(",") ? form.geotagLocation.split(",")[1]?.trim() : undefined,
        imageHash: uploads.mapFile.hash,
        documentHash: uploads.recordOfRights.hash
      };

      const res = await createDrc(payload, token);
      const drcId = res?.data?.drcId || "N/A";
      const txId = res?.data?.txId || "N/A";
      setStatus(`Success: DRC ${drcId} submitted. TxId: ${txId}`);
      setGeoStatus("");
      setForm(initialForm);
      setUploads(initialUploads);
      onPushed?.();
    } catch (err) {
      setStatus(`Error: ${err.message}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <h2>Push Data to Blockchain</h2>
      <form className="panel" onSubmit={handleSubmit}>
        {locationError ? <p className="status">{locationError}</p> : null}
        <div className="grid four">
          <select value={form.state} onChange={(e) => handleStateChange(e.target.value)} disabled={locationLoading.states}>
            {stateOptions.map((state) => (
              <option key={state}>{state}</option>
            ))}
          </select>
          <select value={form.city} onChange={(e) => handleCityChange(e.target.value)} disabled={form.state === "Select State" || locationLoading.districts}>
            {cityOptions.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <select value={form.tehsil} onChange={(e) => handleTehsilChange(e.target.value)} disabled={form.city === "Select City" || locationLoading.talukas}>
            {tehsilOptions.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <select value={form.village} onChange={(e) => updateField("village", e.target.value)} disabled={form.tehsil === "Select Tehsil" || locationLoading.villages}>
            {villageOptions.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </div>

        <div className="grid four">
          <input placeholder="Enter Khasra Number" value={form.khasraNumber} onChange={(e) => updateField("khasraNumber", e.target.value)} />
          <input placeholder="Enter Katauni Details" value={form.katauniDetails} onChange={(e) => updateField("katauniDetails", e.target.value)} />
          <input placeholder="Enter Dakhil Kharij Details" value={form.dakhilKharij} onChange={(e) => updateField("dakhilKharij", e.target.value)} />
          <label className={`file ${uploads.mapFile.status}`}>
            {getUploadLabel("Upload Map", uploads.mapFile)}
            <input type="file" accept="image/*" onChange={(e) => handleFileUpload("mapFile", e.target.files?.[0] || null, "image")} />
          </label>
        </div>

        <div className="geo-row">
          <input
            className="geo"
            placeholder="Geotag Location (lat,long or address)"
            value={form.geotagLocation}
            onChange={(e) => updateField("geotagLocation", e.target.value)}
          />
          <button type="button" className="secondary-button geo-button" onClick={useCurrentLocation} disabled={geoLoading}>
            {geoLoading ? "Locating..." : "Use Current Location"}
          </button>
        </div>

        {geoStatus ? <p className="geo-status">{geoStatus}</p> : null}

        <div className="map-preview">
          {mapEmbedUrl ? (
            <iframe
              className="map-frame"
              title="Google map preview"
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          ) : (
            <div className="fake-map">Enter an address or use current location to preview Google Maps</div>
          )}
        </div>

        <div className="upload-summary">
          {uploads.mapFile.name ? <span className="upload-chip">Map: {uploads.mapFile.name}</span> : null}
          {uploads.recordOfRights.name ? <span className="upload-chip">ROR: {uploads.recordOfRights.name}</span> : null}
          {uploads.saleDeed.name ? <span className="upload-chip">Sale Deed: {uploads.saleDeed.name}</span> : null}
          {uploads.ownershipProof.name ? <span className="upload-chip">Ownership Proof: {uploads.ownershipProof.name}</span> : null}
          {uploads.otherDocuments.name ? <span className="upload-chip">Other: {uploads.otherDocuments.name}</span> : null}
        </div>

        <h3>Upload Documents</h3>
        <div className="grid docs">
          <label className={`file ${uploads.recordOfRights.status}`}>
            {getUploadLabel("Upload ROR", uploads.recordOfRights)}
            <input type="file" onChange={(e) => handleFileUpload("recordOfRights", e.target.files?.[0] || null, "document")} />
          </label>
          <label className={`file ${uploads.saleDeed.status}`}>
            {getUploadLabel("Upload Sale Deed", uploads.saleDeed)}
            <input type="file" onChange={(e) => handleFileUpload("saleDeed", e.target.files?.[0] || null, "document")} />
          </label>
          <label className={`file ${uploads.ownershipProof.status}`}>
            {getUploadLabel("Upload Ownership Proof", uploads.ownershipProof)}
            <input type="file" onChange={(e) => handleFileUpload("ownershipProof", e.target.files?.[0] || null, "document")} />
          </label>
          <label className={`file ${uploads.otherDocuments.status}`}>
            {getUploadLabel("Upload Other Documents", uploads.otherDocuments)}
            <input type="file" onChange={(e) => handleFileUpload("otherDocuments", e.target.files?.[0] || null, "document")} />
          </label>
        </div>

        <div className="submit-wrap">
          <button className="submit" type="submit" disabled={busy}>
            {busy ? "Processing..." : "Submit Data to Blockchain"}
          </button>
        </div>

        {status && <p className="status">{status}</p>}
      </form>
    </div>
  );
}
