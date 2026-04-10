require("dotenv").config();
const express = require("express");
const cors = require("cors");
const path = require("path");
const { orchestrate } = require("./agents");
const { sendEmail } = require("./email");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.static(path.join(__dirname, "public")));

// Validate case input
function validateCase(data) {
  const errors = [];
  if (!data.case_id) errors.push("case_id is required");
  if (!["Property", "Vehicle", "User"].includes(data.asset_type)) errors.push("asset_type must be Property, Vehicle, or User");
  if (!data.description) errors.push("description is required");
  if (!data.location) errors.push("location is required");
  if (!data.pincode) errors.push("pincode is required");
  if (!data.email) errors.push("email is required");

  // Coerce past_claims
  data.past_claims = parseInt(data.past_claims, 10);
  if (isNaN(data.past_claims)) data.past_claims = 0;

  // Image rules
  if (data.asset_type !== "Vehicle" && data.vehicle_image) {
    data.vehicle_image = null; // strip silently
  }
  if (data.vehicle_image) {
    // Check size: rough base64 size check (base64 is ~4/3 of original)
    const sizeBytes = Math.ceil((data.vehicle_image.length * 3) / 4);
    if (sizeBytes > 5 * 1024 * 1024) {
      errors.push("Vehicle image exceeds 5MB limit");
    }
  }

  return errors;
}

// Single case assessment
app.post("/api/assess", async (req, res) => {
  const data = req.body;
  const errors = validateCase(data);
  if (errors.length > 0) {
    return res.status(400).json({ error: "Validation failed", details: errors });
  }

  try {
    const result = await orchestrate(data);

    // Set email address BEFORE sending so sendEmail can read it
    result["Email Address"] = data.email;
    const emailSent = await sendEmail(result);
    result["Email Sent"] = emailSent;

    res.json(result);
  } catch (err) {
    console.error("Assessment failed:", err);
    res.status(500).json({ error: "Assessment failed. All agents encountered errors.", details: err.message });
  }
});

// Batch assessment
app.post("/api/assess/batch", async (req, res) => {
  const cases = req.body.cases;
  if (!Array.isArray(cases) || cases.length === 0) {
    return res.status(400).json({ error: "cases array is required" });
  }

  // Validate all
  for (let i = 0; i < cases.length; i++) {
    const errors = validateCase(cases[i]);
    if (errors.length > 0) {
      return res.status(400).json({ error: `Validation failed for case ${i + 1}`, details: errors });
    }
  }

  try {
    const results = await Promise.allSettled(
      cases.map((c) => orchestrate(c))
    );

    const output = await Promise.all(
      results.map(async (r, i) => {
        if (r.status === "fulfilled") {
          const result = r.value;
          result["Email Address"] = cases[i].email;
          const emailSent = await sendEmail(result);
          result["Email Sent"] = emailSent;
          return result;
        }
        return { "Case ID": cases[i].case_id, error: r.reason?.message || "Failed" };
      })
    );

    res.json({ results: output });
  } catch (err) {
    console.error("Batch assessment failed:", err);
    res.status(500).json({ error: "Batch assessment failed", details: err.message });
  }
});

app.listen(PORT, () => {
  console.log(`Risk Assessment Server running on http://localhost:${PORT}`);
});
