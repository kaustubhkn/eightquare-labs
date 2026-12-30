export default function ClaimCard({ claim, stat, context }: { claim: string; stat: string | number; context?: string }) {
  return <div>
    <p className="text-xs text-ink-2">{claim}</p>
    <p className="notation mt-0.5 text-2xl leading-tight">{stat}</p>
    {context && <p className="mt-0.5 text-2xs text-ink-3">{context}</p>}
  </div>;
}
