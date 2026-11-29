import { useEffect, useState } from "react";
import { ArrowDown, ArrowUpRight, BookOpen, Github, Radio, Sparkles } from "lucide-react";
import "./AiAgentBenchmarkPage.css";

type Chapter = {
  id: string;
  index: string;
  title: string;
  label: string;
  body: string;
  artifact: string;
  href: string;
  linkLabel: string;
  sourceHref?: string;
  sourceLabel?: string;
};

const chapters: Chapter[] = [
  {
    id: "01",
    index: "01 / curiosity",
    title: "Make the machine feel less like a machine.",
    label: "A conversation becomes a project",
    body: "His own account is refreshingly specific: he got into computer science wanting to bring his waifu to life. DreamConnect turned that idea into an AI personality chatbot with a Live2D viewer and voice features. The joke was also a specification: build the whole experience, not only the prompt.",
    artifact: "DreamConnect · chatbot, personality, Live2D",
    href: "https://github.com/yodhasu/DreamConnectNew",
    linkLabel: "Open the original project",
    sourceHref: "https://github.com/yodhasu",
    sourceLabel: "Read Yodha's own GitHub bio"
  },
  {
    id: "02",
    index: "02 / evidence",
    title: "Curiosity gets more useful when it can be tested.",
    label: "From a hunch to a research question",
    body: "A first research thread turned toward real-time air-pollutant forecasting with IoT sensor data and ensemble learning. The work was presented at ICOIACT 2024. It introduced a lasting habit: make the claim, show the method, and leave room for the result to disagree.",
    artifact: "Real Time Air Pollutant Forecast Using Ensemble Learning · 2024",
    href: "https://www.proceedings.com/content/079/079283webtoc.pdf",
    linkLabel: "See the conference programme"
  },
  {
    id: "03",
    index: "03 / craft",
    title: "Software is where a good idea meets Tuesday morning.",
    label: "Systems for people who have work to do",
    body: "At Global Loyalty Indonesia, building internal business tools made the details impossible to ignore: roles, validation, reports, APIs, and the awkward edge case someone will find before lunch. Later, on SIRCLO's AI Engineering team, the work turned toward creative editing: learning from creators and shaping product flows for AI-assisted tools. Different domains, same job: make complicated work feel possible.",
    artifact: "Global Loyalty · SIRCLO · enterprise tools to AI editing",
    href: "https://github.com/yodhasu",
    linkLabel: "Browse the public work",
    sourceHref: "https://www.linkedin.com/in/yodha-pratama-73a860354/",
    sourceLabel: "Employment and study background on LinkedIn"
  },
  {
    id: "04",
    index: "04 / revision",
    title: "The best experiment is allowed to prove you wrong.",
    label: "A thesis with its own cross-examination",
    body: "ReINE explores steering a frozen language model with small residual MicroAdapters attached to selected transformer layers; the thesis was accepted to ICIMTech 2026. Then came the more revealing part: an after-defense research diary documents follow-up runs intended to challenge the paper's own hypotheses. Research is stronger when the author keeps looking for the crack.",
    artifact: "ReINE · Residual Information Network Editing",
    href: "https://github.com/yodhasu/ReINE",
    linkLabel: "Read the project and research diary"
  },
  {
    id: "05",
    index: "05 / expression",
    title: "An interface can carry feeling without hiding the wiring.",
    label: "Tools that let agents have a visible presence",
    body: "Enlive is a local embodiment runtime: an agent sends expression commands over MCP, a server relays them through WebSockets, and a Live2D viewer responds. It brings together protocol design, local-first software, and a question that has followed the work from the start: how should a system feel to use?",
    artifact: "Enlive · MCP → local runtime → Live2D viewer",
    href: "https://github.com/yodhasu/enlive",
    linkLabel: "Explore Enlive on GitHub"
  }
];

const principles = [
  {
    number: "A",
    title: "Build the whole path",
    text: "A polished screen is only one part of a useful system. Follow the request through data, rules, failure states, and the person waiting for the result."
  },
  {
    number: "B",
    title: "Keep the evidence close",
    text: "A prototype can suggest a direction. Research, tests, and honest limitations decide whether that direction deserves to stay."
  },
  {
    number: "C",
    title: "Leave room for play",
    text: "Creative tools and character interfaces are not a detour from engineering. They are another way to ask what technology feels like from the user's side."
  }
];

function AiAgentBenchmarkPage() {
  const [activeChapter, setActiveChapter] = useState(0);
  const active = chapters[activeChapter];

  useEffect(() => {
    const previousTitle = document.title;
    document.title = "Alethea Agung Yodha Pratama — Notes from the work";
    return () => {
      document.title = previousTitle;
    };
  }, []);

  return (
    <main className="aab-page">
      <div className="aab-grain" aria-hidden="true" />
      <header className="aab-topbar">
        <a className="aab-wordmark" href="#opening" aria-label="Alethea Agung Yodha Pratama, beginning">
          <span className="aab-wordmark-mark">Y.</span>
          <span>FIELD NOTES <span className="aab-wordmark-divider">/</span> 01</span>
        </a>
        <div className="aab-topbar-right">
          <span className="aab-live"><span /> A WORKING AUTOBIOGRAPHY</span>
          <a className="aab-download" href="/aiagentbenchmark-autobiography.pdf" target="_blank" rel="noreferrer">
            <BookOpen size={15} strokeWidth={1.8} />
            <span>Read as PDF</span>
            <ArrowUpRight size={14} />
          </a>
        </div>
      </header>

      <section className="aab-hero" id="opening" aria-labelledby="aab-title">
        <div className="aab-hero-copy">
          <p className="aab-eyebrow"><span>PERSONAL HISTORY</span><i /> COMPUTER SCIENCE · SYSTEMS · AI</p>
          <h1 id="aab-title">Alethea Agung<br /><span>Yodha Pratama</span></h1>
          <p className="aab-deck">A builder's story, told through the questions that kept becoming projects.</p>
          <div className="aab-hero-actions">
            <a className="aab-primary-link" href="#the-thread">Follow the thread <ArrowDown size={16} /></a>
            <a className="aab-text-link" href="https://github.com/yodhasu" target="_blank" rel="noreferrer">GitHub profile <ArrowUpRight size={14} /></a>
          </div>
        </div>
        <div className="aab-hero-art" aria-label="Abstract portrait collage with a blue orbital line">
          <div className="aab-art-index">FIG. 01<br />THE BUILDER<br /><span>IN PROGRESS</span></div>
          <div className="aab-orbit aab-orbit-one" />
          <div className="aab-orbit aab-orbit-two" />
          <div className="aab-orbit-dot" />
          <div className="aab-portrait-frame"><img src="/yodha-avatar.png" alt="Portrait of Alethea Agung Yodha Pratama" /></div>
          <div className="aab-art-caption"><span>IDEAS, GIVEN A SHAPE</span><span>— 2026</span></div>
          <span className="aab-art-cross aab-cross-one" />
          <span className="aab-art-cross aab-cross-two" />
        </div>
        <div className="aab-hero-foot">
          <span>INDONESIA <i /> BINUS UNIVERSITY</span>
          <span>SCROLL TO READ <ArrowDown size={12} /></span>
        </div>
      </section>

      <section className="aab-intro aab-section-wrap" id="the-thread">
        <div className="aab-section-label"><span>THE THREAD</span><span>00 — 05</span></div>
        <div className="aab-intro-grid">
          <h2>Not a straight line.<br /><em>A recurring question.</em></h2>
          <div className="aab-intro-copy">
            <p className="aab-lede">What would make this useful, understandable, and a little more human?</p>
            <p>That question runs from a personalized chatbot to internal business software, from sensor-data forecasting to lightweight language-model adapters. The technologies change. The instinct stays: take a vague possibility, make it tangible, then test what it actually does.</p>
            <p className="aab-aside"><Sparkles size={14} /> These are selected moments, not a claim that the work is finished.</p>
          </div>
        </div>
      </section>

      <section className="aab-chronicle aab-section-wrap" aria-labelledby="aab-chronicle-title">
        <div className="aab-section-label"><span>FIVE WORKING QUESTIONS</span><span>SELECT A NOTE ↘</span></div>
        <h2 className="aab-sr-only" id="aab-chronicle-title">Five chapters in the story</h2>
        <div className="aab-story-layout">
          <div className="aab-chapter-list" role="tablist" aria-label="Autobiography chapters" aria-orientation="vertical">
            {chapters.map((chapter, index) => (
              <button
                className={`aab-chapter-tab${activeChapter === index ? " is-active" : ""}`}
                key={chapter.id}
                id={`aab-tab-${chapter.id}`}
                type="button"
                role="tab"
                aria-selected={activeChapter === index}
                aria-controls="aab-chapter-panel"
                onClick={() => setActiveChapter(index)}
              >
                <span className="aab-chapter-num">{chapter.id}</span>
                <span className="aab-chapter-label">{chapter.label}</span>
                <ArrowUpRight className="aab-tab-arrow" size={16} />
              </button>
            ))}
            <div className="aab-list-note"><Radio size={13} /> SELECT A CHAPTER TO TUNE IN</div>
          </div>
          <article className="aab-chapter-panel" id="aab-chapter-panel" role="tabpanel" aria-labelledby={`aab-tab-${active.id}`} key={active.id}>
            <div className="aab-panel-meta"><span>{active.index}</span><span>FIELD NOTE</span></div>
            <h3>{active.title}</h3>
            <p>{active.body}</p>
            <div className="aab-artifact">
              <span className="aab-artifact-mark">↗</span>
              <span className="aab-artifact-copy"><small>AN ARTIFACT FROM THIS CHAPTER</small><strong>{active.artifact}</strong></span>
              <a href={active.href} target="_blank" rel="noreferrer" aria-label={active.linkLabel}><ArrowUpRight size={18} /></a>
            </div>
            <a className="aab-panel-source" href={active.href} target="_blank" rel="noreferrer">{active.linkLabel} <ArrowUpRight size={13} /></a>
            {active.sourceHref && active.sourceLabel && (
              <a className="aab-panel-source aab-source-note" href={active.sourceHref} target="_blank" rel="noreferrer">Source: {active.sourceLabel} <ArrowUpRight size={13} /></a>
            )}
          </article>
        </div>
      </section>

      <section className="aab-principles aab-section-wrap" aria-labelledby="aab-principles-title">
        <div className="aab-section-label"><span>WHAT THE WORK KEEPS TEACHING</span><span>THREE NOTES</span></div>
        <h2 id="aab-principles-title">A few things I try to carry forward.</h2>
        <div className="aab-principle-grid">
          {principles.map((principle) => (
            <article className="aab-principle" key={principle.number}>
              <span className="aab-principle-number">{principle.number}</span>
              <h3>{principle.title}</h3>
              <p>{principle.text}</p>
            </article>
          ))}
        </div>
      </section>

      <footer className="aab-footer aab-section-wrap">
        <div className="aab-footer-mark">Y.</div>
        <div className="aab-footer-copy"><span>THE NEXT VERSION IS STILL BEING WRITTEN.</span><p>Computer science · builder · researcher · curious by default</p></div>
        <a className="aab-footer-github" href="https://github.com/yodhasu" target="_blank" rel="noreferrer"><Github size={16} /> yodhasu <ArrowUpRight size={13} /></a>
        <div className="aab-footer-rule" />
        <span className="aab-footer-small">A PERSONAL ACCOUNT, BUILT FROM PUBLIC WORK AND PROJECT NOTES.</span>
        <a className="aab-footer-pdf" href="/aiagentbenchmark-autobiography.pdf" target="_blank" rel="noreferrer">OPEN THE PRINT EDITION <ArrowUpRight size={12} /></a>
      </footer>
    </main>
  );
}

export default AiAgentBenchmarkPage;
