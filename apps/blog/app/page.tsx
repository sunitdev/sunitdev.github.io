/* eslint-disable @next/next/no-img-element */
import Link from 'next/link';
import { SiteShell } from '@/components/site-shell';
import { Hero } from '@/components/hero';
import { featuredPost, posts } from '@/content/posts';
import { transitionName } from '@/lib/transition-name';
import { notebookPreviewImage } from '@/lib/notebooks';
import { highlightPython } from '@/lib/notebook-highlight';
import { PiPreview } from '@/components/pi-preview';
import { MarginNote } from '@/components/margin-note';

// The same idea the live preview animates, kept short enough to read at a glance.
const piSnippet = `from random import random

inside = 0
for n in range(1, samples + 1):
    x, y = random(), random()
    # Inside the quarter circle?
    inside += x * x + y * y <= 1

estimate = 4 * inside / n  # → π`;

export default function Home() {
  const previewSrc = featuredPost?.previewImage
    ? notebookPreviewImage(featuredPost.notebook)
    : undefined;
  const postHref = featuredPost ? `/blog/${featuredPost.slug}/` : '/blog/';
  return (
    <SiteShell>
      <Hero />
      <div className="journal-container">
        {featuredPost && (
          <section className="featured" aria-labelledby="featured-title">
            <div>
              <div className="featured-labels">
                <span className="eyebrow">Featured essay</span>
                <span className="eyebrow text-accent">{featuredPost.topic}</span>
                <span className="eyebrow text-fg-muted">{featuredPost.label}</span>
              </div>
              <h2 id="featured-title" className="headline">
                <Link
                  href={`/blog/${featuredPost.slug}/`}
                  className="vt"
                  style={transitionName(featuredPost.slug)}
                >
                  {featuredPost.title}
                </Link>
              </h2>
              <p className="featured-description">{featuredPost.description}</p>
              <Link href={postHref} className="journal-link">
                Read the notebook <span className="link-arrow link-arrow-up">↗</span>
              </Link>
            </div>
            {featuredPost.previewImage && previewSrc && featuredPost.slug === 'estimating-pi' ? (
              <PiPreview
                fallbackSrc={previewSrc}
                alt={featuredPost.previewImage.alt}
                caption={featuredPost.previewImage.caption}
                codeHtml={highlightPython(piSnippet)}
                href={postHref}
              />
            ) : featuredPost.previewImage && previewSrc ? (
              <figure className="featured-plot">
                <img
                  src={previewSrc}
                  alt={featuredPost.previewImage.alt}
                  className="plot-image plot-surface"
                  width="480"
                  height="480"
                />
                <figcaption className="plot-caption">
                  {featuredPost.previewImage.caption}
                </figcaption>
              </figure>
            ) : null}
            <aside className="featured-aside">
              <h3>A simple simulation</h3>
              <p>
                Small experiments can reveal big ideas. Follow the explanation, inspect the Python,
                and try a variation of your own.
              </p>
            </aside>
          </section>
        )}
        {posts.length > 1 && (
          <section className="more-notes" aria-labelledby="more-notes-title">
            <div className="more-notes-head">
              <h2 id="more-notes-title" className="eyebrow">
                More from the journal
              </h2>
              <Link href="/blog/" className="journal-link">
                All notes <span className="link-arrow">→</span>
              </Link>
            </div>
            <ol>
              {posts
                .filter((post) => post.slug !== featuredPost?.slug)
                .slice(0, 3)
                .map((post) => (
                  <li key={post.slug}>
                    <Link href={`/blog/${post.slug}/`}>
                      <span className="eyebrow text-accent">{post.topic}</span>
                      <span className="more-title headline vt" style={transitionName(post.slug)}>
                        {post.title}
                      </span>
                      <span className="more-description">{post.description}</span>
                    </Link>
                  </li>
                ))}
            </ol>
          </section>
        )}
        <section id="about" className="about-journal" aria-labelledby="about-title">
          <div>
            <p className="eyebrow">About this space</p>
            <h2 id="about-title" className="headline">
              Follow the curiosity.
            </h2>
          </div>
          <p>
            I&apos;m Sunit. This is a place to{' '}
            <MarginNote note="Posts go up while I'm still figuring things out, so expect rough edges and the occasional revision.">
              learn out loud
            </MarginNote>
            ,{' '}
            <MarginNote note="There's no content calendar. A topic lands here when a question won't leave me alone.">
              follow curiosity
            </MarginNote>
            , and share what I discover along the way. Some ideas become notes; others become{' '}
            <MarginNote
              note={
                <>
                  Every experiment runs Python right in your browser, with nothing to install.{' '}
                  <Link href={postHref}>Start with the featured one →</Link>
                </>
              }
            >
              experiments you can try for yourself
            </MarginNote>
            .
          </p>
        </section>
      </div>
    </SiteShell>
  );
}
