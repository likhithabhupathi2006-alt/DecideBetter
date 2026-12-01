export default function AuthShell({ children }) {
  return (
    <div className="auth-shell">
      <aside className="auth-hero">
        <h2>Make choices you can learn from.</h2>
        <ul>
          <li><span>1</span> Score your options against what matters to you</li>
          <li><span>2</span> Record what you chose and why</li>
          <li><span>3</span> Come back later and see what actually happened</li>
        </ul>
      </aside>
      <section className="auth">{children}</section>
    </div>
  );
}
