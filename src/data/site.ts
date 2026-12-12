// Everything personal lives here — edit this file to update the site.

export const site = {
  name: 'Ik Egharevba',
  domain: 'ikbuilds.dev',
  url: 'https://ikbuilds.dev',
  title: 'ikbuilds.dev — Ik Egharevba',
  description:
    'Java developer building in the cloud. Notes, tutorials and projects on Java, AWS and Kubernetes.',
  tagline:
    "Java developer building in the cloud. I write about Java, AWS and Kubernetes — what I'm learning, what breaks, and how I fix it.",
  // Paste your newsletter provider's form URL (Buttondown, ConvertKit, Beehiiv…).
  // Leave empty to hide the email form and show RSS instead.
  newsletterAction: '',
};

export const socials = [
  { label: 'GitHub', href: 'https://github.com/ik2478' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/ik-egh1' }, // TODO: check your LinkedIn URL
  { label: 'X', href: 'https://x.com/ikbuilds' }, // TODO: check your X handle
  { label: 'RSS', href: '/rss.xml' },
];

export type Project = {
  name: string;
  description: string;
  tags: string[];
  code?: string;
  live?: string;
  featured?: boolean;
};

// TODO: replace these placeholders with your real projects.
export const projects: Project[] = [
  {
    name: '[Project name]',
    description: '[What it does, and the problem it solves, in a sentence or two.]',
    tags: ['Java', 'Spring Boot', 'AWS'],
    code: 'https://github.com/ik2478',
    featured: true,
  },
  {
    name: '[Project name]',
    description: '[What it does, and the problem it solves, in a sentence or two.]',
    tags: ['Kubernetes', 'Helm', 'EKS'],
    code: 'https://github.com/ik2478',
    featured: true,
  },
];

export type Talk = {
  kind: 'Speaker' | 'Attended';
  event: string;
  title?: string;
  location: string;
  year: string;
  link?: string;
  linkLabel?: string;
  // Optional YouTube video id for a recording of the talk
  youtubeId?: string;
};

// TODO: fill in the talk title, city and year.
export const talks: Talk[] = [
  {
    kind: 'Speaker',
    event: 'Midwest AWS Community Day',
    title: 'From On-prem to cloud:Practical lessons learnt After Migration',
    location: 'Indianapolis, IN',
    year: '2026',
    linkLabel: 'slides',
    youtubeId: 'fed6zlrWL6A',
  },
  {
    kind: 'Speaker',
    event: 'DMV AWS Community Day',
    title: 'From On-prem to cloud:Practical lessons learnt After Migration',
    location: 'Arlington, VA',
    year: '2026',
    linkLabel: 'slides',
  },
  {
    kind: 'Attended',
    event: 'KubeCon + CloudNativeCon',
    location: 'Salt Lake City, UT',
    year: '2026',
  },
];
