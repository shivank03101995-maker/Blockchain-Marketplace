import PageFooter from "./PageFooter";

export default function PageShell({ className = "", footer, children }) {
  const shellClassName = className ? `page-shell ${className}` : "page-shell";

  return (
    <div className={shellClassName}>
      <div className="page-shell-content">{children}</div>
      <PageFooter {...footer} />
    </div>
  );
}
