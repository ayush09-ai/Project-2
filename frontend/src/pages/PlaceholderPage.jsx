function PlaceholderPage({ title, step }) {
  return (
    <div className="card shadow-sm">
      <div className="card-body p-4">
        <h1 className="h4 mb-2">{title}</h1>
        <p className="text-muted mb-0">This page will be built in {step}.</p>
      </div>
    </div>
  );
}

export default PlaceholderPage;
