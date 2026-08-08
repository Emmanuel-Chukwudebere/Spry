"use client";

import { FormEvent, useState } from "react";
import { ArrowUpRight, Check, ChevronRight, Sparkles } from "lucide-react";

const features = [
  { label: "Your money, clearer", copy: "A calmer view of what is coming in, going out, and worth keeping." },
  { label: "Small steps, visible", copy: "Gentle nudges turn good intentions into habits that actually stick." },
  { label: "Built around real life", copy: "Spry adapts to your rhythms instead of asking you to become a spreadsheet." },
];

const audienceCards = [
  { eyebrow: "For the starting line", title: "Build a money habit that feels like yours.", copy: "Spry gives people a welcoming first step into financial confidence — without requiring a perfect budget or a perfect month." },
  { eyebrow: "For the next chapter", title: "Make room for what matters next.", copy: "Whether it is moving, saving, or simply feeling less anxious, Spry turns the future into something you can approach." },
  { eyebrow: "For everyday life", title: "A better relationship with money.", copy: "The product is designed around clarity, context, and momentum — not guilt, noise, or financial performance." },
];

const roadmap = [
  ["Now", "A calmer way to see your money"],
  ["Next", "Personal guidance for everyday decisions"],
  ["Further", "A new financial operating system for real life"],
];

function WaitlistForm({ compact = false }: { compact?: boolean }) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "error" | "success">("idle");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.match(/^[^\s@]+@[^\s@]+\.[^\s@]+$/)) {
      setStatus("error");
      return;
    }
    setStatus("success");
  }

  if (status === "success") {
    return (
      <div className={`waitlist-success ${compact ? "waitlist-success--compact" : ""}`} role="status">
        <span className="success-icon"><Check aria-hidden="true" /></span>
        <span><strong>You&apos;re on the list.</strong><small>We&apos;ll keep you posted.</small></span>
      </div>
    );
  }

  return (
    <form className={`waitlist-form ${compact ? "waitlist-form--compact" : ""}`} onSubmit={submit} noValidate>
      <label className="sr-only" htmlFor={compact ? "email-compact" : "email"}>Email address</label>
      <input
        id={compact ? "email-compact" : "email"}
        type="email"
        placeholder="Your email address"
        value={email}
        onChange={(event) => { setEmail(event.target.value); setStatus("idle"); }}
        aria-invalid={status === "error"}
        aria-describedby={status === "error" ? "email-error" : undefined}
      />
      <button type="submit"><span>Join the waitlist</span><ArrowUpRight aria-hidden="true" /></button>
      {status === "error" && <p className="form-error" id="email-error">Enter a valid email address to join.</p>}
    </form>
  );
}

function ProductOrbit() {
  return (
    <div className="orbit-scene" aria-label="A preview of Spry on a phone" role="img">
      <div className="orbit-ring orbit-ring--one" />
      <div className="orbit-ring orbit-ring--two" />
      <div className="orbit-dot orbit-dot--one" />
      <div className="orbit-dot orbit-dot--two" />
      <div className="phone-card">
        <div className="phone-top"><span>9:41</span><span>•••</span></div>
        <div className="phone-greeting">Good morning, <em>Alex</em></div>
        <p className="phone-label">Your money at a glance</p>
        <div className="balance">$4,820<span>.54</span></div>
        <div className="balance-line"><span>Safe to spend</span><strong>$128 today</strong></div>
        <div className="mini-bars"><i /><i /><i /><i /><i /><i /><i /></div>
        <div className="phone-row"><span className="row-mark">↗</span><span>Small wins</span><strong>+12%</strong></div>
        <div className="phone-nav"><span>◉</span><span>◌</span><span>⌁</span><span>◎</span></div>
      </div>
      <div className="orbit-caption"><Sparkles aria-hidden="true" /> Money, made human.</div>
    </div>
  );
}

export default function Home() {
  return (
    <main>
      <nav className="site-nav shell">
        <a className="wordmark" href="#top" aria-label="Spry home"><img className="logo-image" src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/SPRY_ON_WHITE-CdwKtcx4eIY9P6X8c0KW5qOTS9Bd6C.png" alt="Spry" /></a>
        <a className="nav-link" href="#why-spry">Why Spry <ChevronRight aria-hidden="true" /></a>
      </nav>

      <section className="hero shell" id="top">
        <div className="hero-copy">
          <p className="eyebrow"><span /> A better way to money</p>
          <h1>Feel good<br /><em>about money.</em></h1>
          <p className="hero-intro">Spry makes personal finance feel less like a chore and more like a small, daily win.</p>
          <WaitlistForm />
          <p className="microcopy">No spam. Just a note when Spry is ready.</p>
        </div>
        <ProductOrbit />
      </section>

      <section className="signal shell" aria-label="Spry promise">
        <p>Money is personal.<br /><em>It should feel that way.</em></p>
        <span className="signal-rule" />
        <p className="signal-note">A simple, thoughtful space to understand your money and make moves that feel like you.</p>
      </section>

      <section className="features shell" id="why-spry">
        <div className="section-heading"><p className="eyebrow"><span /> The Spry approach</p><h2>Less noise.<br /><em>More knowing.</em></h2></div>
        <div className="feature-list">
          {features.map((feature, index) => (
            <article className="feature" key={feature.label}><span className="feature-number">0{index + 1}</span><div><h3>{feature.label}</h3><p>{feature.copy}</p></div></article>
          ))}
        </div>
      </section>

      <section className="audience-section shell" aria-labelledby="audience-title">
        <div className="section-heading"><p className="eyebrow"><span /> Designed for real life</p><h2 id="audience-title">Money is not<br /><em>one-size-fits-all.</em></h2></div>
        <div className="audience-grid">
          {audienceCards.map((card) => <article className="audience-card" key={card.eyebrow}><p className="card-eyebrow">{card.eyebrow}</p><h3>{card.title}</h3><p>{card.copy}</p></article>)}
        </div>
      </section>

      <section className="traction-section shell" aria-labelledby="traction-title">
        <div><p className="eyebrow"><span /> The opportunity</p><h2 id="traction-title">A calmer category<br /><em>is waiting.</em></h2></div>
        <div className="traction-copy"><p>Millions of people want to feel better about money, but the tools around them still speak in spreadsheets, alerts, and abstract numbers.</p><p>Spry is building the layer between financial data and human confidence: a product that helps people understand, decide, and keep moving.</p><a className="text-link" href="#join">Join the early community <ArrowUpRight aria-hidden="true" /></a></div>
      </section>

      <section className="roadmap-section shell" aria-labelledby="roadmap-title">
        <div className="roadmap-heading"><p className="eyebrow"><span /> The road ahead</p><h2 id="roadmap-title">From clarity<br /><em>to momentum.</em></h2></div>
        <div className="roadmap-list">{roadmap.map(([phase, title], index) => <div className="roadmap-row" key={phase}><span className="roadmap-phase">0{index + 1} / {phase}</span><strong>{title}</strong><span className="roadmap-arrow">↗</span></div>)}</div>
      </section>

      <section className="manifesto shell" aria-labelledby="manifesto-title">
        <div className="manifesto-heading"><p className="eyebrow"><span /> Made for the in-between</p><h2 id="manifesto-title">A little more<br /><em>room to breathe.</em></h2></div>
        <div className="manifesto-grid">
          <article><span className="manifesto-mark">+</span><h3>Know where you stand</h3><p>Spry brings the whole picture into focus without burying you in charts, categories, or financial jargon.</p></article>
          <article><span className="manifesto-mark">↗</span><h3>Move with intention</h3><p>See the next good decision before it becomes an urgent one, with guidance that meets you in the moment.</p></article>
          <article><span className="manifesto-mark">•</span><h3>Keep your own pace</h3><p>No shame, no streaks, no performance theatre. Just a quieter way to build momentum with your money.</p></article>
        </div>
      </section>

      <section className="final-cta shell" id="join">
        <div><p className="eyebrow"><span /> Coming soon</p><h2>Make your money<br /><em>feel lighter.</em></h2></div>
        <div className="final-form"><p>Be first to know when Spry is ready.</p><WaitlistForm compact /></div>
      </section>

      <footer className="site-footer shell"><a className="wordmark" href="#top" aria-label="Spry home"><img className="logo-image logo-image--footer" src="/spry-logo.png" alt="Spry" /></a><p>Thoughtful tools for real life.</p><p>© 2026 Spry</p></footer>
    </main>
  );
}
