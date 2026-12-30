import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// WORK — presented as Java classes. Fields map to class metadata,
// body (markdown) becomes the Javadoc-style description + case study.
const work = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/work' }),
  schema: ({ image }) => z.object({
    title: z.string(),                    // class name, e.g. "PaymentGateway"
    summary: z.string(),                  // one-line Javadoc summary
    stack: z.array(z.string()),           // ["Java 21", "Kafka", "Postgres"]
    role: z.string(),                     // "Lead backend engineer"
    year: z.number(),
    link: z.string().url().optional(),    // live/repo link
    order: z.number().default(0),         // sidebar tree ordering
    // optional pictures, for projects with something to show
    banner: z.object({ src: image(), alt: z.string() }).optional(),
    screens: z.array(z.object({ src: image(), label: z.string() })).default([]),
  }),
});

// WILDLIFE — a photo with a story. Image is the hero; body is the post.
const wildlife = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/wildlife' }),
  schema: ({ image }) =>
    z.object({
      title: z.string(),
      summary: z.string(),                // shown on the flipped "back"
      photo: image(),                     // the tilting photograph
      alt: z.string(),
      date: z.coerce.date(),
      location: z.string().optional(),
      tags: z.array(z.string()).default([]),
    }),
});

// JOURNAL — cross-cutting tagged entries in a commonplace book.
const journal = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/journal' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    tags: z.array(z.string()).default([]),  // wildlife, work, ai, reading...
    excerpt: z.string().optional(),
    // optional voice note — filename of an mp3/m4a/wav dropped into
    // public/journal-audio/, e.g. "my-entry.mp3"
    audio: z.string().optional(),
  }),
});

export const collections = { work, wildlife, journal };
