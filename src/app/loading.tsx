export default function Loading() {
  return (
    <div className="container page-section" role="status" aria-live="polite" aria-busy="true">
      <div className="loading-brand-loader" aria-label="Naffeez is preparing your experience">
        <div className="loading-brand-loader__wordmark" aria-hidden="true">
          {"NAFFEEZ".split("").map((letter, index) => <span key={index}>{letter}</span>)}
        </div>
        <div className="loading-brand-loader__scan" aria-hidden="true" />
        <span className="loading-brand-loader__caption">Preparing your experience</span>
      </div>
    </div>
  );
}
