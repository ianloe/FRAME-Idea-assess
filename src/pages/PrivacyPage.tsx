interface PrivacyPageProps {
  onBack: () => void;
}

export function PrivacyPage({ onBack }: PrivacyPageProps) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold text-slate-900">Privacy &amp; Stateless Architecture</h1>
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 rounded-md bg-slate-900 text-white text-sm font-medium hover:bg-slate-800"
        >
          Back to Assessment
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-sm text-slate-700 leading-relaxed">
        <p>
          <strong>Zero server storage:</strong> FRAME Idea Assessor has no database, no user
          accounts, and no server-side session persistence. Your assessment lives only in your
          browser&apos;s memory (and temporarily in <code>sessionStorage</code> for crash recovery)
          until you download it as a JSON file.
        </p>
        <p>
          <strong>Authentication &amp; rate limiting:</strong> Access to AI endpoints is gated by
          Cloudflare Access. Your authenticated email from the verified Access JWT is used solely
          for per-user rate limiting, daily spend-cap enforcement, and status-only audit logs — it
          is not stored in any user database.
        </p>
        <p>
          <strong>What is sent to the LLM provider:</strong> When you trigger an AI analysis step
          (Extract, Fit, Risks, FRAME Questions, Metrics, or Action Plan), only the minimal text
          and structured fields required for that step are sent over HTTPS to our Cloudflare Pages
          Function, which forwards the request to OpenRouter.
        </p>
        <p>
          <strong>No request/response logging:</strong> Our API functions log only HTTP status codes,
          a salted SHA-256 hashed user identifier (never your email address), and timings — never
          your prompt text, uploaded file contents, or model outputs.
        </p>
        <p>
          <strong>No analytics or trackers:</strong> This application uses zero third-party
          analytics, cookies, or tracking scripts.
        </p>
        <p className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
          <strong>Important:</strong> Do not paste confidential, proprietary, or personal data
          (PII) into your business case input.
        </p>
      </div>
    </div>
  );
}
