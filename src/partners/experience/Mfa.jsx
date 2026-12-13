import { useState } from "react";
import { supabase } from "../../supabaseClient.js";
import { ActionFeedback, DataState, Field } from "./components.jsx";
import { useAction, useResource } from "./hooks.js";

async function verifiedFactors() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return [...data.totp, ...(data.phone ?? [])];
}

function qrSource(value) {
  if (typeof value !== "string" || !/^data:image\/svg\+xml[;,]/.test(value)) return null;
  const svg = value.slice(value.indexOf(",") + 1);
  return svg.includes("<svg") ? "data:image/svg+xml," + encodeURIComponent(svg) : value;
}

export default function PartnerMfa({ onVerified }) {
  const factors = useResource("partner-factors", verifiedFactors);
  const [selected, setSelected] = useState("");
  const [enrolled, setEnrolled] = useState(null);
  const [phoneChallenge, setPhoneChallenge] = useState(null);
  const enrol = useAction();
  const verify = useAction();
  return <section className="px-stack" aria-labelledby="partner-mfa-heading">
    <h2 id="partner-mfa-heading">Two-factor authentication</h2>
    <DataState resource={factors}>{items => {
      const factor = enrolled || items.find(item => item.id === selected) || items[0];
      if (!factor) return <>
        <p>Set up an authenticator app to secure this workspace.</p>
        <div><button type="button" className="px-button" disabled={enrol.busy} onClick={() => enrol.run(async () => {
          const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", issuer: "ACG Funded" });
          if (error) throw error;
          setEnrolled({ ...data, factor_type: "totp" });
        })}>{enrol.busy ? "Preparing…" : "Set up authenticator"}</button></div>
        <ActionFeedback action={enrol} />
      </>;
      const phone = factor.factor_type === "phone";
      const sent = phoneChallenge?.factorId === factor.id;
      const qr = qrSource(enrolled?.totp?.qr_code);
      return <>
        {items.length > 1 && <Field label="Verification method"><select value={factor.id} disabled={verify.busy} onChange={event => {
          setSelected(event.target.value);
          setPhoneChallenge(null);
        }}>{items.map((item, index) => <option key={item.id} value={item.id}>{item.friendly_name || (item.factor_type === "phone" ? "Phone" : "Authenticator") + " " + (index + 1)}</option>)}</select></Field>}
        {enrolled && <div>
          <p>Scan the QR code in your authenticator app, then enter its six-digit code.</p>
          {qr && <img className="px-authenticator" src={qr} alt="Authenticator setup QR code" />}
          <details><summary>Enter a setup key manually</summary><code>{enrolled.totp.secret}</code></details>
        </div>}
        {phone && <div><button type="button" className="px-button px-secondary" disabled={enrol.busy || verify.busy} onClick={() => enrol.run(async () => {
          const { data, error } = await supabase.auth.mfa.challenge({ factorId: factor.id });
          if (error) throw error;
          setPhoneChallenge({ factorId: factor.id, challengeId: data.id });
        }, "A verification code was sent.")}>{sent ? "Send another code" : "Send verification code"}</button><ActionFeedback action={enrol} /></div>}
        {(!phone || sent) && <form key={factor.id} className="px-form" onSubmit={event => {
          event.preventDefault();
          const code = String(new FormData(event.currentTarget).get("code")).trim();
          void verify.run(async () => {
            const result = phone
              ? await supabase.auth.mfa.verify({ factorId: factor.id, challengeId: phoneChallenge.challengeId, code })
              : await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
            if (result.error) throw result.error;
            onVerified();
          });
        }}>
          <Field label="Six-digit verification code"><input required name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} /></Field>
          <div><button className="px-button" disabled={verify.busy}>{verify.busy ? "Verifying…" : "Verify and continue"}</button></div>
          <ActionFeedback action={verify} />
        </form>}
      </>;
    }}</DataState>
  </section>;
}
