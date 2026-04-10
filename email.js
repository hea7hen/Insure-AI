const { Resend } = require("resend");

function buildEmailHTML(result) {
  const riskColor =
    result["Risk Level"] === "High"
      ? "#ef4444"
      : result["Risk Level"] === "Medium"
        ? "#f59e0b"
        : "#22c55e";

  const signals = result["Risk Signals"];
  const scores = result["Individual Scores"];
  const agents = ["Description Risk", "Location Risk", "Historical Risk", "Safety Risk"];

  const signalRows = agents
    .map((a) => {
      const color =
        signals[a] === "High"
          ? "#ef4444"
          : signals[a] === "Medium"
            ? "#f59e0b"
            : "#22c55e";
      return `<tr>
        <td style="padding:10px 14px;border-bottom:1px solid #2a2a3a;color:#e0e0e0;">${a}</td>
        <td style="padding:10px 14px;border-bottom:1px solid #2a2a3a;text-align:center;">
          <span style="background:${color};color:#fff;padding:3px 10px;border-radius:12px;font-size:13px;">${signals[a]}</span>
        </td>
        <td style="padding:10px 14px;border-bottom:1px solid #2a2a3a;text-align:center;color:#e0e0e0;font-weight:600;">${scores[a]} / 9</td>
      </tr>`;
    })
    .join("");

  const conflictBanner = result["Conflict Detected"]
    ? `<div style="background:#78350f;border:1px solid #f59e0b;border-radius:8px;padding:14px 18px;margin:18px 0;color:#fde68a;">
        <strong>Conflict Detected:</strong> ${result["Conflict Message"]}
      </div>`
    : "";

  const edgeBanner =
    result["Edge Case"] === "ALL_HIGH"
      ? `<div style="background:#7f1d1d;border:1px solid #ef4444;border-radius:8px;padding:14px 18px;margin:18px 0;color:#fca5a5;">
          <strong>All signals indicate HIGH risk.</strong> Manual review strongly recommended.
        </div>`
      : result["Edge Case"] === "ALL_LOW"
        ? `<div style="background:#14532d;border:1px solid #22c55e;border-radius:8px;padding:14px 18px;margin:18px 0;color:#bbf7d0;">
            <strong>All signals indicate LOW risk.</strong> This case qualifies for preferred pricing.
          </div>`
        : result["Edge Case"] === "MISSING_DATA"
          ? `<div style="background:#78350f;border:1px solid #f59e0b;border-radius:8px;padding:14px 18px;margin:18px 0;color:#fde68a;">
              <strong>Warning:</strong> One or more agents failed. Results may be incomplete.
            </div>`
          : "";

  const imageNote =
    result["Vehicle Image Analyzed"]
      ? `<p style="color:#93c5fd;font-size:13px;margin-top:12px;">Vehicle image was analyzed by the Description Risk Agent for condition assessment.</p>`
      : "";

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#0f1117;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <div style="max-width:640px;margin:0 auto;padding:32px 20px;">
    <div style="text-align:center;margin-bottom:28px;">
      <h1 style="color:#e0e0e0;font-size:22px;margin:0 0 8px;">Insurance Risk Assessment Report</h1>
      <p style="color:#9ca3af;margin:0;font-size:14px;">Case ${result["Case ID"]} &mdash; ${result["Asset Type"]}</p>
    </div>
    <div style="text-align:center;margin-bottom:24px;">
      <span style="display:inline-block;background:${riskColor};color:#fff;padding:8px 24px;border-radius:20px;font-size:18px;font-weight:700;">
        ${result["Risk Level"]} Risk
      </span>
    </div>
    <table style="width:100%;border-collapse:collapse;background:#1a1a2e;border-radius:8px;overflow:hidden;margin-bottom:20px;">
      <thead>
        <tr style="background:#252540;">
          <th style="padding:12px 14px;text-align:left;color:#9ca3af;font-size:13px;">Signal</th>
          <th style="padding:12px 14px;text-align:center;color:#9ca3af;font-size:13px;">Level</th>
          <th style="padding:12px 14px;text-align:center;color:#9ca3af;font-size:13px;">Score</th>
        </tr>
      </thead>
      <tbody>${signalRows}</tbody>
    </table>
    <div style="background:#1a1a2e;border-radius:8px;padding:18px;margin-bottom:20px;">
      <p style="color:#9ca3af;margin:0 0 6px;font-size:13px;">Aggregation Formula</p>
      <p style="color:#e0e0e0;margin:0;font-size:16px;font-family:monospace;">${result["Aggregation Formula"]} = ${result["Final Risk Score"]}</p>
    </div>
    <div style="display:flex;gap:12px;margin-bottom:20px;">
      <div style="flex:1;background:#1a1a2e;border-radius:8px;padding:14px;text-align:center;">
        <p style="color:#9ca3af;margin:0 0 4px;font-size:12px;">Final Score</p>
        <p style="color:#e0e0e0;margin:0;font-size:22px;font-weight:700;">${result["Final Risk Score"]}</p>
      </div>
      <div style="flex:1;background:#1a1a2e;border-radius:8px;padding:14px;text-align:center;">
        <p style="color:#9ca3af;margin:0 0 4px;font-size:12px;">Premium</p>
        <p style="color:#e0e0e0;margin:0;font-size:22px;font-weight:700;">${result["Premium Adjustment"]}</p>
      </div>
      <div style="flex:1;background:#1a1a2e;border-radius:8px;padding:14px;text-align:center;">
        <p style="color:#9ca3af;margin:0 0 4px;font-size:12px;">Confidence</p>
        <p style="color:#e0e0e0;margin:0;font-size:22px;font-weight:700;">${result["Confidence Score"]}</p>
      </div>
    </div>
    <div style="background:#1a1a2e;border-radius:8px;padding:14px;margin-bottom:20px;">
      <p style="color:#9ca3af;margin:0 0 4px;font-size:12px;">Premium Justification</p>
      <p style="color:#e0e0e0;margin:0;font-size:14px;">${result["Premium Justification"]}</p>
    </div>
    <div style="background:#1a1a2e;border-radius:8px;padding:14px;margin-bottom:20px;">
      <p style="color:#9ca3af;margin:0 0 4px;font-size:12px;">Confidence: ${result["Confidence Label"]}</p>
      <p style="color:#e0e0e0;margin:0;font-size:14px;">${result["Confidence Note"]}</p>
    </div>
    ${conflictBanner}
    ${edgeBanner}
    <div style="background:#1a1a2e;border-radius:8px;padding:18px;margin-bottom:20px;">
      <p style="color:#9ca3af;margin:0 0 8px;font-size:13px;">Assessment Summary</p>
      <p style="color:#e0e0e0;margin:0;font-size:14px;line-height:1.6;">${result["Explanation"]}</p>
      ${imageNote}
    </div>
    <div style="text-align:center;padding-top:20px;border-top:1px solid #2a2a3a;">
      <p style="color:#6b7280;font-size:12px;margin:0;">Generated by Multi-Signal Risk Assessment System</p>
    </div>
  </div>
</body>
</html>`;
}

async function sendEmail(result) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey === "your_resend_key_here") {
    console.warn("RESEND_API_KEY not configured — skipping email");
    return false;
  }

  try {
    const resend = new Resend(apiKey);
    await resend.emails.send({
      from: "onboarding@resend.dev",
      to: result["Email Address"],
      subject: `Insurance Risk Assessment — Case ${result["Case ID"]} — ${result["Risk Level"]} Risk`,
      html: buildEmailHTML(result),
    });
    console.log(`Email sent to ${result["Email Address"]}`);
    return true;
  } catch (err) {
    console.warn("Email send failed:", err.message);
    return false;
  }
}

module.exports = { sendEmail };
