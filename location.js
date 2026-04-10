async function reverseGeocode(lat, lon) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json`;
    const res = await fetch(url, {
      headers: { "User-Agent": "InsuranceRiskAssessment/1.0" },
    });
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    const data = await res.json();
    return {
      display_name: data.display_name || "",
      city:
        data.address?.city ||
        data.address?.town ||
        data.address?.village ||
        "",
      state: data.address?.state || "",
      country: data.address?.country || "",
      postcode: data.address?.postcode || "",
    };
  } catch (err) {
    console.warn("Nominatim enrichment failed:", err.message);
    return {
      display_name: "",
      city: "",
      state: "",
      country: "",
      postcode: "",
    };
  }
}

async function getElevation(lat, lon) {
  try {
    const url = `https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    return data.elevation?.[0] ?? null;
  } catch (err) {
    console.warn("Elevation enrichment failed:", err.message);
    return null;
  }
}

async function lookupPincode(pincode) {
  try {
    const url = `https://api.postalpincode.in/pincode/${pincode}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`India Post API HTTP ${res.status}`);
    const data = await res.json();
    if (!data[0] || data[0].Status !== "Success" || !data[0].PostOffice?.length) {
      return null;
    }
    const offices = data[0].PostOffice;
    const primary = offices[0];
    const count = offices.length;

    // Classify zone from post office data
    let zone = "Suburban";
    if (primary.BranchType === "Head Post Office" && count > 1) {
      zone = "Urban";
    } else if (primary.BranchType === "Branch Post Office" && count === 1) {
      zone = "Rural";
    } else if (primary.BranchType === "Sub Post Office") {
      zone = "Suburban";
    }

    return {
      district: primary.District || "",
      state: primary.State || "",
      division: primary.Division || "",
      region: primary.Region || "",
      branchType: primary.BranchType || "",
      deliveryStatus: primary.DeliveryStatus || "",
      zone,
      postOfficeCount: count,
    };
  } catch (err) {
    console.warn("Pincode lookup failed:", err.message);
    return null;
  }
}

async function enrichLocation(lat, lon, pincode) {
  const tasks = [lookupPincode(pincode)];

  // GPS enrichment is optional — only if lat/lon are provided
  if (lat != null && lon != null && !isNaN(lat) && !isNaN(lon)) {
    tasks.push(reverseGeocode(lat, lon));
    tasks.push(getElevation(lat, lon));
  } else {
    tasks.push(Promise.resolve(null));
    tasks.push(Promise.resolve(null));
  }

  const [pincodeData, geo, elevation] = await Promise.all(tasks);
  return {
    display_name: geo?.display_name || "",
    city: geo?.city || "",
    state: geo?.state || "",
    country: geo?.country || "",
    postcode: geo?.postcode || "",
    elevation,
    pincode: pincodeData,
  };
}

module.exports = { enrichLocation };
