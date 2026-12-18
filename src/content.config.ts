import { defineCollection } from 'astro:content';
import { file, glob } from 'astro/loaders';
import { z } from 'astro/zod';

const writing = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/writing' }),
  schema: z.object({
    title: z.string().max(120),
    description: z.string().max(320),
    publishDate: z.coerce.date(),
    updatedDate: z.coerce.date().optional(),
    category: z.string().default('随笔'),
    tags: z.array(z.string()).default([]),
    series: z.string().optional(),
    seriesOrder: z.number().int().positive().optional(),
    cover: z.string().optional(),
    coverAlt: z.string().optional(),
    pinned: z.boolean().default(false),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    math: z.boolean().default(false),
    outdatedWarning: z.boolean().default(true),
  }),
});

const notes = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/notes' }),
  schema: z.object({
    publishDate: z.coerce.date(),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

const craft = defineCollection({
  loader: file('./src/content/craft/projects.json'),
  schema: z.object({
    id: z.string(),
    name: z.string(),
    description: z.string(),
    year: z.number().int(),
    url: z.url().optional(),
    repo: z.url().optional(),
    stack: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
  }),
});

export const collections = { writing, notes, craft };
