import { Link } from 'react-router';
import { useTitle } from '../hooks.js';

const REPO = 'https://github.com/ArtemKhailo/codex-monstrorum';

// Route /about — "About" and "Contact" from the footer (as planned in Lab 1)
export default function AboutPage() {
  useTitle('About');
  return (
    <>
      <div className="page-intro">
        <h1 className="page-title">About the Codex</h1>
        <p><em>Codex Monstrorum</em> — Latin for “the book of monsters” — is a D&amp;D 5e bestiary made as a course project in Front-end development at Igor Sikorsky Kyiv Polytechnic Institute.</p>
      </div>

      <section className="section" aria-labelledby="about-what">
        <h2 className="section__title" id="about-what">Seek. Study. Forge.</h2>
        <ul className="guide-steps">
          <li><strong>Seek</strong> — the <Link to="/bestiary">Bestiary</Link> of every monster from the System Reference Document.</li>
          <li><strong>Study</strong> — stat blocks with dice, ratings and comments of other Dungeon Masters.</li>
          <li><strong>Forge</strong> — your own monsters in the <Link to="/workshop">Workshop</Link> and character sheets in <Link to="/characters">Characters</Link>.</li>
        </ul>
        <p>Monster data comes from the free <a href="https://www.dnd5eapi.co" rel="external">D&amp;D 5e API</a>. This site includes material from the System Reference Document 5.1 by Wizards of the Coast LLC, licensed under CC BY 4.0. Monsters that are not in the SRD (like the beholder) are not here.</p>
      </section>

      <section className="section" id="contact" aria-labelledby="about-contact">
        <h2 className="section__title" id="about-contact">Contact</h2>
        <p>Author: Artem Khailo, group KM-42.</p>
        <p>Found a bug or have an idea? Open an issue in the <a href={`${REPO}/issues`} rel="external">project repository on GitHub</a>. The source code is there too.</p>
      </section>
    </>
  );
}
