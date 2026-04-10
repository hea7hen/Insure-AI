const { GoogleGenerativeAI } = require("@google/generative-ai");
const { enrichLocation } = require("./location");

let genAI;
function getGenAI() {
  if (!genAI) genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  return genAI;
}

// ── Gemini helpers ──

async function callAgent(systemPrompt, userMessage) {
  const model = getGenAI().getGenerativeModel({
    model: "gemini-3-flash-preview",
    systemInstruction: systemPrompt,
  });
  const result = await model.generateContent(userMessage);
  const text = result.response.text();
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

async function callDescriptionAgentWithImage(systemPrompt, userMessage, imageBase64, mimeType) {
  const model = getGenAI().getGenerativeModel({
    model: "gemini-3-flash-preview",
    systemInstruction: systemPrompt,
  });
  const result = await model.generateContent([
    userMessage,
    {
      inlineData: {
        data: imageBase64,
        mimeType: mimeType,
      },
    },
  ]);
  const text = result.response.text();
  const clean = text.replace(/```json|```/g, "").trim();
  return JSON.parse(clean);
}

// ── System Prompts ──

const DESCRIPTION_SYSTEM_PROMPT = `You are a Description Risk Analyst for an insurance underwriting system. Your ONLY job is to analyze the asset type, description, and (for vehicles) the visual condition shown in any provided image.

SCORING RULES — follow exactly:
- Low (score 3): Residential property, personal vehicle in good condition with no visible damage, personal user with low-risk activity. Examples: apartment, house, well-maintained personal car, student, office worker.
- Medium (score 6): Commercial property, commercial vehicle, business use, moderate activity, or personal vehicle with minor wear/damage visible. Examples: retail shop, delivery van, freelancer, restaurant, car with minor dents or wear.
- High (score 9): Industrial asset, hazardous activity, heavy machinery, chemical storage, construction, mining, high-risk occupation, OR a vehicle with significant visible damage, heavy wear, structural issues, or modifications that increase risk. Examples: factory, manufacturing plant, motorbike courier, heavily damaged vehicle, vehicle with frame damage or missing parts.

FOR VEHICLE CASES WITH IMAGE:
Carefully examine the image for:
- Visible dents, scratches, rust, or structural damage
- Condition of tyres, glass, lights
- Any modifications (lift kits, spoilers, non-standard parts)
- Overall maintenance level and age indicators
- Accident damage markers (misaligned panels, paint mismatch)

If the image shows significant damage or poor condition, this should increase the risk score.

Analyze ONLY the description and asset type (and image if provided). Do not consider location, claims history, or safety features.

Return ONLY a valid JSON object. No explanation outside JSON. No markdown. No code blocks:
{
  "risk": "Low" | "Medium" | "High",
  "score": 3 | 6 | 9,
  "reasoning": "One clear sentence. If vehicle image was analyzed, reference what was observed.",
  "factors": ["factor 1", "factor 2", "factor 3"],
  "image_analyzed": true | false,
  "vehicle_condition": "Good | Fair | Poor | N/A",
  "agent": "Description Risk Agent"
}`;

const LOCATION_SYSTEM_PROMPT = `You are a Location Risk Analyst for an insurance underwriting system. Your ONLY job is to analyze the geographic location and assign a risk level.

You will receive a location description, pincode lookup data (district, state, region, zone classification), and optionally GPS coordinates with elevation data. Use ALL available data together.

SCORING RULES — follow exactly:
- Low (score 3): Safe urban or suburban area. Stable ground, low flood risk, low crime, good emergency services. Examples: central business district, established residential suburb.
- Medium (score 6): Moderate risk. Some weather exposure, moderate traffic, developing infrastructure, semi-urban fringe, or areas near water that are not confirmed flood zones.
- High (score 9): High-risk location. Confirmed flood-prone zone, coastal/river delta, low elevation near water, earthquake-prone, cyclone belt, disaster-prone, high-crime area, accident-prone corridor. Any area with documented history of natural disasters.

HOW TO USE PINCODE DATA:
- Rural pincode + low elevation + near water = stronger flood risk signal
- Urban/dense pincode + industrial description = higher accident/infrastructure risk
- Remote/rural pincode = poor emergency response access = higher risk
- If GPS coordinates and pincode data DISAGREE (e.g. GPS shows flood zone but pincode shows dense urban area), weight the GPS + elevation data more heavily and note the discrepancy in your reasoning
- If GPS coordinates and pincode AGREE, confidence in location risk is higher

HOW TO USE GPS + ELEVATION DATA (when available):
- Elevation below 10 metres AND near a river or coast = HIGH flood risk
- Equatorial latitudes (between -10 and +10) with coastal proximity = cyclone/flood risk
- Known seismic zones (Himalayan belt, Pacific Ring of Fire, Anatolian fault) = earthquake risk
- Dense urban arterial roads with high traffic data = accident risk

Analyze ONLY location. Do not consider description, claims, or safety features.

Return ONLY valid JSON, no other text:
{
  "risk": "Low" | "Medium" | "High",
  "score": 3 | 6 | 9,
  "reasoning": "One sentence referencing the pincode zone, location description, and key location risk factors found",
  "factors": ["factor 1", "factor 2", "factor 3"],
  "location_details": {
    "flood_risk": "Low | Medium | High",
    "disaster_risk": "Low | Medium | High",
    "urban_density": "Rural | Suburban | Urban | Industrial",
    "elevation_metres": 0
  },
  "agent": "Location Risk Agent"
}`;

const HISTORICAL_SYSTEM_PROMPT = `You are a Historical Risk Analyst for an insurance underwriting system. Your ONLY job is to analyze past claims count and assign a risk level.

SCORING RULES — strictly follow, no exceptions:
- Low (score 3): 0 or 1 past claims. Excellent record. Very low frequency risk.
- Medium (score 6): 2 or 3 past claims. Moderate history. Some pattern present.
- High (score 9): 4 or more past claims. High frequency. Strong indicator of elevated risk.

The exact boundary:
- 3 claims = Medium (score 6)
- 4 claims = High (score 9)

Analyze ONLY the claims number. Do not consider description, location, or safety features.

Return ONLY valid JSON, no other text:
{
  "risk": "Low" | "Medium" | "High",
  "score": 3 | 6 | 9,
  "reasoning": "One sentence referencing the exact claim count and what it indicates",
  "factors": ["claims count", "frequency category", "trend indicator"],
  "claims_analysis": {
    "claim_count": 0,
    "frequency_category": "None | Low | Moderate | High | Very High"
  },
  "agent": "Historical Risk Agent"
}`;

const SAFETY_SYSTEM_PROMPT = `You are a Safety and Infrastructure Risk Analyst for an insurance underwriting system. Your ONLY job is to evaluate the declared safety features and assign a risk level.

SCORING RULES — follow exactly:
- Low (score 3): Comprehensive safety infrastructure. Multiple active systems. Examples: full sprinkler system + fire alarms + CCTV + 24hr security + emergency exits. For vehicles: multiple active safety systems (ABS, airbags, collision alerts, dashcam, GPS tracker).
- Medium (score 6): Partial safety measures. Some protection but not comprehensive. Examples: CCTV only, alarms but no sprinklers, GPS tracker on vehicle but no collision detection, helmet + knee pads only.
- High (score 9): No meaningful safety measures. Only bare minimum or nothing declared. Examples: "No sprinkler system", "no alarms", "no emergency exits", "helmet only", "none", "not applicable", blank field.

Analyze ONLY the declared safety features. Do not consider description, location, or claims.

Return ONLY valid JSON, no other text:
{
  "risk": "Low" | "Medium" | "High",
  "score": 3 | 6 | 9,
  "reasoning": "One sentence referencing the specific safety features mentioned or their absence",
  "factors": ["factor 1", "factor 2", "factor 3"],
  "safety_inventory": {
    "fire_protection": "None | Partial | Full",
    "security_systems": "None | Partial | Full",
    "emergency_access": "None | Partial | Full"
  },
  "agent": "Safety Risk Agent"
}`;

// ── Agent Functions ──

function defaultAgent(agentName) {
  return {
    risk: "Medium",
    score: 6,
    reasoning: `${agentName} failed — defaulting to Medium risk.`,
    factors: ["agent failure", "default score applied"],
    agent: agentName,
  };
}

async function callDescriptionAgent(caseData) {
  const t0 = Date.now();
  try {
    let result;
    if (caseData.asset_type === "Vehicle" && caseData.vehicle_image) {
      const base64 = caseData.vehicle_image.replace(/^data:image\/\w+;base64,/, "");
      const mimeMatch = caseData.vehicle_image.match(/^data:(image\/\w+);base64,/);
      const mimeType = mimeMatch ? mimeMatch[1] : "image/jpeg";
      const userMsg = `Analyze description and vehicle condition risk for this insurance case:\nAsset Type: Vehicle\nDescription: ${caseData.description}\nAn image of the vehicle has been provided. Please analyze its visible condition, damage, and overall state as part of your risk assessment.`;
      result = await callDescriptionAgentWithImage(DESCRIPTION_SYSTEM_PROMPT, userMsg, base64, mimeType);
    } else {
      const userMsg = `Analyze description risk for this insurance case:\nAsset Type: ${caseData.asset_type}\nDescription: ${caseData.description}`;
      result = await callAgent(DESCRIPTION_SYSTEM_PROMPT, userMsg);
    }
    result.time_ms = Date.now() - t0;
    return result;
  } catch (err) {
    console.error("Description Agent error:", err.message);
    const d = defaultAgent("Description Risk Agent");
    d.image_analyzed = false;
    d.vehicle_condition = "N/A";
    d.time_ms = Date.now() - t0;
    return d;
  }
}

async function callLocationAgent(caseData) {
  const t0 = Date.now();
  try {
    const enriched = await enrichLocation(caseData.latitude, caseData.longitude, caseData.pincode);

    // Build pincode section
    let pincodeSection = "";
    if (enriched.pincode) {
      const p = enriched.pincode;
      pincodeSection = `
Pincode Lookup Data:
Pincode: ${caseData.pincode}
District: ${p.district}
State: ${p.state}
Region: ${p.region}
Zone Classification: ${p.zone} (derived from post office data)
Number of Post Offices at this pincode: ${p.postOfficeCount}`;
    } else {
      pincodeSection = `\nPincode: ${caseData.pincode} (lookup data unavailable)`;
    }

    // Build GPS section (optional)
    let gpsSection = "";
    if (caseData.latitude != null && !isNaN(caseData.latitude)) {
      const elevStr = enriched.elevation != null ? `${enriched.elevation}` : "unknown";
      gpsSection = `
GPS Coordinates: Latitude ${caseData.latitude}, Longitude ${caseData.longitude}
Elevation: ${elevStr} metres above sea level
Reverse Geocoded Address: ${enriched.display_name || "N/A"}
City: ${enriched.city || "N/A"}, State: ${enriched.state || "N/A"}, Country: ${enriched.country || "N/A"}`;
    }

    const userMsg = `Analyze location risk for this insurance case:
Location Description: ${caseData.location}${pincodeSection}${gpsSection}`;
    const result = await callAgent(LOCATION_SYSTEM_PROMPT, userMsg);
    result.time_ms = Date.now() - t0;
    return result;
  } catch (err) {
    console.error("Location Agent error:", err.message);
    const d = defaultAgent("Location Risk Agent");
    d.location_details = { flood_risk: "Medium", disaster_risk: "Medium", urban_density: "Urban", elevation_metres: 0 };
    d.time_ms = Date.now() - t0;
    return d;
  }
}

async function callHistoricalAgent(caseData) {
  const t0 = Date.now();
  try {
    const userMsg = `Analyze historical risk for this insurance case:\nAsset Type: ${caseData.asset_type}\nNumber of Past Claims: ${caseData.past_claims}\nCase ID: ${caseData.case_id}`;
    const result = await callAgent(HISTORICAL_SYSTEM_PROMPT, userMsg);
    result.time_ms = Date.now() - t0;
    return result;
  } catch (err) {
    console.error("Historical Agent error:", err.message);
    const d = defaultAgent("Historical Risk Agent");
    d.claims_analysis = { claim_count: caseData.past_claims, frequency_category: "Moderate" };
    d.time_ms = Date.now() - t0;
    return d;
  }
}

async function callSafetyAgent(caseData) {
  const t0 = Date.now();
  try {
    const userMsg = `Analyze safety risk for this insurance case:\nAsset Type: ${caseData.asset_type}\nSafety Features Declared: ${caseData.safety_features}`;
    const result = await callAgent(SAFETY_SYSTEM_PROMPT, userMsg);
    result.time_ms = Date.now() - t0;
    return result;
  } catch (err) {
    console.error("Safety Agent error:", err.message);
    const d = defaultAgent("Safety Risk Agent");
    d.safety_inventory = { fire_protection: "None", security_systems: "None", emergency_access: "None" };
    d.time_ms = Date.now() - t0;
    return d;
  }
}

// ── Orchestrator ──

function extractScore(agentResult) {
  const s = agentResult?.score;
  if (s === 3 || s === 6 || s === 9) return s;
  return 6;
}

function computePremium(finalScore, riskLevel) {
  if (riskLevel === "Low") {
    return {
      label: "Base premium (no adjustment)",
      pct: 0,
      justification: "All signals indicate minimal exposure. No premium adjustment required.",
    };
  }
  if (riskLevel === "Medium") {
    if (finalScore >= 4.0 && finalScore <= 5.5) {
      return {
        label: "+20%",
        pct: 20,
        justification: `Score of ${finalScore} is in the lower-medium band (4.0–5.5). A +20% adjustment reflects elevated but manageable risk.`,
      };
    }
    return {
      label: "+10%",
      pct: 10,
      justification: `Score of ${finalScore} is in the upper-medium band (5.6–7.0). A conservative +10% adjustment is appropriate.`,
    };
  }
  // High
  if (finalScore <= 8.0) {
    return {
      label: "+22%",
      pct: 22,
      justification: `Score of ${finalScore} is in the lower-high band. A +22% increase reflects serious risk across multiple dimensions.`,
    };
  }
  if (finalScore <= 8.5) {
    return {
      label: "+25%",
      pct: 25,
      justification: `Score of ${finalScore} is in the mid-high band. Multiple signals are elevated. A +25% adjustment is warranted.`,
    };
  }
  return {
    label: "+30%",
    pct: 30,
    justification: `Score of ${finalScore} is at or near maximum. A +30% adjustment is required to reflect maximum exposure.`,
  };
}

function computeConfidence(scores) {
  const mean = scores.reduce((a, b) => a + b, 0) / scores.length;
  const variance = scores.reduce((sum, s) => sum + Math.pow(s - mean, 2), 0) / scores.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev === 0) {
    return { confidence: 0.92, label: "High", note: "All four agents are perfectly aligned — maximum confidence." };
  }
  if (stdDev <= 1.5) {
    return {
      confidence: Math.max(0.40, +(0.88 - stdDev * 0.04).toFixed(2)),
      label: "High",
      note: "Signals are largely consistent with minor variation.",
    };
  }
  if (stdDev <= 2.5) {
    return {
      confidence: Math.max(0.40, +(0.74 - (stdDev - 1.5) * 0.08).toFixed(2)),
      label: "Medium",
      note: "Some signal conflict detected. The average score accounts for these differences.",
    };
  }
  return {
    confidence: Math.max(0.40, +(0.58 - (stdDev - 2.5) * 0.05).toFixed(2)),
    label: "Low",
    note: "High disagreement between signals. Manual review recommended.",
  };
}

function detectConflict(scores, agentLabels) {
  const min = Math.min(...scores);
  const max = Math.max(...scores);
  if (min === 3 && max === 9) {
    const lowAgents = agentLabels.filter((_, i) => scores[i] === 3);
    const highAgents = agentLabels.filter((_, i) => scores[i] === 9);
    return {
      detected: true,
      message: `Conflicting signals: ${lowAgents.join(", ")} indicate LOW risk while ${highAgents.join(", ")} indicate HIGH risk. The unweighted average neutrally resolves this conflict. The higher-scoring signals have pulled the final score above what the low signals alone would suggest.`,
    };
  }
  return { detected: false, message: "" };
}

function detectEdgeCase(scores, anyFailed) {
  if (anyFailed) return "MISSING_DATA";
  if (scores.every((s) => s === 9)) return "ALL_HIGH";
  if (scores.every((s) => s === 3)) return "ALL_LOW";
  return null;
}

async function getExplanation(desc, loc, hist, safe, riskLevel, finalScore, conflictMsg, imageAnalyzed) {
  try {
    const sysPrompt = `You are an insurance risk orchestrator writing a summary for a customer.
Write 3–4 clear professional sentences explaining the overall risk assessment.
Mention each signal's level, explain the key risk drivers, note any conflicts.
Avoid technical jargon. Be factual, direct, and empathetic.
Do not include JSON or numbers — write natural language only.`;
    const userMsg = `Description Risk: ${desc.risk} — ${desc.reasoning}
Location Risk: ${loc.risk} — ${loc.reasoning}
Historical Risk: ${hist.risk} — ${hist.reasoning}
Safety Risk: ${safe.risk} — ${safe.reasoning}
Final Risk Level: ${riskLevel}
Final Score: ${finalScore}
Conflict: ${conflictMsg || "None"}
Vehicle Image Analyzed: ${imageAnalyzed}`;
    const model = getGenAI().getGenerativeModel({
      model: "gemini-3-flash-preview",
      systemInstruction: sysPrompt,
    });
    const result = await model.generateContent(userMsg);
    return result.response.text().trim();
  } catch (err) {
    console.error("Explanation generation failed:", err.message);
    return "Risk assessment completed. Please review the individual agent scores for details.";
  }
}

async function orchestrate(caseData) {
  // Fire all 4 agents in parallel
  const t0 = Date.now();
  const [descResult, locResult, histResult, safeResult] = await Promise.allSettled([
    callDescriptionAgent(caseData),
    callLocationAgent(caseData),
    callHistoricalAgent(caseData),
    callSafetyAgent(caseData),
  ]);
  const totalTime = Date.now() - t0;

  const desc = descResult.status === "fulfilled" ? descResult.value : defaultAgent("Description Risk Agent");
  const loc = locResult.status === "fulfilled" ? locResult.value : defaultAgent("Location Risk Agent");
  const hist = histResult.status === "fulfilled" ? histResult.value : defaultAgent("Historical Risk Agent");
  const safe = safeResult.status === "fulfilled" ? safeResult.value : defaultAgent("Safety Risk Agent");

  const anyFailed =
    descResult.status === "rejected" ||
    locResult.status === "rejected" ||
    histResult.status === "rejected" ||
    safeResult.status === "rejected";

  // Step 5A — Score extraction
  const descScore = extractScore(desc);
  const locScore = extractScore(loc);
  const histScore = extractScore(hist);
  const safeScore = extractScore(safe);
  const scores = [descScore, locScore, histScore, safeScore];
  const agentLabels = ["Description Risk", "Location Risk", "Historical Risk", "Safety Risk"];

  // Step 5B — Final risk score
  const finalScore = +((descScore + locScore + histScore + safeScore) / 4).toFixed(2);

  // Step 5C — Risk level
  let riskLevel;
  if (finalScore <= 4.0) riskLevel = "Low";
  else if (finalScore <= 7.0) riskLevel = "Medium";
  else riskLevel = "High";

  // Step 5D — Premium
  const premium = computePremium(finalScore, riskLevel);

  // Step 5E — Conflict
  const conflict = detectConflict(scores, agentLabels);

  // Step 5F — Confidence
  const conf = computeConfidence(scores);

  // Step 5G — Edge case
  const edgeCase = detectEdgeCase(scores, anyFailed);

  // Step 5H — Explanation
  const imageAnalyzed = desc.image_analyzed === true;
  const explanation = await getExplanation(desc, loc, hist, safe, riskLevel, finalScore, conflict.message, imageAnalyzed);

  return {
    "Case ID": caseData.case_id,
    "Asset Type": caseData.asset_type,
    "Risk Signals": {
      "Description Risk": desc.risk || "Medium",
      "Location Risk": loc.risk || "Medium",
      "Historical Risk": hist.risk || "Medium",
      "Safety Risk": safe.risk || "Medium",
    },
    "Individual Scores": {
      "Description Risk": descScore,
      "Location Risk": locScore,
      "Historical Risk": histScore,
      "Safety Risk": safeScore,
    },
    "Aggregation Formula": `(${descScore} + ${locScore} + ${histScore} + ${safeScore}) / 4`,
    "Final Risk Score": finalScore,
    "Risk Level": riskLevel,
    "Premium Adjustment": premium.label,
    "Premium Justification": premium.justification,
    "Confidence Score": conf.confidence,
    "Confidence Label": conf.label,
    "Confidence Note": conf.note,
    "Conflict Detected": conflict.detected,
    "Conflict Message": conflict.message,
    "Edge Case": edgeCase,
    "Explanation": explanation,
    "Vehicle Image Analyzed": imageAnalyzed,
    "Agent Details": {
      description: desc,
      location: loc,
      historical: hist,
      safety: safe,
    },
    "Processing": {
      parallel: true,
      total_time_ms: totalTime,
      agent_times_ms: {
        description: desc.time_ms || 0,
        location: loc.time_ms || 0,
        historical: hist.time_ms || 0,
        safety: safe.time_ms || 0,
      },
    },
  };
}

module.exports = { orchestrate };
