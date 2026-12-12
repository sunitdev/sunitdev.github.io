import Link from 'next/link';
import { posts, type Post } from '@/content/posts';
import { transitionName } from '@/lib/transition-name';

function Card({ post, role }: { post: Post; role: string }) {
  return (
    <Link href={`/blog/${post.slug}/`} className="next-card">
      <span className="eyebrow text-fg-muted">
        {role} <span className="text-accent">/ {post.topic}</span>
      </span>
      <span className="next-title headline vt" style={transitionName(post.slug)}>
        {post.title}
      </span>
      <span className="next-description">{post.description}</span>
    </Link>
  );
}

/** Previous and next notes in reading order, then others on the same topic. */
export function KeepReading({ slug }: { slug: string }) {
  const index = posts.findIndex((post) => post.slug === slug);
  if (index < 0 || posts.length < 2) return null;
  const current = posts[index];
  const previous = posts[index - 1];
  const next = posts[index + 1];
  const shown = new Set([slug, previous?.slug, next?.slug]);
  const related = [
    ...posts.filter((post) => !shown.has(post.slug) && post.topic === current.topic),
    ...posts.filter((post) => !shown.has(post.slug) && post.topic !== current.topic),
  ].slice(0, 2);

  return (
    <aside className="keep-reading" aria-labelledby="keep-reading-title">
      <h2 id="keep-reading-title" className="eyebrow">
        Keep exploring
      </h2>
      <div className="next-grid">
        {previous && <Card post={previous} role="Previous" />}
        {next && <Card post={next} role="Next" />}
      </div>
      {related.length > 0 && (
        <ul className="related-list">
          {related.map((post) => (
            <li key={post.slug}>
              <Link href={`/blog/${post.slug}/`}>
                <span className="eyebrow text-accent">{post.topic}</span>
                <span className="vt" style={transitionName(post.slug)}>
                  {post.title}
                </span>
                <span aria-hidden="true" className="link-arrow">
                  →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
