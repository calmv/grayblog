import type { Post } from './posts';

export function getRelatedPosts(current: Post, allPosts: Post[], limit = 3): Post[] {
  const currentTags = new Set(current.data.tags.map((t) => t.toLowerCase()));
  const currentTime = current.data.publishDate.getTime();

  return allPosts
    .filter((item) => item.id !== current.id)
    .map((candidate) => {
      let score = 0;
      if (current.data.series && candidate.data.series === current.data.series) score += 5;
      if (candidate.data.category === current.data.category) score += 2.5;
      for (const tag of candidate.data.tags) {
        if (currentTags.has(tag.toLowerCase())) score += 3;
      }
      const daysApart = Math.abs(currentTime - candidate.data.publishDate.getTime()) / 86_400_000;
      score += Math.max(0, 1 - daysApart / 365);
      return { post: candidate, score };
    })
    .sort((a, b) => b.score - a.score || b.post.data.publishDate.getTime() - a.post.data.publishDate.getTime())
    .slice(0, limit)
    .map((entry) => entry.post);
}
